// Channels and videos are invented. No real channel, video, title or transcript is used.
// Issue #206. Spec: design/specs/2026-12-19-small-channel-thresholds.md
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildBreakdown } from "../src/signals/breakdown.ts";
import { channelTier, confidenceBadge } from "../src/signals/channel-tier.ts";
import { buildNextVideoIdeas } from "../src/signals/next-video-ideas.ts";
import { usualLevel } from "../src/signals/usual-level.ts";
import { buildVisualLines } from "../src/signals/visual-style.ts";
import { buildReport } from "../src/report/build.ts";
import { renderChatSummary } from "../src/report/chat.ts";
import { renderHtml } from "../src/report/html.ts";
import { renderMarkdown, teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const NOW = Date.parse("2026-12-01T00:00:00Z");
const DAY = 86_400_000;
const ago = (days: number) => new Date(NOW - days * DAY).toISOString();

function channel(n: number, views: (i: number) => number, over: (i: number) => Partial<Video> = () => ({})): ChannelSnapshot {
  return {
    channel: { id: "UCfictionalTier000000001", title: "Fictional Tier Bench", handle: "fictionaltier" },
    source: "file",
    fetchedAt: new Date(NOW).toISOString(),
    videos: Array.from({ length: n }, (_, i): Video => ({
      id: `tier${String(i).padStart(7, "0")}`,
      title: `Fictional kettle repair ${i}`,
      durationSeconds: 600,
      views: views(i),
      publishedAt: ago(40 + 7 * i),
      ...over(i),
    })),
  };
}

const emptyBreakdown = {
  channelId: "UCfictionalTier000000001",
  order: [] as string[],
  selected: 0,
  readable: 0,
  videos: [],
  patternsTried: 0,
  patternsShown: 0,
  keep: [],
  change: [],
  notToCopy: [],
  notMeasured: [],
  longFormTitles: [],
};

test("tiers follow the long-form count, and established needs 20 eligible videos", () => {
  assert.equal(channelTier(channel(1, () => 1_000), NOW), "ultra");
  assert.equal(channelTier(channel(2, () => 1_000), NOW), "ultra");
  assert.equal(channelTier(channel(5, () => 1_000), NOW), "early");
  assert.equal(channelTier(channel(9, () => 1_000), NOW), "early");
  assert.equal(channelTier(channel(12, () => 1_000), NOW), "small");
  assert.equal(channelTier(channel(24, () => 1_000), NOW), "established");
  const young = channel(24, () => 1_000, (i) => (i < 6 ? { publishedAt: ago(3) } : {}));
  assert.equal(channelTier(young, NOW), "small");
});

test("badges name the tier in English and Vietnamese", () => {
  assert.deepEqual(confidenceBadge("ultra", 1), { en: "Early signal (1 video)", vi: "Tín hiệu sớm (1 video)" });
  assert.deepEqual(confidenceBadge("early", 5), { en: "Early signal (5 videos)", vi: "Tín hiệu sớm (5 video)" });
  assert.deepEqual(confidenceBadge("small", 12), { en: "Small sample (12 videos)", vi: "Mẫu nhỏ (12 video)" });
  assert.equal(confidenceBadge("established", 24), undefined);
});

test("an ultra-new channel skips comparison and lists each video", () => {
  const snap = channel(2, (i) => (i === 0 ? 4_000 : 1_000), (i) => (i === 0
    ? { transcriptSegments: [{ startSeconds: 1, text: "Today the kettle stays quiet." }], transcript: "Today the kettle stays quiet." }
    : {}));
  const teardown = teardownChannel(snap, { now: NOW });
  assert.equal(teardown.usualLevel.measured, false);
  assert.equal(teardown.topVsRest.measured, false);
  assert.equal(teardown.topics.measured, false);
  const markdown = renderMarkdown(teardown);
  assert.match(markdown, /Early signal \(2 videos\)/);
  assert.match(markdown, /Fictional kettle repair 0/);
  assert.match(markdown, /4 words/);
  assert.match(markdown, /first 30 seconds/);
  assert.match(markdown, /Not measured: no transcript for the first 30 seconds/);
  assert.equal(markdown.includes("usual level"), false);

  const ideas = buildNextVideoIdeas(teardown, { ...emptyBreakdown, channelId: snap.channel.id }, {});
  assert.equal(ideas.ideas.length, 3);
  const kept = buildNextVideoIdeas(teardown, { ...emptyBreakdown, channelId: snap.channel.id, order: ["tier0000001"] }, {});
  assert.equal(kept.ideas[0]?.evidence.some((item) => item.videoId === "tier0000000"), false);
  assert.equal(kept.ideas[0]?.evidence.some((item) => item.videoId === "tier0000001"), true);

  const report = buildReport(teardown);
  const html = renderHtml(report, { markdown });
  assert.match(html, /Early signal \(2 videos\)/);
  const vi = renderHtml(report, { lang: "vi", markdown });
  assert.match(vi, /Tín hiệu sớm \(2 video\)/);
  const extension = renderHtml(report, { markdown, surface: "extension" });
  assert.match(extension, /Early signal \(2 videos\)/);

  const chat = renderChatSummary({
    report,
    breakdown: emptyBreakdown,
    ideas: { ideas: [] },
    reportPath: "/tmp/unbox-fictional/report.html",
    cardPath: "/tmp/unbox-fictional/report-card.png",
  });
  assert.match(chat, /Early signal \(2 videos\)/);
});

test("one video uses the singular badge and does not invent a median", () => {
  const teardown = teardownChannel(channel(1, () => 2_100), { now: NOW });
  const markdown = renderMarkdown(teardown);
  assert.match(markdown, /Early signal \(1 video\)/);
  assert.equal(markdown.includes("median views"), false);
  assert.equal(usualLevel(channel(1, () => 2_100), NOW).measured, false);
});

test("an early channel keeps a young video, tags early views, and compares with the channel median", () => {
  const snap = channel(5, (i) => (i === 0 ? 9_000 : 1_000), (i) => (i === 0 ? { publishedAt: ago(3) } : {}));
  const level = usualLevel(snap, NOW);
  assert.equal(level.measured, true);
  const young = level.videos.find((row) => row.id === "tier0000000");
  assert.ok(young);
  assert.equal(young.earlyViews, true);
  assert.equal(young.usualLevel, 1_000);
  assert.equal(young.ratio, 9);

  const teardown = teardownChannel(snap, { now: NOW });
  const markdown = renderMarkdown(teardown);
  assert.match(markdown, /Early signal \(5 videos\)/);
  assert.match(markdown, /early views/);
  const html = renderHtml(buildReport(teardown), { markdown });
  assert.match(html, /Early signal \(5 videos\)/);
  assert.match(renderHtml(buildReport(teardown), { lang: "vi", markdown }), /Tín hiệu sớm \(5 video\)/);
  assert.match(renderHtml(buildReport(teardown), { lang: "vi", markdown }), /view sớm/);
});

test("an early channel measures a playbook from 3 readable videos, and stays quiet at 2", () => {
  const snap = channel(5, () => 1_000);
  const selection = {
    order: snap.videos.map((v) => v.id),
    mostViewed: snap.videos.map((v) => ({ videoId: v.id, title: v.title })),
    newest: [],
    longForm: 5,
    dated: 5,
    leftOut: { shorts: 0, unknownLength: 0 },
  };
  const spoken = "The kettle switch is loose and the repair takes a short afternoon with a spare part from the kitchen drawer.";
  const readable = (n: number) => ({
    videos: snap.videos.slice(0, n).map((v) => ({ videoId: v.id, text: spoken, segments: [{ startSeconds: 0, text: spoken }] })),
  });
  const three = buildBreakdown(snap, selection, readable(3));
  assert.equal(three.transcriptsNotMeasured, undefined);
  const two = buildBreakdown(snap, selection, readable(2));
  assert.match(two.transcriptsNotMeasured ?? "", /3 needed/);

  const style = { measured: true, sections: [], footage: [], framing: [], textRole: [], footageLabels: [], framingLabels: [], textRoleLabels: [], numbers: {}, notMeasured: [] };
  const lines = (n: number) => buildVisualLines({
    videos: snap.videos.map((v, i) => ({ videoId: v.id, title: v.title, ...(i < n ? { style } : {}) })),
    minMeasured: 3,
  });
  assert.equal(lines(3).notMeasured.some((sentence) => sentence.includes("needed")), false);
  assert.match(lines(2).notMeasured[0] ?? "", /3 needed/);
});

test("a small channel shows the small-sample badge and compares top videos with the rest", () => {
  const snap = channel(12, (i) => (i < 2 ? 9_000 : 1_000));
  const teardown = teardownChannel(snap, { now: NOW });
  assert.equal(teardown.usualLevel.measured, true);
  assert.equal(teardown.topics.measured, true);
  assert.equal(teardown.length.notMeasured, undefined);
  const markdown = renderMarkdown(teardown);
  assert.match(markdown, /Small sample \(12 videos\)/);
  assert.equal(markdown.includes("Early signal"), false);
  const report = buildReport(teardown);
  assert.match(renderHtml(report, { markdown }), /Small sample \(12 videos\)/);
  assert.match(renderHtml(report, { lang: "vi", markdown }), /Mẫu nhỏ \(12 video\)/);
  assert.equal(teardown.topVsRest.measured, true);
});

test("an established channel keeps the strict usual level and prints no confidence badge", () => {
  const snap = channel(24, (i) => (i === 0 ? 50 : 10_000), (i) => (i === 0 ? { publishedAt: ago(3) } : {}));
  assert.equal(channelTier(snap, NOW), "established");
  const level = usualLevel(snap, NOW);
  assert.equal(level.measured, true);
  assert.equal(level.excluded.tooRecentOrAgeUnknown, 1);
  assert.ok(!level.videos.some((row) => row.id === "tier0000000"));
  const markdown = renderMarkdown(teardownChannel(snap, { now: NOW }));
  assert.equal(markdown.includes("Early signal"), false);
  assert.equal(markdown.includes("Small sample"), false);
  assert.equal(markdown.includes("early views"), false);
});
