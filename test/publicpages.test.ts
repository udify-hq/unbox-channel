// Copied from unbox-channel@53cd10c (test/publicpages.test.ts). Changes for Unbox are listed in NOTICE.
// Pages are invented and only copy the shape of what a signed-out browser receives. No real channel is named.
import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import jpeg from "jpeg-js";
import { Refused, findAll, jsonAfter, paced, pageConfig } from "../src/ingest/pages.ts";
import { fetchUploads, fetchUploadsCached, parseClock, parseUploads, parseViewCount } from "../src/ingest/uploads.ts";
import { parseComments, parseWatchPage } from "../src/ingest/watch.ts";
import { runBreakdownCommand } from "../src/breakdown-run.ts";
import { fetchChannel, RunStopped, stopWhenStale, uploadHistoryWasPartial } from "../src/ingest/youtube.ts";
import { isHash } from "../src/phash.ts";

const CH = "UCfictional0000000000000";
const vid = (i: number) => `vid${String(i).padStart(8, "0")}`;
// Continuation pages (page 2 on) give the count only as short text ("1.2M views"), with no accessibility label.
const lockup = (i: number, short = false) => ({
  lockupViewModel: {
    contentId: vid(i),
    contentType: "LOCKUP_CONTENT_TYPE_VIDEO",
    contentImage: { thumbnailViewModel: { overlays: [{ thumbnailBottomOverlayViewModel: { badges: [{ thumbnailBadgeViewModel: { text: "13:18" } }] } }] } },
    metadata: { lockupMetadataViewModel: { title: { content: `Harbour story number ${i} {with a brace}` }, metadata: { contentMetadataViewModel: { metadataRows: [{ metadataParts: [{ text: { content: "Tidepool Atlas" } }] }, { metadataParts: short ? [{ text: { content: `${i + 1}.2M views` } }, { text: { content: "1 year ago" } }] : [{ text: { content: "1.4K" }, accessibilityLabel: `${i + 1}.4 thousand views` }] }] } } } },
  },
});
const more = (token: string) => ({ continuationItemRenderer: { continuationEndpoint: { continuationCommand: { token } } } });
const CONFIG = `"INNERTUBE_API_KEY":"key-123","INNERTUBE_CLIENT_VERSION":"2.20261201.00.00"`;
const page = (data: unknown, player?: unknown) => `<html><script>ytcfg.set({${CONFIG}});</script>${player ? `<script>var ytInitialPlayerResponse = ${JSON.stringify(player)};</script>` : ""}<script>var ytInitialData = ${JSON.stringify(data)};</script></html>`;
const playlist = page({ contents: [...Array.from({ length: 20 }, (_, i) => lockup(i)), more("page-2")] });
const page2 = { onResponseReceivedActions: [{ appendContinuationItemsAction: { continuationItems: Array.from({ length: 5 }, (_, i) => lockup(20 + i, true)) } }] };
const SPEC = "https://i.ytimg.com/sb/x/storyboard3_L$L/$N.jpg?sqp=q|48#27#100#10#10#0#default#rs$A|64#36#12#2#2#2000#M$M#rs$B";
const watch = (i: number, captions = true) =>
  page(
    { contents: [{ itemSectionRenderer: { sectionIdentifier: "comment-item-section", contents: [more(`comments-${i}`)] } }] },
    {
      videoDetails: { videoId: vid(i), title: `Harbour story number ${i}`, lengthSeconds: "798", viewCount: "1443", shortDescription: `What story ${i} covers.` },
      microformat: { playerMicroformatRenderer: { publishDate: `2026-0${1 + (i % 9)}-1${i % 9}T07:47:33-08:00` } },
      captions: captions ? { playerCaptionsTracklistRenderer: { captionTracks: [{ languageCode: "en", kind: "asr", baseUrl: "https://www.youtube.com/api/timedtext?v=x&exp=xpe&lang=en" }] } } : undefined,
      storyboards: { playerStoryboardSpecRenderer: { spec: SPEC } },
    },
  );
const comments = (texts: string[]) => ({ frameworkUpdates: { entityBatchUpdate: { mutations: [{ payload: { somethingElse: {} } }, ...texts.map((t, k) => ({ payload: { commentEntityPayload: { properties: { content: { content: t }, replyLevel: k === 1 ? 1 : 0, authorButtonA11y: "@someone" } } } }))] } } });
const FEED = `<feed><yt:channelId>${CH.slice(2)}</yt:channelId><title>Tidepool Atlas</title>${[0, 1, 2].map((i) => `<entry><yt:videoId>${vid(i)}</yt:videoId><title>Harbour story number ${i}</title><published>2026-11-0${i + 1}T10:00:00+00:00</published><media:group><media:description>From the feed ${i}</media:description></media:group></entry>`).join("")}</feed>`;

function stub(over: Record<string, () => { status: number; body: string }> = {}) {
  const calls: string[] = [];
  const fetcher = async (url: string, init?: { body?: string }) => {
    calls.push(init?.body ? `${url} ${JSON.parse(init.body).continuation}` : url);
    for (const [part, make] of Object.entries(over))
      if (url.includes(part)) {
        const r = make();
        return { ok: r.status === 200, status: r.status, text: async () => r.body };
      }
    const ok = (body: string) => ({ ok: true, status: 200, text: async () => body });
    if (url.includes("feeds/videos.xml")) return ok(FEED);
    if (url.includes("/playlist?list=UU")) return ok(playlist);
    if (url.includes("/youtubei/v1/browse")) return ok(JSON.stringify(page2));
    if (url.includes("/youtubei/v1/next")) return ok(JSON.stringify(comments(["First comment", "a reply", "ai voice again", "Third comment", "Fourth", "Fifth", "Sixth"])));
    const m = url.match(/watch\?v=vid0*(\d+)/);
    if (m) return ok(watch(Number(m[1])));
    return { ok: false, status: 404, text: async () => "" };
  };
  return { fetcher, calls };
}
// A 2 x 2 sheet whose four frames differ from each other and from video to video.
function sheet(seed: number): Uint8Array {
  const [w, h] = [128, 72];
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const cell = (y >= 36 ? 2 : 0) + (x >= 64 ? 1 : 0);
      const p = (y * w + x) * 4;
      data[p] = data[p + 1] = data[p + 2] = Math.round(128 + 110 * Math.sin((x * (cell + 2 + seed)) / 17) * Math.cos((y * (seed + 3)) / (5 + cell)));
      data[p + 3] = 255;
    }
  return jpeg.encode({ data, width: w, height: h }, 90).data;
}

test("page helpers: embedded JSON, deep search and the page's own client settings", () => {
  assert.deepEqual(jsonAfter('x var ytInitialData = {"a":{"b":"} tricky \\" {"}}; rest', "var ytInitialData = "), { a: { b: '} tricky " {' } });
  assert.equal(jsonAfter("nothing here", "var ytInitialData = "), undefined);
  assert.deepEqual(findAll({ a: [{ k: 1 }, { z: { k: 2 } }] }, "k"), [1, 2]);
  assert.deepEqual(pageConfig(playlist), { apiKey: "key-123", clientVersion: "2.20261201.00.00" });
});

test("uploads: the whole history is listed across pages, with lengths and rounded views", async () => {
  assert.equal(parseViewCount("1.4 thousand views"), 1400);
  assert.equal(parseViewCount("190 views"), 190);
  assert.equal(parseViewCount("2.3 million views"), 2_300_000);
  assert.equal(parseViewCount("No views"), 0);
  assert.equal(parseViewCount("11M views"), 11_000_000);
  assert.equal(parseClock("1:02:03"), 3723);
  assert.equal(parseClock("LIVE"), undefined);
  assert.equal(parseUploads({ x: [{ lockupViewModel: { contentId: "PLnotavideo", contentType: "LOCKUP_CONTENT_TYPE_PLAYLIST", metadata: { lockupMetadataViewModel: { title: { content: "A playlist" } } } } }] }).length, 0);
  const { fetcher, calls } = stub();
  const videos = await fetchUploads(fetcher, CH, 2000);
  assert.equal(videos.length, 25);
  assert.deepEqual(videos[3], { id: vid(3), title: "Harbour story number 3 {with a brace}", views: 4400, durationSeconds: 798 });
  assert.equal(videos[22]!.views, 23_200_000, "a continuation page's short view text is read");
  assert.equal(videos.filter((v) => v.views === undefined).length, 0);
  assert.equal(calls.length, 2);
  assert.match(calls[1]!, /browse.* page-2$/);
  assert.equal((await fetchUploads(stub().fetcher, CH, 10)).length, 10);
  await assert.rejects(fetchUploads(stub({ "/playlist": () => ({ status: 429, body: "" }) }).fetcher, CH, 10), Refused);
});

test("watch page: date, length, captions that need a verified browser, storyboard and comments token", () => {
  const w = parseWatchPage(vid(3), watch(3))!;
  assert.equal(w.publishedAt, "2026-04-13T15:47:33.000Z");
  assert.equal(w.durationSeconds, 798);
  assert.equal(w.views, 1443);
  assert.deepEqual(w.captionTracks, [{ language: "en", auto: true, needsToken: true, url: "https://www.youtube.com/api/timedtext?v=x&exp=xpe&lang=en" }]);
  assert.equal(w.storyboardSpec, SPEC);
  assert.equal(w.commentsToken, "comments-3");
  assert.equal(parseWatchPage("x", "<html>consent</html>"), undefined);
  assert.deepEqual(parseComments(comments(["One", "a reply", "Three"]), 20), ["One", "Three"]);
  assert.deepEqual(parseComments({}, 20), []);
});

test("a channel is read without a key: history, dates, frames and comments, for the sampled videos only", async () => {
  const { fetcher, calls } = stub();
  const sheets: string[] = [];
  const snap = await fetchChannel(CH, { fetcher, history: true, frames: true, comments: true, recentVideos: 6, mostViewedVideos: 2, imageFetcher: async (url) => (url.includes("/sb/") ? (sheets.push(url), sheet(sheets.length)) : null) });
  assert.equal(snap.source, "public-pages");
  assert.equal(snap.videos.length, 25);
  // Feed videos keep the feed's exact date; sampled older ones get theirs from the video page.
  assert.equal(snap.videos[0]!.publishedAt, "2026-11-01T10:00:00+00:00");
  assert.equal(snap.videos[0]!.description, "From the feed 0");
  const read = snap.videos.filter((v) => v.frames);
  assert.equal(read.length, 8);
  assert.equal(calls.filter((c) => c.includes("watch?v=")).length, 8);
  assert.ok(read.every((v) => v.publishedAt && v.frames!.hashes.length === 12 && v.frames!.hashes.every(isHash) && v.frames!.intervalSeconds === 2));
  assert.deepEqual(read[0]!.comments, ["First comment", "ai voice again", "Third comment", "Fourth", "Fifth", "Sixth"]);
  // The two most viewed older videos are the ones with the highest listed views.
  assert.ok(snap.videos[24]!.frames && snap.videos[23]!.frames && !snap.videos[22]!.frames);
  assert.equal(sheets.length, 24);
  assert.ok(read.every((v) => v.captions === "locked"));
  assert.equal(snap.source, "public-pages");
});

test("when YouTube refuses, reading stops there, nothing is retried and the report says so", async () => {
  let watched = 0;
  const { fetcher, calls } = stub({ "watch?v=": () => (++watched > 2 ? { status: 429, body: "" } : { status: 200, body: watch(watched) }) });
  const snap = await fetchChannel(CH, { fetcher, history: true, frames: false, comments: true, recentVideos: 6, mostViewedVideos: 0, imageFetcher: null });
  assert.equal(calls.filter((c) => c.includes("watch?v=")).length, 3);
  assert.equal(snap.videos.filter((v) => v.comments).length, 2);
  assert.match(snap.notes!.join(" "), /YouTube stopped answering after 2 of 6 sampled videos \(YouTube answered HTTP 429\.\) Nothing was retried/);
  const blocked = await fetchChannel(CH, { fetcher: stub({ "/playlist": () => ({ status: 403, body: "" }) }).fetcher, history: true, frames: false, comments: false, imageFetcher: null });
  assert.equal(blocked.source, "rss");
  assert.equal(blocked.videos.length, 3);
  assert.match(blocked.notes![0]!, /The upload history could not be read \(YouTube answered HTTP 403/);
  assert.equal(uploadHistoryWasPartial(blocked), true);
  assert.equal(uploadHistoryWasPartial(snap), false);
});

test("the readers can be turned off, and requests are spaced out", async () => {
  const { fetcher, calls } = stub();
  const snap = await fetchChannel(CH, { fetcher, history: false, frames: false, comments: false, imageFetcher: null });
  assert.equal(snap.source, "rss");
  assert.deepEqual(calls, [`https://www.youtube.com/feeds/videos.xml?channel_id=${CH}`]);
  const at: number[] = [];
  const slow = paced(async () => (at.push(Date.now()), { ok: true, status: 200, text: async () => "" }), 40);
  await Promise.all([slow("a"), slow("b"), slow("c")]);
  assert.ok(at[1]! - at[0]! >= 35 && at[2]! - at[1]! >= 35);
});

// Frame cache (#22). Every test uses its own temporary cache folder.
async function inCache(fn: (dir: string) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), "unbox-frames-"));
  process.env.UNBOX_CACHE_DIR = dir;
  try {
    await fn(dir);
  } finally {
    delete process.env.UNBOX_CACHE_DIR;
    rmSync(dir, { recursive: true, force: true });
  }
}
const readFramesOnce = async (cache: boolean, images: (url: string) => Promise<Uint8Array | null>, maxSheetsPerVideo = 12) =>
  fetchChannel(CH, { fetcher: stub().fetcher, history: true, frames: true, comments: false, cache, recentVideos: 3, mostViewedVideos: 0, maxSheetsPerVideo, imageFetcher: images });
const counting = () => {
  const urls: string[] = [];
  const images = async (url: string) => (url.includes("/sb/") ? (urls.push(url), sheet(urls.length % 5)) : null);
  return { urls, images };
};
const framesOf = (snap: { videos: { id: string; frames?: unknown }[] }) => snap.videos.filter((v) => v.frames).map((v) => [v.id, v.frames]);

test("frame cache: a second run reuses the frames and reads no storyboard sheet, and says so", async () => {
  await inCache(async () => {
    const first = counting();
    const a = await readFramesOnce(true, first.images);
    assert.equal(first.urls.length, 9);
    const second = counting();
    const b = await readFramesOnce(true, second.images);
    assert.equal(second.urls.length, 0);
    assert.deepEqual(framesOf(b), framesOf(a));
    assert.match(b.notes!.join(" "), /Preview frames of 3 videos came from this machine's cache/);
  });
});

test("frame cache: with the cache off nothing is read from it or written to it", async () => {
  await inCache(async (dir) => {
    await readFramesOnce(true, counting().images);
    const off = counting();
    await readFramesOnce(false, off.images);
    assert.equal(off.urls.length, 9);
    rmSync(join(dir, "frames"), { recursive: true, force: true });
    await readFramesOnce(false, counting().images);
    assert.ok(!existsSync(join(dir, "frames")));
  });
});

test("frame cache: an incomplete read is not kept, so the next run reads the sheets again", async () => {
  await inCache(async () => {
    let n = 0;
    await readFramesOnce(true, async (url) => (url.includes("/sb/") ? (++n % 3 === 0 ? null : sheet(n % 5)) : null));
    const again = counting();
    await readFramesOnce(true, again.images);
    assert.equal(again.urls.length, 9);
  });
});

test("frame cache: an entry read with another sheet limit, another format or a broken file is not used", async () => {
  await inCache(async (dir) => {
    await readFramesOnce(true, counting().images);
    const fewer = counting();
    await readFramesOnce(true, fewer.images, 2);
    assert.equal(fewer.urls.length, 6);
    const files = readdirSync(join(dir, "frames"));
    writeFileSync(join(dir, "frames", files[0]!), "{not json");
    const old = JSON.parse(readFileSync(join(dir, "frames", files[1]!), "utf8"));
    writeFileSync(join(dir, "frames", files[1]!), JSON.stringify({ ...old, version: 0 }));
    const after = counting();
    const snap = await readFramesOnce(true, after.images, 2);
    assert.equal(after.urls.length, 4);
    assert.equal(snap.videos.filter((v) => v.frames).length, 3);
  });
});

// Upload history cache (#42). Every test uses its own temporary cache folder.
const DAY = 86_400_000;
const historyOnce = (fetcher: Parameters<typeof fetchUploadsCached>[0], opts: { cache?: boolean; max?: number; now?: number } = {}) =>
  fetchUploadsCached(fetcher, CH, opts.max ?? 2000, { cache: opts.cache ?? true, now: opts.now ?? Date.parse("2026-12-07T10:00:00Z") });
const withNew = (n: number) => page({ contents: [...Array.from({ length: n }, (_, i) => lockup(100 + i)), ...Array.from({ length: 20 - n }, (_, i) => lockup(i)), more("page-2")] });

test("history cache: a second run reads one page and returns the same list", async () => {
  await inCache(async () => {
    const first = stub();
    const a = await historyOnce(first.fetcher);
    assert.equal(first.calls.length, 2);
    assert.equal(a.note, undefined);
    const second = stub();
    const b = await historyOnce(second.fetcher, { now: Date.parse("2026-12-09T10:00:00Z") });
    assert.equal(second.calls.length, 1);
    assert.deepEqual(b.videos, a.videos);
    assert.match(b.note!, /Upload history: 0 new videos read, the rest from this machine's cache \(read 2 days ago\)/);
  });
});

test("history cache: new videos on top are read and put first, with no duplicates", async () => {
  await inCache(async () => {
    const a = await historyOnce(stub().fetcher);
    const second = stub({ "/playlist?list=UU": () => ({ status: 200, body: withNew(3) }) });
    const b = await historyOnce(second.fetcher);
    assert.equal(second.calls.length, 1);
    assert.deepEqual(b.videos.slice(0, 3).map((v) => v.id), [vid(100), vid(101), vid(102)]);
    assert.deepEqual(b.videos.slice(3).map((v) => v.id), a.videos.map((v) => v.id));
    assert.equal(new Set(b.videos.map((v) => v.id)).size, b.videos.length);
    assert.match(b.note!, /3 new videos read/);
  });
});

test("history cache: an old, partial, other-limit or broken entry is not used", async () => {
  await inCache(async (dir) => {
    await historyOnce(stub().fetcher);
    const old = stub();
    await historyOnce(old.fetcher, { now: Date.parse("2026-12-07T10:00:00Z") + 8 * DAY });
    assert.equal(old.calls.length, 2);
    // Read with a limit of 10: not read to the end. A run with the same limit uses it, one with another limit does not.
    rmSync(join(dir, "uploads"), { recursive: true, force: true });
    await historyOnce(stub().fetcher, { max: 10, now: Date.parse("2026-12-15T10:00:00Z") });
    const same = stub();
    assert.equal((await historyOnce(same.fetcher, { max: 10, now: Date.parse("2026-12-15T10:30:00Z") })).videos.length, 10);
    assert.equal(same.calls.length, 1);
    const other = stub();
    const c = await historyOnce(other.fetcher, { now: Date.parse("2026-12-15T11:00:00Z") });
    assert.equal(other.calls.length, 2);
    assert.equal(c.videos.length, 25);
    const files = readdirSync(join(dir, "uploads"));
    writeFileSync(join(dir, "uploads", files[0]!), "{not json");
    const broken = stub();
    await historyOnce(broken.fetcher, { now: Date.parse("2026-12-15T12:00:00Z") });
    assert.equal(broken.calls.length, 2);
  });
});

test("history cache: with the cache off every page is read and nothing is written", async () => {
  await inCache(async (dir) => {
    const off = stub();
    await historyOnce(off.fetcher, { cache: false });
    await historyOnce(off.fetcher, { cache: false });
    assert.equal(off.calls.length, 4);
    assert.ok(!existsSync(join(dir, "uploads")));
  });
});

test("history cache: a sampled video is checked with the title on its own page", async () => {
  const snap = await fetchChannel(CH, { fetcher: stub().fetcher, history: true, frames: false, comments: true, cache: false, recentVideos: 5, mostViewedVideos: 0 });
  const v4 = snap.videos.find((v) => v.id === vid(4))!;
  assert.equal(v4.title, "Harbour story number 4");
});

test("watch page: comments turned off are told apart from comments that were not read", () => {
  const offNotice = { messageRenderer: { text: { runs: [{ text: "Comments are turned off. " }, { text: "Learn more" }] } } };
  const player = { videoDetails: { videoId: vid(1), title: "Harbour story number 1" } };
  const turnedOff = parseWatchPage(vid(1), page({ contents: [{ itemSectionRenderer: { sectionIdentifier: "comment-item-section", contents: [offNotice] } }] }, player))!;
  assert.equal(turnedOff.commentsOff, true);
  assert.equal(turnedOff.commentsToken, undefined);
  // The same words in the page's own strings, as every watch page carries them, are not a notice.
  const open = parseWatchPage(vid(1), page({ contents: [{ itemSectionRenderer: { sectionIdentifier: "comment-item-section", contents: [more("comments-1")] } }], strings: { COMMENTS_DISABLED: "Comments are turned off." } }, player))!;
  assert.equal(open.commentsOff, undefined);
  assert.ok(open.commentsToken);
});

// Comments cache (#61). Every test uses its own temporary cache folder.
const DEC7 = Date.parse("2026-12-07T10:00:00Z");
const commentsRun = (fetcher: ReturnType<typeof stub>["fetcher"], opts: { cache?: boolean; now?: number } = {}) =>
  fetchChannel(CH, { fetcher, history: true, frames: false, comments: true, cache: opts.cache ?? true, recentVideos: 5, mostViewedVideos: 0, now: opts.now ?? DEC7 });
const commentCalls = (calls: string[]) => calls.filter((c) => c.includes("/youtubei/v1/next")).length;
const watchCalls = (calls: string[]) => calls.filter((c) => c.includes("watch?v=")).length;
const commentsOf = (snap: { videos: { id: string; comments?: string[]; commentsOff?: true }[] }) => snap.videos.filter((v) => v.comments || v.commentsOff).map((v) => [v.id, v.comments ?? "off"]);

test("comments cache: a second run reuses older videos' comments and still reads every watch page", async () => {
  await inCache(async () => {
    const first = stub();
    const a = await commentsRun(first.fetcher);
    assert.equal(commentCalls(first.calls), 5);
    const second = stub();
    const b = await commentsRun(second.fetcher, { now: DEC7 + 86_400_000 });
    assert.equal(commentCalls(second.calls), 0);
    assert.equal(watchCalls(second.calls), 5);
    assert.deepEqual(commentsOf(b), commentsOf(a));
    assert.match(b.notes!.join(" "), /Comments of 5 videos came from this machine's cache/);
  });
});

test("comments cache: videos published 14 days ago or less have their comments read again", async () => {
  await inCache(async () => {
    // The feed dates videos 0 to 2 on 1 to 3 November; the others are older.
    const now = Date.parse("2026-11-10T10:00:00Z");
    await commentsRun(stub().fetcher, { now });
    const second = stub();
    await commentsRun(second.fetcher, { now: now + 3_600_000 });
    assert.equal(commentCalls(second.calls), 3);
  });
});

test("comments cache: an old, other-version or broken entry is not used", async () => {
  await inCache(async (dir) => {
    await commentsRun(stub().fetcher);
    const late = stub();
    await commentsRun(late.fetcher, { now: DEC7 + 4 * 86_400_000 });
    assert.equal(commentCalls(late.calls), 5);
    const files = readdirSync(join(dir, "comments"));
    writeFileSync(join(dir, "comments", files[0]!), "{not json");
    const old = JSON.parse(readFileSync(join(dir, "comments", files[1]!), "utf8"));
    writeFileSync(join(dir, "comments", files[1]!), JSON.stringify({ ...old, version: 0 }));
    const after = stub();
    await commentsRun(after.fetcher, { now: DEC7 + 4 * 86_400_000 + 3_600_000 });
    assert.equal(commentCalls(after.calls), 2);
  });
});

test("comments cache: with the cache off every comments page is read and nothing is written", async () => {
  await inCache(async (dir) => {
    const off = stub();
    await commentsRun(off.fetcher, { cache: false });
    await commentsRun(off.fetcher, { cache: false });
    assert.equal(commentCalls(off.calls), 10);
    assert.ok(!existsSync(join(dir, "comments")));
  });
});

test("comments cache: comments turned off since the last run are reported as off", async () => {
  await inCache(async () => {
    await commentsRun(stub().fetcher);
    const offNotice = { messageRenderer: { text: { runs: [{ text: "Comments are turned off. " }, { text: "Learn more" }] } } };
    const turnedOff = page({ contents: [{ itemSectionRenderer: { sectionIdentifier: "comment-item-section", contents: [offNotice] } }] }, { videoDetails: { videoId: vid(1), title: "Harbour story number 1" } });
    const b = await commentsRun(stub({ "watch?v=vid00000001": () => ({ status: 200, body: turnedOff }) }).fetcher, { now: DEC7 + 3_600_000 });
    const v1 = b.videos.find((v) => v.id === vid(1))!;
    assert.equal(v1.commentsOff, true);
    assert.equal(v1.comments, undefined);
  });
});

test("a cancelled run does not request the next page and does not say YouTube refused", async () => {
  let live = true;
  const calls: string[] = [];
  const fetcher = stopWhenStale(async (url) => {
    calls.push(url);
    live = false;
    return { ok: true, status: 200, text: async () => "" };
  }, () => live);
  assert.equal((await fetcher("https://example.test/first")).status, 200);
  await assert.rejects(fetcher("https://example.test/second"), RunStopped);
  assert.deepEqual(calls, ["https://example.test/first"]);

  const run = await runBreakdownCommand({
    refs: [CH],
    files: [],
    drop: [],
    add: [],
    confirm: false,
    fetcher: async () => ({ ok: true, status: 200, text: async () => "" }),
    isCurrent: () => false,
    history: false,
    frames: false,
    comments: false,
    cache: false,
    now: Date.parse("2026-12-01T00:00:00Z"),
  });
  assert.equal(run.status, 0);
  assert.equal(run.reportPath, undefined);
  assert.equal(run.stderr.includes("YouTube stopped"), false);
});

test("history: a refused load-more keeps the first page, says so, and is not kept in the cache", async () => {
  await inCache(async () => {
    const refused = stub({ "/youtubei/v1/browse": () => ({ status: 403, body: "" }) });
    const a = await historyOnce(refused.fetcher);
    assert.equal(a.videos.length, 20);
    assert.ok(a.videos.every((v) => v.durationSeconds !== undefined));
    assert.match(a.note!, /^The upload history could not be read in full \(YouTube answered HTTP 403\.\) Only the newest 20 uploads were listed\.$/);
    const again = stub();
    const b = await historyOnce(again.fetcher);
    assert.equal(again.calls.length, 2, "the cut-short list was not kept, so it is read again");
    assert.equal(b.videos.length, 25);
    const noCache = await historyOnce(stub({ "/youtubei/v1/browse": () => ({ status: 403, body: "" }) }).fetcher, { cache: false });
    assert.equal(noCache.videos.length, 20);
    assert.match(noCache.note!, /could not be read in full/);
  });
});

test("history: a list that stops at the video limit says older uploads were left out, read fresh or from the cache", async () => {
  await inCache(async () => {
    const a = await historyOnce(stub().fetcher, { max: 20 });
    assert.equal(a.videos.length, 20);
    assert.match(a.capped!, /^Upload history: only the newest 20 uploads were read \(the limit for one read\); older uploads are left out\.$/);
    const b = await historyOnce(stub().fetcher, { max: 20, now: Date.parse("2026-12-08T10:00:00Z") });
    assert.match(b.capped!, /only the newest 20 uploads were read/);
    const noCache = await historyOnce(stub().fetcher, { max: 20, cache: false });
    assert.match(noCache.capped!, /only the newest 20 uploads were read/);
    const whole = await historyOnce(stub().fetcher, { cache: false });
    assert.equal(whole.capped, undefined);
  });
});
