// Fictional pages only. No real channel is named, and nothing here contacts YouTube.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, it } from "node:test";
import { panelFetchOptions } from "../extension/check-options.ts";
import { createRoutedFetch } from "../extension/paced-fetch.ts";
import { plainRunError } from "../extension/panel.ts";
import { runExtensionBreakdown } from "../extension/run.ts";
import { Refused } from "../src/ingest/pages.ts";
import { NO_BUTTON } from "../src/ingest/transcripts.ts";
import type { TabApi } from "../extension/transcript-tab.ts";

const CH = "UCaaaaaaaaaaaaaaaaaaaaaa";
const FEED = `<feed><yt:channelId>${CH}</yt:channelId><title>Fictional Harbour</title>${[1, 2, 3].map((n) => `<entry><yt:videoId>vid0000000${n}</yt:videoId><title>Harbour story ${n}</title><published>2026-06-0${n}T10:00:00+00:00</published><media:group><media:description>From the feed ${n}</media:description></media:group></entry>`).join("")}</feed>`;
const VERIFICATION = "YouTube showed a consent or verification page instead of the video page.";
const VERIFICATION_PANEL = "YouTube asked for a quick verification. Open YouTube in a tab and try again.";
const CONNECTION_PANEL = "YouTube didn't answer. Check your connection and try again.";

const dirs: string[] = [];

function useCache(): void {
  const dir = mkdtempSync(join(tmpdir(), "unbox-verify-redirect-"));
  dirs.push(dir);
  process.env.UNBOX_CACHE_DIR = dir;
}

afterEach(() => {
  delete process.env.UNBOX_CACHE_DIR;
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function page(data: unknown, player?: unknown): string {
  const playerScript = player ? `<script>var ytInitialPlayerResponse = ${JSON.stringify(player)};</script>` : "";
  return `<html><script>ytcfg.set({"INNERTUBE_API_KEY":"key-123","INNERTUBE_CLIENT_VERSION":"2.20261201.00.00"});</script>${playerScript}<script>var ytInitialData = ${JSON.stringify(data)};</script></html>`;
}

const playlistHtml = page({
  contents: [1, 2, 3].map((n) => ({
    lockupViewModel: {
      contentId: `vid0000000${n}`,
      contentType: "LOCKUP_CONTENT_TYPE_VIDEO",
      metadata: { lockupMetadataViewModel: { title: { content: `Harbour story ${n}` } } },
    },
  })),
});

function watchHtml(id: string): string {
  return page(
    { contents: [{ itemSectionRenderer: { sectionIdentifier: "comment-item-section", contents: [{ continuationItemRenderer: { continuationEndpoint: { continuationCommand: { token: `c-${id}` } } } }] } }] },
    {
      videoDetails: { videoId: id, title: `Harbour story ${id}`, lengthSeconds: "798", viewCount: "1443", shortDescription: "A fictional story." },
      microformat: { playerMicroformatRenderer: { publishDate: "2026-06-01T07:47:33-08:00" } },
    },
  );
}

function failedToFetch(): never {
  throw new TypeError("Failed to fetch");
}

function quietTabs(): TabApi {
  let n = 0;
  return {
    tabs: {
      async create() {
        n += 1;
        return { id: n };
      },
      async update() {
        return {};
      },
      async get() {
        return { status: "complete", url: "https://www.youtube.com/watch?v=vid00000001" };
      },
      async remove() {},
      async sendMessage() {
        return { reason: NO_BUTTON };
      },
    },
  };
}

function harbourDirect(opts: { fail?: (url: string) => boolean; online?: boolean } = {}) {
  return createRoutedFetch({
    sleep: async () => undefined,
    online: () => opts.online ?? true,
    direct: async (url) => {
      if (opts.fail?.(url)) failedToFetch();
      let body = "";
      if (url.includes("feeds/videos.xml")) body = FEED;
      else if (url.includes("/playlist?list=UU")) body = playlistHtml;
      else if (url.includes("/youtubei/v1/browse") || url.includes("/youtubei/v1/next")) body = "{}";
      else {
        const found = /watch\?v=(vid0000000\d)/.exec(url);
        if (found) body = watchHtml(found[1]!);
      }
      return { ok: true, status: 200, text: async () => body };
    },
  });
}

describe("extension verification redirect", { concurrency: 1 }, () => {
  it("turns an online Failed to fetch into a verification refusal, and leaves a real offline failure alone", async () => {
    const online = createRoutedFetch({
      sleep: async () => undefined,
      online: () => true,
      direct: async () => failedToFetch(),
    });
    await assert.rejects(() => online("https://www.youtube.com/watch?v=vid00000001"), (err: unknown) => {
      assert.ok(err instanceof Refused);
      assert.equal(err.message, VERIFICATION);
      return true;
    });

    const offline = createRoutedFetch({
      sleep: async () => undefined,
      online: () => false,
      direct: async () => failedToFetch(),
    });
    await assert.rejects(() => offline("https://www.youtube.com/feeds/videos.xml?channel_id=" + CH), (err: unknown) => {
      assert.equal(err instanceof Refused, false);
      assert.match(err instanceof Error ? err.message : String(err), /Failed to fetch/);
      return true;
    });
  });

  it("still writes a partial report when a sampled video page hits a verification redirect", async () => {
    useCache();
    const fetcher = harbourDirect({ fail: (url) => url.includes("/watch?") });
    const run = await runExtensionBreakdown({
      refs: [CH],
      ...panelFetchOptions({ fetcher }),
      imageFetcher: null,
      now: Date.parse("2026-12-16T00:00:00.000Z"),
      tabs: quietTabs(),
    });
    assert.equal(run.status, 0, run.stderr);
    assert.ok(run.html);
    assert.match(run.markdown ?? "", /YouTube stopped answering after \d+ of \d+ sampled videos \(YouTube showed a consent or verification page instead of the video page\.\)/);
    assert.match(run.html, /YouTube hiện trang đồng ý hoặc xác minh thay cho trang video/);
    assert.equal((run.markdown ?? "").includes("Check your connection"), false);
    assert.equal(run.html.includes("Udify"), false);
  });

  it("names YouTube verification when the first channel read cannot proceed, and still blames the connection only when offline", async () => {
    useCache();
    const blocked = await runExtensionBreakdown({
      refs: [CH],
      ...panelFetchOptions({ fetcher: harbourDirect({ fail: () => true, online: true }) }),
      imageFetcher: null,
      tabs: quietTabs(),
    });
    assert.equal(blocked.status, 2);
    assert.equal(blocked.html, undefined);
    assert.match(blocked.stderr, /consent or verification/);
    assert.equal(plainRunError(blocked.stderr), VERIFICATION_PANEL);
    assert.equal(plainRunError(blocked.stderr).includes("Check your connection"), false);
    assert.equal(plainRunError(blocked.stderr).includes("Udify"), false);

    const offline = await runExtensionBreakdown({
      refs: [CH],
      ...panelFetchOptions({ fetcher: harbourDirect({ fail: () => true, online: false }) }),
      imageFetcher: null,
      tabs: quietTabs(),
    });
    assert.equal(offline.status, 2);
    assert.match(offline.stderr, /Failed to fetch/);
    assert.equal(plainRunError(offline.stderr), CONNECTION_PANEL);
  });

  it("maps a verification stop to the verification sentence, and a network failure to the connection sentence", () => {
    assert.equal(plainRunError("YouTube stopped answering (YouTube showed a consent or verification page instead of the video page.). Nothing was retried.\n"), VERIFICATION_PANEL);
    assert.equal(plainRunError("Failed to fetch\n"), CONNECTION_PANEL);
    assert.equal(plainRunError("fetch failed\n"), CONNECTION_PANEL);
  });
});
