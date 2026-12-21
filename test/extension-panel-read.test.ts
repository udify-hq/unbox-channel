// Fictional pages only. No real channel is named, and nothing here contacts YouTube.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, it } from "node:test";
import { panelChannelRefs } from "../extension/channel-ref.ts";
import { panelFetchOptions } from "../extension/check-options.ts";
import { runExtensionBreakdown } from "../extension/run.ts";
import { NO_BUTTON } from "../src/ingest/transcripts.ts";
import type { PageFetcher } from "../src/ingest/pages.ts";
import type { ImageFetcher } from "../src/ingest/thumbnails.ts";
import type { TabApi } from "../extension/transcript-tab.ts";

const CH = "UCaaaaaaaaaaaaaaaaaaaaaa";
const FEED = `<feed><yt:channelId>${CH}</yt:channelId><title>Fictional Harbour</title>${[1, 2, 3].map((n) => `<entry><yt:videoId>vid0000000${n}</yt:videoId><title>Harbour story ${n}</title><published>2026-06-0${n}T10:00:00+00:00</published><media:group><media:description>From the feed ${n}</media:description></media:group></entry>`).join("")}</feed>`;

const dirs: string[] = [];

function useCache(): void {
  const dir = mkdtempSync(join(tmpdir(), "unbox-panel-read-"));
  dirs.push(dir);
  process.env.UNBOX_CACHE_DIR = dir;
}

afterEach(() => {
  delete process.env.UNBOX_CACHE_DIR;
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const SPEC = "https://i.ytimg.com/sb/x/storyboard3_L$L/$N.jpg?sqp=q|48#27#100#10#10#0#default#rs$A|64#36#12#2#2#2000#M$M#rs$B";
const vid = (n: number) => `vid0000000${n}`;

function lockup(n: number): unknown {
  const views = `${n}.4 thousand views`;
  return {
    lockupViewModel: {
      contentId: vid(n),
      contentType: "LOCKUP_CONTENT_TYPE_VIDEO",
      contentImage: {
        thumbnailViewModel: {
          overlays: [{ thumbnailBottomOverlayViewModel: { badges: [{ thumbnailBadgeViewModel: { text: "13:18" } }] } }],
        },
      },
      metadata: {
        lockupMetadataViewModel: {
          title: { content: `Harbour story ${n}` },
          metadata: {
            contentMetadataViewModel: {
              metadataRows: [
                { metadataParts: [{ text: { content: "Fictional Harbour" } }] },
                { metadataParts: [{ text: { content: "1.4K" }, accessibilityLabel: views }] },
              ],
            },
          },
        },
      },
    },
  };
}

function page(data: unknown, player?: unknown): string {
  const playerScript = player ? `<script>var ytInitialPlayerResponse = ${JSON.stringify(player)};</script>` : "";
  return `<html><script>ytcfg.set({"INNERTUBE_API_KEY":"key-123","INNERTUBE_CLIENT_VERSION":"2.20261201.00.00"});</script>${playerScript}<script>var ytInitialData = ${JSON.stringify(data)};</script></html>`;
}

const playlistHtml = page({
  contents: [1, 2, 3, 4].map(lockup).concat({ continuationItemRenderer: { continuationEndpoint: { continuationCommand: { token: "page-2" } } } }),
});

function watchHtml(id: string): string {
  return page(
    { contents: [{ itemSectionRenderer: { sectionIdentifier: "comment-item-section", contents: [{ continuationItemRenderer: { continuationEndpoint: { continuationCommand: { token: `c-${id}` } } } }] } }] },
    {
      videoDetails: { videoId: id, title: `Harbour story ${id}`, lengthSeconds: "798", viewCount: "1443", shortDescription: "A fictional story." },
      microformat: { playerMicroformatRenderer: { publishDate: "2026-06-01T07:47:33-08:00" } },
      storyboards: { playerStoryboardSpecRenderer: { spec: SPEC } },
    },
  );
}

function richPages(feedStatus = 200): { urls: string[]; fetcher: PageFetcher; images: string[]; imageFetcher: ImageFetcher } {
  const urls: string[] = [];
  const images: string[] = [];
  const fetcher: PageFetcher = async (url) => {
    urls.push(url);
    let body = "";
    if (url.includes("feeds/videos.xml")) {
      if (feedStatus !== 200) return { ok: false, status: feedStatus, text: async () => "" };
      body = FEED;
    } else if (url.includes(`/channel/${CH}`)) body = page({ metadata: { channelMetadataRenderer: { title: "Fictional Harbour", description: "Boats, fixed." } } });
    else if (url.includes("/playlist?list=UU")) body = playlistHtml;
    else if (url.includes("/youtubei/v1/browse") || url.includes("/youtubei/v1/next")) body = "{}";
    else {
      const found = /watch\?v=(vid0000000\d)/.exec(url);
      if (found) body = watchHtml(found[1]!);
    }
    return { ok: true, status: 200, text: async () => body };
  };
  const imageFetcher: ImageFetcher = async (url) => {
    images.push(url);
    return new Uint8Array([1, 2, 3]);
  };
  return { urls, fetcher, images, imageFetcher };
}

function tabsRecording(): TabApi & { asked: string[] } {
  const asked: string[] = [];
  let n = 0;
  return {
    asked,
    tabs: {
      async create(props) {
        n += 1;
        asked.push(props.url);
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

function extra(url: string): boolean {
  return url.includes("playlist?list=UU") || url.includes("youtubei/v1/browse") || url.includes("youtubei/v1/next") || url.includes("/watch?") || /comment/i.test(url);
}

function recordingFeed(): { urls: string[]; fetcher: PageFetcher } {
  const urls: string[] = [];
  const fetcher: PageFetcher = async (url) => {
    urls.push(url);
    const body = url.includes("feeds/videos.xml") ? FEED : "";
    return { ok: true, status: 200, text: async () => body };
  };
  return { urls, fetcher };
}

describe("extension panel reads", { concurrency: 1 }, () => {
  it("keeps a test fetcher on the feed when the extra reads are not asked for", async () => {
    for (const cache of [undefined, true, false] as const) {
      useCache();
      const { urls, fetcher } = recordingFeed();
      const run = await runExtensionBreakdown({
        refs: [CH],
        fetcher,
        imageFetcher: null,
        ...(cache !== undefined ? { cache } : {}),
      });
      assert.equal(run.status, 0, run.stderr);
      assert.ok(urls.some((url) => url.includes("feeds/videos.xml")));
      assert.deepEqual(urls.filter(extra), []);
    }
  });

  it("asks for the uploads playlist when the panel opts in", async () => {
    const { urls, fetcher } = recordingFeed();
    const options = panelFetchOptions({ fetcher });
    assert.equal(options.history, true);
    assert.equal(options.frames, true);
    assert.equal(options.comments, true);
    assert.equal(options.fetchCache, true);
    assert.equal(Object.hasOwn(options, "cache"), false);
    useCache();
    const run = await runExtensionBreakdown({ refs: [CH], ...options, imageFetcher: null });
    assert.equal(run.status, 0, run.stderr);
    assert.ok(urls.some((url) => url.includes("feeds/videos.xml")));
    assert.ok(urls.some((url) => url.includes(`https://www.youtube.com/playlist?list=UU${CH.slice(2)}`)));

    const quiet = recordingFeed();
    const quietRun = await runExtensionBreakdown({ refs: [CH], fetcher: quiet.fetcher, imageFetcher: null });
    assert.equal(quietRun.status, 0, quietRun.stderr);
    assert.equal(quiet.urls.some((url) => url.includes("playlist?list=UU")), false);

    const cached = recordingFeed();
    const cachedRun = await runExtensionBreakdown({ refs: [CH], fetcher: cached.fetcher, imageFetcher: null, cache: true });
    assert.equal(cachedRun.status, 0, cachedRun.stderr);
    assert.equal(cached.urls.some((url) => url.includes("playlist?list=UU")), false);
  });

  it("reads watch pages, comments and frames, and asks the tab reader", async () => {
    useCache();
    const { urls, fetcher, images, imageFetcher } = richPages();
    const tabs = tabsRecording();
    const options = panelFetchOptions({ fetcher });
    const run = await runExtensionBreakdown({
      refs: [CH],
      ...options,
      imageFetcher,
      now: Date.parse("2026-12-16T00:00:00.000Z"),
      tabs,
    });
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /Read from public YouTube pages\./);
    assert.equal(/Read from the public upload feed\./.test(run.stdout), false);
    assert.ok(urls.some((url) => url.includes("/watch?v=vid0000000")));
    assert.ok(urls.some((url) => url.includes("/youtubei/v1/next")));
    assert.ok(urls.some((url) => url.includes("/youtubei/v1/browse") || url.includes("/youtubei/v1/next")));
    assert.ok(images.some((url) => url.includes("i.ytimg.com")));
    assert.ok(tabs.asked.some((url) => url.includes("watch?v=vid0000000")));
    assert.equal(urls.some((url) => url.includes("timedtext") || url.includes("transcript")), false);
  });

  it("still writes a report from the public pages when the feed answers 503", async () => {
    useCache();
    const { urls, fetcher, imageFetcher } = richPages(503);
    const run = await runExtensionBreakdown({
      refs: [CH],
      ...panelFetchOptions({ fetcher }),
      imageFetcher,
      now: Date.parse("2026-12-16T00:00:00.000Z"),
      tabs: tabsRecording(),
    });
    assert.equal(run.status, 0, run.stderr);
    assert.ok(run.html?.includes("Fictional Harbour"));
    assert.match(run.stdout, /Read from public YouTube pages\./);
    assert.match(run.stdout, /YouTube's public feed did not answer/);
    assert.ok(urls.some((url) => url.includes(`https://www.youtube.com/playlist?list=UU${CH.slice(2)}`)));
    assert.ok(urls.some((url) => url.includes("/watch?v=vid0000000")));
  });

  it("prints the one-channel sentence when two channels are typed", async () => {
    const two = "UCaaaaaaaaaaaaaaaaaaaaaa UCbbbbbbbbbbbbbbbbbbbbbb";
    assert.deepEqual(panelChannelRefs(two), ["UCaaaaaaaaaaaaaaaaaaaaaa", "UCbbbbbbbbbbbbbbbbbbbbbb"]);
    assert.deepEqual(panelChannelRefs("UCaaaaaaaaaaaaaaaaaaaaaa\nUCbbbbbbbbbbbbbbbbbbbbbb"), ["UCaaaaaaaaaaaaaaaaaaaaaa", "UCbbbbbbbbbbbbbbbbbbbbbb"]);
    assert.deepEqual(panelChannelRefs("UCaaaaaaaaaaaaaaaaaaaaaa"), ["UCaaaaaaaaaaaaaaaaaaaaaa"]);
    assert.deepEqual(panelChannelRefs("https://www.youtube.com/watch?v=abcdefghijk"), ["https://www.youtube.com/watch?v=abcdefghijk"]);
    assert.deepEqual(panelChannelRefs("UCaaaaaaaaaaaaaaaaaaaaaa,UCbbbbbbbbbbbbbbbbbbbbbb"), ["UCaaaaaaaaaaaaaaaaaaaaaa,UCbbbbbbbbbbbbbbbbbbbbbb"]);

    let called = false;
    const run = await runExtensionBreakdown({
      refs: panelChannelRefs(two),
      fetcher: async () => {
        called = true;
        throw new Error("read");
      },
    });
    assert.equal(run.status, 2);
    assert.equal(run.stderr, "The breakdown takes one channel. A second channel was given, and nothing was read.\n");
    assert.equal(called, false);

    const source = readFileSync("extension/panel.ts", "utf8");
    assert.equal(source.includes("panelChannelRefs"), true);
    assert.equal(source.includes("panelFetchOptions"), true);
  });
});
