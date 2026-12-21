// Channels, videos and comments are invented in memory. No comment text is written to a file.
// Spec: design/specs/2026-12-10-comment-themes.md, approved at 71c2597. Issue #39. Option A for questions 1–5.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runBreakdownCommand } from "../src/breakdown-run.ts";
import { compareChannels, renderChannelsMarkdown } from "../src/channels.ts";
import { runChannelCommand } from "../src/channel-run.ts";
import { COMMENT_THEMES, TOP_VS_REST, TOPICS } from "../src/config.ts";
import { EXPLAIN, SIGNALS } from "../src/explain.ts";
import { readMeasuredComments } from "../src/ingest/enrich.ts";
import { parseComments } from "../src/ingest/watch.ts";
import { buildReport } from "../src/report/build.ts";
import { renderHtml } from "../src/report/html.ts";
import { commentThemeLines, commentThemes, measuredCommentVideoIds } from "../src/signals/comment-themes.ts";
import { usualLevel } from "../src/signals/usual-level.ts";
import { words } from "../src/text.ts";
import { renderMarkdown, teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const NOW = Date.parse("2026-12-01T00:00:00Z");
const DAY = 86_400_000;
const FILL = "the and to make a";
const LONG = "before words sit kettle alpha bravo charlie delta echo foxtrot golf hotel india juliet kilo";
const root = fileURLToPath(new URL("..", import.meta.url));
const cacheDir = mkdtempSync(join(tmpdir(), "unbox-comment-themes-"));

const channel = (n: number, highs: number[], id = "UCfictionalComments00001"): ChannelSnapshot => ({
  channel: { id, title: "Fictional Bench" },
  source: "file",
  fetchedAt: new Date(NOW).toISOString(),
  videos: Array.from({ length: n }, (_, i): Video => ({
    id: `fict${String(i).padStart(7, "0")}`,
    title: `Fictional tape ${i}`,
    durationSeconds: 600,
    views: highs.includes(i) ? 50_000 : 10_000,
    publishedAt: new Date(NOW - (40 + 7 * i) * DAY).toISOString(),
  })),
});

const rows = (count: number, word?: string, hits = count): string[] =>
  Array.from({ length: count }, (_, i) => (word && i < hits ? `${FILL} ${word}` : FILL));

const section = (md: string): string => {
  const start = md.indexOf("## Viewer insights");
  assert.ok(start >= 0);
  const next = md.indexOf("\n## ", start + 1);
  return md.slice(start, next === -1 ? undefined : next);
};

const authorPayload = (body: string) => ({
  frameworkUpdates: {
    entityBatchUpdate: {
      mutations: [
        {
          payload: {
            commentEntityPayload: {
              properties: {
                content: { content: body },
                replyLevel: 0,
                author: { displayName: "Fictional Author" },
              },
              author: { displayName: "Fictional Author" },
            },
          },
        },
      ],
    },
  },
});

test("explain lists comment-themes after top-vs-rest and prints the floors", () => {
  assert.equal(SIGNALS[SIGNALS.indexOf("top-vs-rest") + 1], "comment-themes");
  assert.equal(COMMENT_THEMES.minComments, 20);
  assert.equal(COMMENT_THEMES.minTop, 3);
  assert.equal(COMMENT_THEMES.minRest, 5);
  assert.equal(COMMENT_THEMES.minSharedComments, 2);
  assert.equal(COMMENT_THEMES.minVideos, 2);
  assert.equal("maxExcerptWords" in COMMENT_THEMES, false);
  assert.equal("maxExcerpts" in COMMENT_THEMES, false);
  assert.equal(TOP_VS_REST.minRest, 10);
  assert.equal(TOPICS.maxShare, 0.4);
  const text = EXPLAIN["comment-themes"];
  assert.match(text, /not the audience/);
  assert.match(text, /provisional/);
  assert.match(text, /does not write a name/);
  assert.match(text, /does not call a model/);
  assert.match(text, new RegExp(String(COMMENT_THEMES.minComments)));
  assert.match(text, new RegExp(`${COMMENT_THEMES.minTop} top videos and ${COMMENT_THEMES.minRest} others`));
  assert.match(text, /40%/);
  assert.match(text, /1 to 10 words/);
  assert.doesNotMatch(text, /at most 10 words/);
  assert.doesNotMatch(text, /up to 2/);
});

test("below the minimum: 19 comments and turned-off comments do not count, and no excerpt is printed", () => {
  const base = channel(20, [5, 6, 7]);
  const snapshot: ChannelSnapshot = {
    ...base,
    videos: base.videos.map((video) => {
      if (video.id === "fict0000005" || video.id === "fict0000006") return { ...video, comments: rows(20) };
      if (video.id === "fict0000007") return { ...video, comments: rows(19, "kettle") };
      if (video.id === "fict0000014") return { ...video, commentsOff: true };
      if (video.id === "fict0000013") return { ...video, comments: rows(19) };
      if (["fict0000008", "fict0000009", "fict0000010", "fict0000011", "fict0000012"].includes(video.id)) return { ...video, comments: rows(20) };
      return video;
    }),
  };
  const part = commentThemes(snapshot, usualLevel(snapshot, NOW));
  assert.equal(part.measured, false);
  assert.equal(part.topWithComments, 2);
  assert.equal(part.restWithComments, 5);
  assert.equal(part.notMeasured, "Not measured: 2 top videos and 5 others have 20 comments, 3 and 5 needed.");
  assert.deepEqual(part.themes, []);
  assert.equal(part.tried, 0);
  const md = renderMarkdown(teardownChannel(snapshot, { now: NOW }));
  assert.match(section(md), /## Viewer insights/);
  assert.match(section(md), /Comments are what some viewers wrote, not the audience\. Correlation, not cause\./);
  assert.equal(part.notMeasured, "Not measured: 2 top videos and 5 others have 20 comments, 3 and 5 needed.");
  assert.doesNotMatch(commentThemeLines(part).join("\n"), /Excerpt:/);
});

test("when the usual level is not measured, top videos are not known", () => {
  const snapshot = channel(2, []);
  const part = commentThemes(snapshot, usualLevel(snapshot, NOW));
  assert.equal(part.measured, false);
  assert.equal(part.topWithComments, 0);
  assert.equal(part.restWithComments, 0);
  assert.equal(part.notMeasured, "Not measured: 2 long-form videos, so each video is listed on its own.");
  assert.deepEqual(part.themes, []);
  const md = renderMarkdown(teardownChannel(snapshot, { now: NOW }));
  assert.match(section(md), /Not measured: no comments were read\./);
  assert.match(section(md), /Comments are what some viewers wrote, not the audience\. Correlation, not cause\./);
  assert.equal(part.notMeasured, "Not measured: 2 long-form videos, so each video is listed on its own.");
});

test("quiet: a shared keyword about as common in both groups is not reported", () => {
  const base = channel(20, [5, 6, 7]);
  const withValve = new Set(["fict0000005", "fict0000008", "fict0000009"]);
  const snapshot: ChannelSnapshot = {
    ...base,
    videos: base.videos.map((video) => {
      const usual = usualLevel(base, NOW).videos.some((line) => line.id === video.id);
      if (!usual) return video;
      const hits = video.id === "fict0000005" ? 2 : 1;
      return { ...video, comments: withValve.has(video.id) ? rows(20, "valve", hits) : rows(20) };
    }),
  };
  const teardown = teardownChannel(snapshot, { now: NOW });
  assert.equal(teardown.topVsRest.measured, false);
  assert.equal(teardown.commentThemes.measured, true);
  assert.equal(teardown.commentThemes.themes.length, 1);
  assert.equal(teardown.commentThemes.themes[0]!.keyword, "valve");
  assert.equal(teardown.commentThemes.themes[0]!.reported, false);
  assert.deepEqual(teardown.commentThemes.themes[0]!.excerpts, []);
  assert.equal(teardown.commentThemes.tried, 1);
  const lines = section(renderMarkdown(teardown));
  assert.match(lines, /^## Viewer insights/);
  assert.match(lines, /Comments are what some viewers wrote, not the audience\. Correlation, not cause\./);
  assert.match(commentThemeLines(teardown.commentThemes).join("\n"), /No theme is clearly more common among top videos \(1 tried\)\./);
  assert.doesNotMatch(lines, /score|revenue|viral score|audience wants/i);
  assert.doesNotMatch(lines, /Unbox estimate/);
});

test("one theme is more common among top videos, and every kept comment contributes its sentence", () => {
  const parsed = parseComments(authorPayload(LONG), 20);
  assert.deepEqual(parsed, [LONG]);
  assert.equal(parsed.some((comment) => comment.includes("Fictional Author")), false);
  assert.equal(words(LONG).length, 15);

  const base = channel(30, [10, 11, 12]);
  const kettleHits: Record<string, number> = { fict0000010: 5, fict0000011: 4, fict0000012: 3, fict0000005: 2 };
  const snapshot: ChannelSnapshot = {
    ...base,
    videos: base.videos.map((video) => {
      const measured = usualLevel(base, NOW).videos.some((line) => line.id === video.id);
      if (!measured) return video;
      const hits = kettleHits[video.id] ?? 0;
      const comments = rows(20, hits > 0 ? "kettle" : undefined, hits);
      if (video.id === "fict0000010") comments[0] = parsed[0]!;
      return { ...video, comments };
    }),
  };
  const usual = usualLevel(snapshot, NOW);
  const part = commentThemes(snapshot, usual);
  const kettle = part.themes.find((theme) => theme.keyword === "kettle");
  assert.ok(kettle);
  assert.equal(part.measured, true);
  assert.equal(kettle.id, "comment:kettle");
  assert.equal(kettle.reported, true);
  assert.equal(kettle.comments, 14);
  assert.equal(kettle.videos, 4);
  assert.deepEqual(kettle.top, [3, 3]);
  assert.deepEqual(kettle.rest, [1, 17]);
  assert.equal(kettle.differencePoints, 94.1);
  assert.equal(kettle.p, 0.003996003996003996);
  assert.equal(kettle.name, undefined);
  assert.equal(kettle.excerpts.length, 14);
  assert.equal(kettle.excerpts[0]!.title, "Fictional tape 10");
  assert.equal(kettle.excerpts[0]!.videoId, "fict0000010");
  assert.equal(kettle.excerpts[0]!.text, LONG);
  assert.equal(kettle.excerpts[1]!.text, "the and to make a kettle");
  assert.ok(kettle.excerpts.every((excerpt) => excerpt.text.includes("kettle")));
  assert.ok(new Set(kettle.excerpts.map((excerpt) => excerpt.videoId)).size > 2);
  assert.equal(part.tried, 1);
  assert.equal(part.shuffles, 1000);
  assert.equal(part.themes.some((theme) => theme.keyword === "alpha"), false);

  const teardown = teardownChannel(snapshot, { now: NOW });
  const md = renderMarkdown(teardown);
  const lines = section(md);
  const topAt = md.indexOf("## Top videos vs the rest");
  const themeAt = md.indexOf("## Viewer insights");
  const limitsAt = md.indexOf("## Limits");
  assert.ok(topAt < themeAt && themeAt < limitsAt);
  const themeLines = commentThemeLines(part).join("\n");
  assert.match(themeLines, /- kettle: 14 comments on 4 videos\. 3 of 3 top videos vs 1 of 17 others · more common among top videos \(provisional\)\./);
  assert.match(themeLines, new RegExp(`Excerpt: "${LONG}" — Fictional tape 10 \\(fict0000010\\)`));
  assert.match(themeLines, /Excerpt: "the and to make a kettle" — Fictional tape 11 \(fict0000011\)/);
  assert.ok((themeLines.match(/Excerpt:/g) ?? []).length > 2);
  assert.match(themeLines, /1 themes tried, 1 more common among top videos \(significance corrected for 1 tries, 1,000 shuffles\)\./);
  assert.doesNotMatch(themeLines, /\(judgment\)/);
  assert.doesNotMatch(lines, /viral score|revenue|audience wants|clone|guaranteed|secret|formula/i);

  const json = JSON.stringify(teardown);
  assert.equal(json.includes('"comments":['), false);
  assert.equal(json.includes("Fictional Author"), false);
  assert.equal(json.includes(LONG), true);
  assert.equal(md.includes("Fictional Author"), false);
  assert.equal(commentThemeLines(part).join("\n").includes(LONG), true);

  const bare = teardownChannel(
    { ...snapshot, videos: snapshot.videos.map(({ comments: _comments, ...video }) => video) },
    { now: NOW },
  );
  assert.equal(teardown.topVsRest.tried, bare.topVsRest.tried);
  assert.deepEqual(commentThemes(snapshot, usual), commentThemes(snapshot, usual));
});

test("a name is judgment, and a long name or a quoted comment is left off", () => {
  const base = channel(30, [10, 11, 12]);
  const kettleHits: Record<string, number> = { fict0000010: 5, fict0000011: 4, fict0000012: 3, fict0000005: 2 };
  const snapshot: ChannelSnapshot = {
    ...base,
    videos: base.videos.map((video) => {
      const measured = usualLevel(base, NOW).videos.some((line) => line.id === video.id);
      if (!measured) return video;
      const hits = kettleHits[video.id] ?? 0;
      const comments = rows(20, hits > 0 ? "kettle" : undefined, hits);
      if (video.id === "fict0000010") comments[0] = LONG;
      return { ...video, comments };
    }),
  };
  const usual = usualLevel(snapshot, NOW);
  const plain = commentThemes(snapshot, usual);
  const accepted = commentThemes(snapshot, usual, { kettle: "  shares a fault  " });
  const ten = "red blue green gold iron wood salt sand pine oak";
  const namedTen = commentThemes(snapshot, usual, { kettle: ten });
  const eleven = commentThemes(snapshot, usual, { kettle: "one two three four five six seven eight nine ten eleven" });
  const quoted = commentThemes(snapshot, usual, { kettle: "alpha bravo charlie delta" });
  const broken = commentThemes(snapshot, usual, { kettle: "shares\na fault" });
  assert.equal(plain.themes[0]!.name, undefined);
  assert.equal(plain.themes[0]!.comments, 14);
  assert.equal(accepted.themes[0]!.name, "shares a fault");
  assert.equal(accepted.themes[0]!.comments, 14);
  assert.equal(namedTen.themes[0]!.name, ten);
  assert.equal(eleven.themes[0]!.name, undefined);
  assert.equal(eleven.themes[0]!.comments, 14);
  assert.equal(quoted.themes[0]!.name, undefined);
  assert.equal(quoted.themes[0]!.comments, 14);
  assert.equal(broken.themes[0]!.name, undefined);
  const lines = commentThemeLines(accepted).join("\n");
  assert.match(lines, /- kettle — "shares a fault" \(judgment\): 14 comments on 4 videos\./);
  const quotedLine = commentThemeLines(quoted).find((line) => line.startsWith("- kettle"));
  assert.ok(quotedLine);
  assert.doesNotMatch(quotedLine, /judgment|alpha bravo charlie delta/);
});

test("a names map does not treat constructor as a supplied name", () => {
  const base = channel(20, [5, 6, 7]);
  const measured = new Set(usualLevel(base, NOW).videos.map((line) => line.id));
  const withWord = new Set(["fict0000005", "fict0000006", "fict0000007", "fict0000008"]);
  const snapshot: ChannelSnapshot = {
    ...base,
    videos: base.videos.map((video) => {
      if (!measured.has(video.id)) return video;
      return { ...video, comments: withWord.has(video.id) ? rows(20, "constructor", 2) : rows(20) };
    }),
  };
  const plain = teardownChannel(snapshot, { now: NOW, commentThemeNames: { kettle: "shares a fault" } });
  const theme = plain.commentThemes.themes.find((item) => item.keyword === "constructor");
  assert.ok(theme);
  assert.equal(theme.reported, true);
  assert.equal(theme.name, undefined);
  const line = commentThemeLines(plain.commentThemes).find((row) => row.startsWith("- constructor"));
  assert.ok(line);
  assert.doesNotMatch(line, /judgment/);
  const named = teardownChannel(snapshot, { now: NOW, commentThemeNames: { constructor: "red blue green" } });
  assert.equal(named.commentThemes.themes.find((item) => item.keyword === "constructor")?.name, "red blue green");
  assert.match(commentThemeLines(named.commentThemes).join("\n"), /- constructor — "red blue green" \(judgment\):/);
});

test("themes are not merged, and a keyword on more than 40% of the read videos is not tried", () => {
  const base = channel(20, [5, 6, 7]);
  const measured = new Set(usualLevel(base, NOW).videos.map((line) => line.id));
  const both = new Set(["fict0000005", "fict0000008"]);
  const snapshot: ChannelSnapshot = {
    ...base,
    videos: base.videos.map((video) => {
      if (!measured.has(video.id)) return video;
      if (!both.has(video.id)) return { ...video, comments: rows(20) };
      return { ...video, comments: rows(20, "valve gasket", 2).map((row) => (row.includes("valve") ? `${FILL} valve gasket` : row)) };
    }),
  };
  const part = commentThemes(snapshot, usualLevel(snapshot, NOW));
  assert.deepEqual(
    part.themes.map((theme) => theme.id),
    ["comment:gasket", "comment:valve"],
  );
  assert.ok(part.themes.every((theme) => theme.reported === false));
  assert.equal(part.tried, 2);
  assert.doesNotMatch(part.themes.map((theme) => theme.keyword).join(" "), /·/);

  const wide = new Set(["fict0000008", "fict0000009", "fict0000010", "fict0000011", "fict0000012"]);
  const crowded: ChannelSnapshot = {
    ...base,
    videos: base.videos.map((video) => {
      if (!measured.has(video.id)) return video;
      return { ...video, comments: wide.has(video.id) ? rows(20, "spanner", 2) : rows(20) };
    }),
  };
  const over = commentThemes(crowded, usualLevel(crowded, NOW));
  assert.equal(over.measured, true);
  assert.equal(over.themes.some((theme) => theme.keyword === "spanner"), false);
  assert.equal(over.tried, 0);
});

test("a shorter comment list still answers once the minimum is met", () => {
  const base = channel(20, [5, 6, 7]);
  const measured = usualLevel(base, NOW).videos.map((line) => line.id);
  const snapshot: ChannelSnapshot = {
    ...base,
    videos: base.videos.map((video) => {
      if (!measured.includes(video.id)) return video;
      if (video.id === "fict0000008") return { ...video, comments: rows(5, "washer", 2) };
      if (["fict0000005", "fict0000006", "fict0000007"].includes(video.id)) return { ...video, comments: rows(20, "washer", 2) };
      return { ...video, comments: rows(20) };
    }),
  };
  const part = commentThemes(snapshot, usualLevel(snapshot, NOW));
  const washer = part.themes.find((theme) => theme.keyword === "washer");
  assert.equal(part.measured, true);
  assert.equal(part.topWithComments, 3);
  assert.equal(part.restWithComments, 6);
  assert.ok(washer);
  assert.deepEqual(washer.top, [3, 3]);
  assert.deepEqual(washer.rest, [1, 7]);
});

test("with no comments read the section stays hidden, About says why, and the side-by-side summary leaves it out", () => {
  const snapshot = channel(2, []);
  const teardown = teardownChannel(snapshot, { now: NOW });
  const md = renderMarkdown(teardown);
  const html = renderHtml(buildReport(teardown), { markdown: md });
  const english = html.split('<div class="vi"')[0] ?? "";
  assert.doesNotMatch(english, /<h2>Viewer insights<\/h2>/);
  assert.doesNotMatch(english, /## Viewer insights/);
  const about = english.slice(english.indexOf('class="section about"'));
  assert.match(about, /<b>Viewer insights<\/b>: [^<]*no comments were read/);
  const vietnamese = html.split('<div class="vi"')[1] ?? "";
  assert.doesNotMatch(vietnamese, /## Viewer insights/);

  const other = teardownChannel(channel(4, [], "UCfictionalComments00002"), { now: NOW });
  const side = compareChannels([teardown, other]);
  assert.equal(side.patterns.some((pattern) => pattern.id.startsWith("comment:")), false);
  const summary = renderChannelsMarkdown(side).split(/^# Channel teardown:/m)[0] ?? "";
  assert.doesNotMatch(summary, /Viewer insights/);
  assert.equal(renderChannelsMarkdown(side).split("## Viewer insights").length, 3);
});

test("measured videos are read top then rest, the read does not stop early, and a refusal stops it", async () => {
  const snapshot = channel(20, [5, 6, 7]);
  const ids = measuredCommentVideoIds(usualLevel(snapshot, NOW));
  assert.deepEqual(ids, [
    "fict0000005",
    "fict0000006",
    "fict0000007",
    "fict0000008",
    "fict0000009",
    "fict0000010",
    "fict0000011",
    "fict0000012",
    "fict0000013",
    "fict0000014",
  ]);
  assert.equal(ids.includes("fict0000000"), false);
  assert.equal(ids.includes("fict0000019"), false);

  const watch = (id: string, off = false) => {
    const data = off
      ? { contents: [{ itemSectionRenderer: { sectionIdentifier: "comment-item-section", contents: [{ messageRenderer: { text: { simpleText: "Comments are turned off." } } }] } }] }
      : { contents: [{ itemSectionRenderer: { sectionIdentifier: "comment-item-section", contents: [{ continuationItemRenderer: { continuationEndpoint: { continuationCommand: { token: `c-${id}` } } } }] } }] };
    const player = { videoDetails: { videoId: id, title: id, lengthSeconds: "600", viewCount: "10000" } };
    return `<html><script>ytcfg.set({"INNERTUBE_API_KEY":"key-123","INNERTUBE_CLIENT_VERSION":"2.20261201.00.00"});</script><script>var ytInitialPlayerResponse = ${JSON.stringify(player)};</script><script>var ytInitialData = ${JSON.stringify(data)};</script></html>`;
  };
  const calls: string[] = [];
  const fetcher = async (url: string, init?: { body?: string }) => {
    calls.push(init?.body ? `next ${JSON.parse(init.body).continuation}` : url);
    if (url.includes("/youtubei/v1/next")) {
      return { ok: true, status: 200, text: async () => JSON.stringify(authorPayload(`${FILL} kettle`)) };
    }
    const id = decodeURIComponent(/watch\?v=([^&]+)/.exec(url)?.[1] ?? "");
    return { ok: true, status: 200, text: async () => watch(id) };
  };
  const read = await readMeasuredComments(snapshot, fetcher, ids, { cache: false, now: NOW });
  assert.deepEqual(
    calls.filter((call) => call.includes("watch?v=")).map((call) => decodeURIComponent(/v=([^&]+)/.exec(call)?.[1] ?? "")),
    ids,
  );
  assert.equal(calls.filter((call) => call.startsWith("next ")).length, ids.length);
  assert.equal(read.videos.find((video) => video.id === "fict0000014")!.comments?.[0], `${FILL} kettle`);
  assert.equal(read.videos.find((video) => video.id === "fict0000014")!.comments?.[0]?.includes("Fictional Author"), false);
  assert.equal(read.videos.find((video) => video.id === "fict0000000")!.views, snapshot.videos[0]!.views);

  let watches = 0;
  const refusedCalls: string[] = [];
  const refusing = async (url: string) => {
    refusedCalls.push(url);
    if (url.includes("watch?v=")) {
      watches += 1;
      if (watches === 3) return { ok: false, status: 429, text: async () => "" };
      const id = decodeURIComponent(/v=([^&]+)/.exec(url)?.[1] ?? "");
      return { ok: true, status: 200, text: async () => watch(id) };
    }
    return { ok: true, status: 200, text: async () => JSON.stringify(authorPayload(`${FILL} kettle`)) };
  };
  const stopped = await readMeasuredComments(snapshot, refusing, ids.slice(0, 4), { cache: false, now: NOW });
  assert.equal(refusedCalls.filter((url) => url.includes("watch?v=")).length, 3);
  assert.equal(stopped.videos.find((video) => video.id === "fict0000005")!.comments?.[0], `${FILL} kettle`);
  assert.equal(stopped.videos.find((video) => video.id === "fict0000007")!.comments, undefined);
  assert.match(stopped.notes!.join(" "), /YouTube stopped answering after 2 of 4 measured videos \(YouTube answered HTTP 429\.\) Nothing was retried/);

  const off = await readMeasuredComments(snapshot, async (url) => {
    calls.push(`off ${url}`);
    const id = decodeURIComponent(/v=([^&]+)/.exec(url)?.[1] ?? "fict0000005");
    return { ok: true, status: 200, text: async () => watch(id, true) };
  }, ["fict0000005"], { cache: false, now: NOW });
  assert.equal(off.videos.find((video) => video.id === "fict0000005")!.commentsOff, true);
  assert.equal(off.videos.find((video) => video.id === "fict0000005")!.comments, undefined);
});

test("a cached comment list skips the comment request and the watch page is still read", async () => {
  const previous = process.env.UNBOX_CACHE_DIR;
  process.env.UNBOX_CACHE_DIR = cacheDir;
  try {
    const snapshot = channel(20, [5, 6, 7], "UCfictionalCacheComments01");
    const ids = ["fict0000005", "fict0000006"];
    const watch = (id: string) => {
      const data = { contents: [{ itemSectionRenderer: { sectionIdentifier: "comment-item-section", contents: [{ continuationItemRenderer: { continuationEndpoint: { continuationCommand: { token: `c-${id}` } } } }] } }] };
      const player = { videoDetails: { videoId: id, title: id, lengthSeconds: "600", viewCount: "10000" } };
      return `<html><script>ytcfg.set({"INNERTUBE_API_KEY":"key-123","INNERTUBE_CLIENT_VERSION":"2.20261201.00.00"});</script><script>var ytInitialPlayerResponse = ${JSON.stringify(player)};</script><script>var ytInitialData = ${JSON.stringify(data)};</script></html>`;
    };
    const counting = () => {
      const calls: string[] = [];
      const fetcher = async (url: string, init?: { body?: string }) => {
        calls.push(init?.body ? "next" : "watch");
        if (url.includes("/youtubei/v1/next")) return { ok: true, status: 200, text: async () => JSON.stringify(authorPayload(`${FILL} kettle`)) };
        const id = decodeURIComponent(/v=([^&]+)/.exec(url)?.[1] ?? "");
        return { ok: true, status: 200, text: async () => watch(id) };
      };
      return { calls, fetcher };
    };
    const first = counting();
    await readMeasuredComments(snapshot, first.fetcher, ids, { cache: true, now: NOW });
    assert.equal(first.calls.filter((call) => call === "next").length, 2);
    const second = counting();
    const again = await readMeasuredComments(snapshot, second.fetcher, ids, { cache: true, now: NOW });
    assert.equal(second.calls.filter((call) => call === "watch").length, 2);
    assert.equal(second.calls.filter((call) => call === "next").length, 0);
    assert.equal(again.videos.find((video) => video.id === "fict0000005")!.comments?.[0], `${FILL} kettle`);
    const note = again.notes!.join(" ");
    assert.match(note, /Comments of 2 videos came from this machine's cache \(read within the last 3 days\)\./);
    assert.doesNotMatch(note, /--no-cache/);
  } finally {
    if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
    else process.env.UNBOX_CACHE_DIR = previous;
  }
});

test("--from does not fetch, and the command does not invent a name", async () => {
  const example = join(root, "examples", "channels", "outliers-channel.json");
  let calls = 0;
  const fromFile = await runChannelCommand({
    files: [example],
    refs: [],
    top: undefined,
    lang: undefined,
    thumbnailLabelsPath: undefined,
    commentThemeNamesPath: undefined,
    json: false,
    fetcher: async () => {
      calls += 1;
      return { ok: false, status: 500, text: async () => "" };
    },
  });
  assert.equal(calls, 0);
  assert.equal(fromFile.status, 0);
  if (fromFile.status !== 0) return;
  assert.match(fromFile.stdout, /## Viewer insights/);
  assert.match(fromFile.stdout, /Not measured: no comments were read\./);
  assert.doesNotMatch(fromFile.stdout, /"comments":/);

  const names = join(cacheDir, "names.json");
  writeFileSync(names, JSON.stringify({ kettle: "shares a fault" }));
  const env = { ...process.env, UNBOX_CACHE_DIR: cacheDir };
  const good = spawnSync(process.execPath, ["src/cli.ts", "channel", "--from", example, "--comment-theme-names", names, "--json"], { encoding: "utf8", cwd: root, env });
  assert.equal(good.status, 0, good.stderr);
  assert.equal(JSON.parse(good.stdout).commentThemes.measured, false);
  assert.doesNotMatch(good.stdout, /judgment/);

  writeFileSync(names, "{");
  const bad = spawnSync(process.execPath, ["src/cli.ts", "channel", "--from", example, "--comment-theme-names", names], { encoding: "utf8", cwd: root, env });
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /comment theme names/);

  const flagged = spawnSync(process.execPath, ["src/cli.ts", "breakdown", "--from", example, "--comment-theme-names", names], { encoding: "utf8", cwd: root, env });
  assert.equal(flagged.status, 2);
  assert.match(flagged.stderr, /belongs to the channel command/);
});

test("breakdown does not gain the heading, and a run with no command prints help and exits 2", async () => {
  let fetched = 0;
  const run = await runBreakdownCommand({
    files: [],
    refs: [],
    drop: [],
    add: [],
    confirm: true,
    snapshot: channel(20, [5, 6, 7]),
    now: NOW,
    fetcher: async () => {
      fetched += 1;
      return { ok: false, status: 500, text: async () => "" };
    },
  });
  assert.equal(fetched, 0);
  assert.equal(run.status, 0);
  assert.match(run.stdout, /# Channel teardown:/);
  assert.match(run.stdout, /## Viewer insights/);
  assert.doesNotMatch(run.stdout, /## What drives views/);

  const env = { ...process.env, UNBOX_CACHE_DIR: cacheDir };
  const help = spawnSync(process.execPath, ["src/cli.ts"], { encoding: "utf8", cwd: root, env });
  assert.equal(help.status, 2);
  assert.match(help.stdout, /Usage:/);
  assert.match(help.stdout, /The default command is the breakdown/);
  assert.doesNotMatch(help.stdout, /## Viewer insights/);
});

const belowMinimum = (): ChannelSnapshot => {
  const base = channel(20, [5, 6, 7]);
  return {
    ...base,
    videos: base.videos.map((video) => {
      if (video.id === "fict0000005" || video.id === "fict0000006") return { ...video, comments: rows(20) };
      if (video.id === "fict0000007") return { ...video, comments: rows(19, "kettle") };
      if (["fict0000008", "fict0000009", "fict0000010", "fict0000011", "fict0000012"].includes(video.id)) return { ...video, comments: rows(20) };
      return video;
    }),
  };
};

const reportedKettle = (): ChannelSnapshot => {
  const parsed = parseComments(authorPayload(LONG), 20);
  const base = channel(30, [10, 11, 12]);
  const kettleHits: Record<string, number> = { fict0000010: 5, fict0000011: 4, fict0000012: 3, fict0000005: 2 };
  return {
    ...base,
    videos: base.videos.map((video) => {
      const measured = usualLevel(base, NOW).videos.some((line) => line.id === video.id);
      if (!measured) return video;
      const hits = kettleHits[video.id] ?? 0;
      const comments = rows(20, hits > 0 ? "kettle" : undefined, hits);
      if (video.id === "fict0000010") comments[0] = parsed[0]!;
      return { ...video, comments };
    }),
  };
};

test("the excerpt is the sentence that carries the theme, and an identifier inside it is shown as @…", () => {
  const second = "kettle alpha bravo charlie delta echo foxtrot golf hotel india juliet kilo lima mike november";
  assert.equal(words(second).length, 15);
  const themeSentence = `${second}.`;
  const marked = "The opening stays unread. Ask @someone at https://www.youtube.com/@someone about the kettle later today please.";
  const watch = "The opening stays unread. The kettle is at https://www.youtube.com/watch?v=abcdefghijk today.";
  const channelUrl = "The opening stays unread. The kettle page is https://youtube.com/channel/UCfictional0000000000000 and http://www.youtube.com/user/someone today.";
  const planted = "Fictional Author";
  const snapshot = reportedKettle();
  const videos = snapshot.videos.map((video) => {
    const comments = video.comments ? [...video.comments] : undefined;
    if (!comments) return video;
    if (video.id === "fict0000010") {
      comments[0] = `The opening stays unread. ${themeSentence}`;
      comments[1] = marked;
    } else if (video.id === "fict0000011") {
      comments[0] = "Another opening stays unread. The kettle waits on the shelf.";
      comments[1] = watch;
    } else if (video.id === "fict0000012") {
      comments[0] = "A third opening stays unread. A kettle sits by the door.";
      comments[1] = channelUrl;
    }
    return { ...video, comments };
  });
  const teardown = teardownChannel({ ...snapshot, videos }, { now: NOW });
  const kettle = teardown.commentThemes.themes.find((theme) => theme.keyword === "kettle");
  assert.ok(kettle);
  const texts = kettle.excerpts.map((excerpt) => excerpt.text);
  assert.equal(texts.includes(themeSentence), true);
  assert.equal(texts.includes("The kettle waits on the shelf."), true);
  assert.equal(texts.includes("A kettle sits by the door."), true);
  assert.equal(texts.includes("Ask @\u2026 at @\u2026 about the kettle later today please."), true);
  assert.equal(texts.includes("The kettle is at https://www.youtube.com/watch?v=abcdefghijk today."), true);
  assert.equal(texts.includes("The kettle page is @\u2026 and @\u2026 today."), true);
  assert.equal(texts.some((text) => text.includes("@someone")), false);
  assert.equal(texts.some((text) => text.includes("youtube.com/@")), false);
  assert.equal(texts.some((text) => text.includes("/channel/")), false);
  assert.equal(texts.some((text) => text.includes("/user/")), false);
  assert.equal(texts.some((text) => text.startsWith("The opening")), false);
  const dumped = `${renderMarkdown(teardown)}\n${JSON.stringify(teardown)}`;
  assert.equal(dumped.includes(planted), false);
  assert.equal(dumped.includes("@someone"), false);
});

test("done-when: 2 top videos and 5 others with 20 comments stay Not measured", () => {
  const snapshot = belowMinimum();
  const part = commentThemes(snapshot, usualLevel(snapshot, NOW));
  assert.equal(part.measured, false);
  assert.equal(part.topWithComments, 2);
  assert.equal(part.restWithComments, 5);
  assert.equal(part.notMeasured, "Not measured: 2 top videos and 5 others have 20 comments, 3 and 5 needed.");
  assert.deepEqual(part.themes, []);
  const md = section(renderMarkdown(teardownChannel(snapshot, { now: NOW })));
  assert.match(md, /## Viewer insights/);
  assert.equal(part.notMeasured, "Not measured: 2 top videos and 5 others have 20 comments, 3 and 5 needed.");
  assert.doesNotMatch(commentThemeLines(part).join("\n"), /Excerpt:/);
});

test("done-when: a theme that meets section 7 prints the tried count, and a quiet channel still prints it", () => {
  const snapshot = reportedKettle();
  const teardown = teardownChannel(snapshot, { now: NOW });
  const kettle = teardown.commentThemes.themes.find((theme) => theme.keyword === "kettle");
  assert.ok(kettle);
  assert.equal(kettle.reported, true);
  assert.deepEqual(kettle.top, [3, 3]);
  assert.equal(kettle.rest[0], 1);
  assert.ok(kettle.rest[1] >= 5);
  const lines = commentThemeLines(teardown.commentThemes).join("\n");
  assert.match(lines, /3 of 3 top videos vs 1 of \d+ others · more common among top videos \(provisional\)\./);
  assert.match(lines, new RegExp(`${teardown.commentThemes.tried} themes tried`));
  assert.ok(teardown.commentThemes.tried >= 1);

  const base = channel(20, [5, 6, 7]);
  const withValve = new Set(["fict0000005", "fict0000008", "fict0000009"]);
  const quiet: ChannelSnapshot = {
    ...base,
    videos: base.videos.map((video) => {
      const usual = usualLevel(base, NOW).videos.some((line) => line.id === video.id);
      if (!usual) return video;
      const hits = video.id === "fict0000005" ? 2 : 1;
      return { ...video, comments: withValve.has(video.id) ? rows(20, "valve", hits) : rows(20) };
    }),
  };
  const quietTear = teardownChannel(quiet, { now: NOW });
  assert.equal(quietTear.commentThemes.measured, true);
  assert.equal(quietTear.commentThemes.themes.some((theme) => theme.reported), false);
  assert.match(commentThemeLines(quietTear.commentThemes).join("\n"), /No theme is clearly more common among top videos \(\d+ tried\)\./);
  assert.match(commentThemeLines(quietTear.commentThemes).join("\n"), new RegExp(`${quietTear.commentThemes.tried} tried`));
  assert.match(section(renderMarkdown(quietTear)), /## Viewer insights/);
});

test("done-when: Markdown and JSON hold the theme sentence, every kept comment, and no author name", () => {
  const parsed = parseComments(authorPayload(LONG), 20);
  assert.equal(words(LONG).length, 15);
  assert.equal(parsed.some((comment) => comment.includes("Fictional Author")), false);
  const teardown = teardownChannel(reportedKettle(), { now: NOW });
  const kettle = teardown.commentThemes.themes.find((theme) => theme.keyword === "kettle");
  assert.ok(kettle);
  assert.ok(kettle.excerpts.length > 2);
  assert.equal(kettle.excerpts.some((excerpt) => excerpt.text === LONG), true);
  const md = renderMarkdown(teardown);
  const json = JSON.stringify(teardown);
  assert.equal(md.includes("Fictional Author"), false);
  assert.equal(json.includes("Fictional Author"), false);
  assert.equal(json.includes('"comments":['), false);
  assert.equal(json.includes(LONG), true);
  assert.match(md, /## Viewer insights/);
});

test("a large fictional channel finishes the comment-theme comparison quickly", () => {
  const run = spawnSync(process.execPath, ["--experimental-strip-types", join(root, "test/comment-themes-large-fixture.ts")], {
    encoding: "utf8",
    timeout: 20_000,
  });
  assert.equal(run.error, undefined, run.error?.message);
  assert.equal(run.status, 0, run.stderr || run.stdout);
  const summary = JSON.parse(run.stdout.trim()) as { ms: number; tried: number; shuffles: number };
  assert.ok(summary.tried >= 7_000);
  assert.equal(summary.shuffles, Math.max(TOP_VS_REST.minShuffles, TOP_VS_REST.shufflesPerTrait * summary.tried));
  assert.ok(summary.ms < 15_000, `comment themes took ${summary.ms}ms`);
});

test("done-when: the channel Markdown has the heading and the teardown JSON has commentThemes", () => {
  const teardown = teardownChannel(reportedKettle(), { now: NOW });
  const md = renderMarkdown(teardown);
  const topAt = md.indexOf("## Top videos vs the rest");
  const themeAt = md.indexOf("## Viewer insights");
  const limitsAt = md.indexOf("## Limits");
  assert.ok(topAt >= 0 && themeAt > topAt && limitsAt > themeAt);
  assert.equal(typeof teardown.commentThemes.measured, "boolean");
  assert.equal(typeof teardown.commentThemes.tried, "number");
  assert.ok(Array.isArray(teardown.commentThemes.themes));
  const json = JSON.parse(JSON.stringify(teardown)) as { commentThemes: { tried: number; themes: unknown[] } };
  assert.equal(json.commentThemes.tried, teardown.commentThemes.tried);
  assert.equal(json.commentThemes.themes.length, teardown.commentThemes.themes.length);
});
