// Fictional pages only. No real channel is named, and nothing here contacts YouTube.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, it } from "node:test";
import { panelFetchOptions } from "../extension/check-options.ts";
import { runExtensionBreakdown } from "../extension/run.ts";
import { readMeasuredComments } from "../src/ingest/enrich.ts";
import { fetchChannel } from "../src/ingest/youtube.ts";
import { fetchComments, parseComments, parseWatchPage } from "../src/ingest/watch.ts";
import { teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot } from "../src/types.ts";

const CH = "UCfictionalComments00001";
const NOW = Date.parse("2026-12-01T00:00:00Z");
const CONFIG = `"INNERTUBE_API_KEY":"key-123","INNERTUBE_CLIENT_VERSION":"2.20261201.00.00"`;
const QUESTION = "How do I replace the kettle switch?";

const dirs: string[] = [];
afterEach(() => {
  delete process.env.UNBOX_CACHE_DIR;
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function useCache(): void {
  const dir = mkdtempSync(join(tmpdir(), "unbox-comment-read-"));
  dirs.push(dir);
  process.env.UNBOX_CACHE_DIR = dir;
}

const vid = (n: number) => `cmt${String(n).padStart(8, "0")}`;

function page(data: unknown, player: unknown): string {
  return `<html><script>ytcfg.set({${CONFIG}});</script><script>var ytInitialPlayerResponse = ${JSON.stringify(player)};</script><script>var ytInitialData = ${JSON.stringify(data)};</script></html>`;
}

const section = (token: string) => ({
  contents: [{ itemSectionRenderer: { sectionIdentifier: "comment-item-section", contents: [{ continuationItemRenderer: { continuationEndpoint: { continuationCommand: { token } } } }] } }],
});

const panelOnly = (token: string) => ({
  contents: [],
  engagementPanels: [{ engagementPanelSectionListRenderer: { panelIdentifier: "engagement-panel-comments-section", content: { continuationItemRenderer: { continuationEndpoint: { continuationCommand: { token } } } } } }],
});

/** Player response with no video details. The public comment section is still on the page. */
const thinPlayer = { playabilityStatus: { status: "LOGIN_REQUIRED" }, trackingParams: "fictional" };

const commentsJson = (texts: string[]) => ({
  frameworkUpdates: {
    entityBatchUpdate: {
      mutations: texts.map((text, index) => ({
        payload: { commentEntityPayload: { properties: { content: { content: text }, replyLevel: index === 1 ? 1 : 0 } } },
      })),
    },
  },
});

function feed(): string {
  return `<feed><yt:channelId>${CH}</yt:channelId><title>Fictional Comment Bench</title>${[1, 2, 3]
    .map(
      (n) =>
        `<entry><yt:videoId>${vid(n)}</yt:videoId><title>Kettle repair ${n}</title><published>2026-06-0${n}T10:00:00+00:00</published><media:group><media:description>Fictional repair ${n}</media:description></media:group></entry>`,
    )
    .join("")}</feed>`;
}

function reader(watchHtml: (id: string) => string) {
  const calls: string[] = [];
  const fetcher = async (url: string, init?: { body?: string }) => {
    calls.push(init?.body ? `next ${JSON.parse(init.body).continuation}` : url);
    const ok = (body: string) => ({ ok: true, status: 200, text: async () => body });
    if (url.includes("feeds/videos.xml")) return ok(feed());
    if (url.includes("/youtubei/v1/next")) return ok(JSON.stringify(commentsJson([QUESTION, "a reply", QUESTION, "The bench is tidy."])));
    const id = decodeURIComponent(/watch\?v=([^&]+)/.exec(url)?.[1] ?? "");
    if (id) return ok(watchHtml(id));
    return { ok: false, status: 404, text: async () => "" };
  };
  return { fetcher, calls };
}

describe("comment reading", () => {
  it("keeps the comment token when the player response has no video details", () => {
    const html = page(section("comments-thin"), thinPlayer);
    const parsed = parseWatchPage(vid(1), html);
    assert.ok(parsed, "a public page with a comment section is still readable");
    assert.equal(parsed.commentsToken, "comments-thin");
    assert.deepEqual(parsed.config, { apiKey: "key-123", clientVersion: "2.20261201.00.00" });
    assert.equal(parsed.title, undefined);
    assert.equal(parseWatchPage("x", "<html>consent</html>"), undefined);
  });

  it("reads the comment token from the comments panel when the item section has none", () => {
    const parsed = parseWatchPage(vid(1), page(panelOnly("comments-panel"), { videoDetails: { videoId: vid(1), title: "Kettle repair 1" } }));
    assert.equal(parsed?.commentsToken, "comments-panel");
  });

  it("extracts top-level comment text and skips replies", () => {
    assert.deepEqual(parseComments(commentsJson([QUESTION, "a reply", "The bench is tidy."]), 20), [QUESTION, "The bench is tidy."]);
  });

  it("asks for the first comment page when the watch page had no video details", async () => {
    const html = page(section("comments-thin"), thinPlayer);
    const parsed = parseWatchPage(vid(1), html)!;
    const calls: string[] = [];
    const comments = await fetchComments(async (url, init) => {
      calls.push(init?.body ? JSON.parse(init.body).continuation : url);
      return { ok: true, status: 200, text: async () => JSON.stringify(commentsJson([QUESTION, "a reply", "Second question?"])) };
    }, parsed);
    assert.deepEqual(calls, ["comments-thin"]);
    assert.deepEqual(comments, [QUESTION, "Second question?"]);
  });

  it("attaches comments on a sampled channel read and measures a viewer question", async () => {
    useCache();
    const { fetcher, calls } = reader((id) => page(section(`comments-${id}`), thinPlayer));
    const snap = await fetchChannel(CH, { fetcher, history: false, frames: false, comments: true, imageFetcher: null, cache: false, now: NOW });
    assert.ok(calls.some((call) => call.startsWith("next comments-")));
    assert.equal(snap.videos.every((video) => video.comments?.includes(QUESTION)), true);
    const insights = teardownChannel(snap, { now: NOW }).viewerInsights;
    assert.equal(insights.measured, true);
    assert.equal(insights.notMeasured, undefined);
    assert.ok(insights.questions.length > 0);
    assert.equal(JSON.stringify(insights).includes("Not measured: no comments were read."), false);
  });

  it("reads comments for the channel command when the player response has no video details", async () => {
    useCache();
    const snapshot: ChannelSnapshot = {
      channel: { id: CH, title: "Fictional Comment Bench" },
      source: "public-pages",
      fetchedAt: new Date(NOW).toISOString(),
      videos: [1, 2].map((n) => ({
        id: vid(n),
        title: `Kettle repair ${n}`,
        durationSeconds: 600,
        views: 1000 + n,
        publishedAt: "2026-06-01T10:00:00.000Z",
      })),
    };
    const { fetcher } = reader((id) => page(section(`comments-${id}`), thinPlayer));
    const read = await readMeasuredComments(snapshot, fetcher, [vid(1), vid(2)], { cache: false, now: NOW });
    assert.deepEqual(read.videos[0]!.comments, [QUESTION, QUESTION, "The bench is tidy."]);
    const insights = teardownChannel(read, { now: NOW }).viewerInsights;
    assert.equal(insights.measured, true);
    assert.ok(insights.questions.some((item) => item.excerpts.some((excerpt) => excerpt.text.includes("kettle switch"))));
  });

  it("reads comments in the extension breakdown and does not say they were unread", async () => {
    useCache();
    const { fetcher, calls } = reader((id) => page(section(`comments-${id}`), thinPlayer));
    const options = panelFetchOptions({ fetcher });
    assert.equal(options.comments, true);
    const run = await runExtensionBreakdown({
      refs: [CH],
      ...options,
      history: false,
      frames: false,
      imageFetcher: null,
      cache: false,
      now: NOW,
      lang: "vi",
    });
    assert.equal(run.status, 0, run.stderr);
    assert.ok(calls.some((call) => call.includes("/watch?v=")));
    assert.ok(calls.some((call) => call.startsWith("next comments-")));
    assert.equal(run.html?.includes("Chưa đo được: chưa đọc bình luận."), false);
    assert.equal(run.html?.includes("Not measured: no comments were read."), false);
    assert.match(run.html ?? "", /kettle switch|Khán giả đang hỏi/i);
  });

  it("stays quiet when the page has no comment section and no video details", async () => {
    assert.equal(parseWatchPage(vid(1), "<html><script>var ytInitialPlayerResponse = {\"playabilityStatus\":{\"status\":\"LOGIN_REQUIRED\"}};</script></html>"), undefined);
    useCache();
    const { fetcher, calls } = reader(() => "<html><body>no player data</body></html>");
    const snap = await fetchChannel(CH, { fetcher, history: false, frames: false, comments: true, imageFetcher: null, cache: false, now: NOW });
    assert.equal(calls.some((call) => call.startsWith("next ")), false);
    assert.equal(snap.videos.every((video) => video.comments === undefined), true);
    assert.equal(teardownChannel(snap, { now: NOW }).viewerInsights.notMeasured, "Not measured: no comments were read.");
  });
});
