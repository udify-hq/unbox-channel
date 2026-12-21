// Channels, videos, comments and transcripts are invented. No test contacts YouTube.
// Fixes from the maintainer's review of a breakdown report before 0.6.1 (2026-12-21).
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildBreakdown } from "../src/signals/breakdown.ts";
import { selectBreakdown } from "../src/signals/breakdown-selection.ts";
import { buildChannelBlueprint } from "../src/signals/channel-blueprint.ts";
import { channelDnaLines } from "../src/signals/channel-dna.ts";
import { buildNextVideoIdeas } from "../src/signals/next-video-ideas.ts";
import { buildNextVideoBlueprint } from "../src/signals/next-video-blueprint.ts";
import { viewerInsights } from "../src/signals/viewer-insights.ts";
import { teardownChannel } from "../src/teardown.ts";
import type { BreakdownLine } from "../src/signals/breakdown.ts";
import type { ChannelSnapshot, TranscriptSegment, Video } from "../src/types.ts";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-01T00:00:00Z");
const FRAME = "why you'd never want to meet a […]";

const OUTRO =
  "If you enjoyed watching this one if there's another animal you'd like us to cover let us know in the comments and if you want to see another video like this one check it out on screen now.";

function talk(i: number, length: number): TranscriptSegment[] {
  return [
    { startSeconds: 0, text: `Picture this. You are drifting above trench number ${i} in total darkness.` },
    { startSeconds: 40, text: `The pressure at station ${i} would fold a submarine like paper.` },
    { startSeconds: length - 20, text: OUTRO },
  ];
}

/**
 * A fictional deep-sea channel. "Mist whale" is a two-word creature named in two titles, and "deeper" only ever
 * appears inside the repeated phrase "the deeper you".
 */
function trench(): ChannelSnapshot {
  const titles = [
    "Why You'd Never Want To Meet A Mist Whale",
    "Why Mist Whales Get Deadlier The Deeper You Dive",
    "Why Ember Squids Get Deadlier The Deeper You Go",
    "Why You'd Never Want To Meet A Glass Ray",
    "Why You'd Never Want To Meet An Ember Squid",
    "Why You'd Never Want To Meet A Velvet Seal",
    "Why You'd Never Want To Meet A Hollow Shark",
    "Why You'd Never Want To Meet A Pale Turtle",
    "The Velvet Seal You Knew Is Already Gone",
    "Ten Ocean Floors Nobody Has Mapped",
    "The Ocean Trench That Swallows Light",
    "Ember Squid Swarm Under The Ice",
  ];
  const videos: Video[] = titles.map((title, i) => {
    const length = 1000 + i * 30;
    const segments = talk(i, length);
    return {
      id: `trench${String(i).padStart(5, "0")}`,
      title,
      durationSeconds: length,
      views: i === 0 ? 2_000_000 : 50_000 + i * 2_000,
      publishedAt: new Date(NOW - (8 + 4 * i) * DAY).toISOString(),
      transcriptSegments: segments,
      transcript: segments.map((segment) => segment.text).join(" "),
      transcriptSource: "file",
      thumbnail: { hash: "0".repeat(16), brightness: 0.2, contrast: 0.5, hues: [{ name: "dark", share: 0.7 }], textShare: 0.1, largestShare: 0.2 },
      comments: [
        "How do mist whales hold their breath that long?",
        "Do mist whales ever dive deeper than the ember squid?",
        "Could a fish go deeper than this?",
        "Love the narration",
      ],
    };
  });
  return {
    channel: { id: "UCfictionalTrench00000001", title: "Trench Notes (fictional)", handle: "fictional-trench" },
    source: "file",
    fetchedAt: new Date(NOW).toISOString(),
    videos,
  };
}

function built(snapshot: ChannelSnapshot, extra: BreakdownLine[] = []) {
  const teardown = teardownChannel(snapshot, { now: NOW });
  const breakdown = buildBreakdown(snapshot, selectBreakdown(snapshot), {
    videos: snapshot.videos.map((video) => ({ videoId: video.id, segments: video.transcriptSegments ?? [] })),
  });
  breakdown.change = [...(breakdown.change ?? []), ...extra];
  const ideas = buildNextVideoIdeas(teardown, breakdown, {});
  const nextVideo = buildNextVideoBlueprint({ teardown, ideas, breakdown, snapshot });
  const blueprint = buildChannelBlueprint({ teardown, ideas, breakdown, snapshot });
  return { teardown, breakdown, ideas, nextVideo, blueprint };
}

test("a channel's outro, cut into windows, is not a catchphrase", () => {
  const { breakdown } = built(trench());
  const texts = breakdown.notToCopy.map((line) => line.text).join("\n");
  for (const piece of ["check it", "another video", "watching this one", "comments and", "you'd like us", "let us know"]) {
    assert.doesNotMatch(texts, new RegExp(piece, "i"), texts);
  }
});

test("a viewer question theme keeps a two-word creature whole, and a word from a repeated title phrase is not a theme", () => {
  const part = viewerInsights(trench(), [FRAME]);
  const labels = part.questions.map((item) => item.label);
  assert.ok(labels.includes("mist whale"), labels.join(", "));
  assert.equal(labels.includes("mist"), false, labels.join(", "));
  assert.equal(labels.includes("deeper"), false, labels.join(", "));
});

test("draft titles never put a loose word or a plural in the frame, and a launch slot names a pillar only when it is one", () => {
  const { nextVideo, blueprint } = built(trench());
  const titles = [...nextVideo.ideas.flatMap((idea) => idea.titles), ...blueprint.roadmap.map((slot) => slot.workingTitle)];
  assert.ok(titles.length > 0);
  for (const title of titles) {
    assert.doesNotMatch(title, /\bMeet An? (?:Deeper|Mist|Whales|Squids)\b/, title);
  }
  const pillars = blueprint.system.find((part) => part.id === "topics")?.text.en ?? "";
  for (const slot of blueprint.roadmap) {
    const named = /Fits the measured pillar ([^,.]+)/.exec(slot.why.en)?.[1];
    if (named) assert.ok(pillars.includes(named), `${named} is not a pillar: ${pillars}`);
    assert.notEqual(slot.topic, "deeper");
  }
});

test("the Vietnamese blueprint words a measured visual line in Vietnamese", () => {
  const hue: BreakdownLine = {
    id: "visual-change-hue-dark",
    part: "change",
    text: "Most frames look dark, seen in 6 of 10 videos.",
    seen: 6,
    of: 10,
    ofWhat: "videos",
    kind: "measured",
    evidence: [],
  } as BreakdownLine;
  const { nextVideo, blueprint } = built(trench(), [hue]);
  const visual = blueprint.system.find((part) => part.id === "visual");
  assert.ok(visual, "visual style line");
  assert.doesNotMatch(visual.text.vi, /Most frames|seen in/);
  assert.match(visual.text.vi, /thấy ở 6 trên 10 video/);
  const prompts = nextVideo.ideas.flatMap((idea) => idea.prompts.map((prompt) => prompt.text.vi)).join("\n");
  assert.doesNotMatch(prompts, /Most frames|seen in/);
});

test("the thumbnail line leaves out a most common colour that only repeats the brightness", () => {
  const { nextVideo, blueprint } = built(trench());
  const thumb = blueprint.system.find((part) => part.id === "thumbnail");
  assert.ok(thumb, "thumbnail line");
  assert.doesNotMatch(thumb.text.en, /most common colou?r/);
  assert.doesNotMatch(thumb.text.vi, /màu hay gặp nhất/);
  const prompts = nextVideo.ideas.flatMap((idea) => idea.prompts.map((prompt) => `${prompt.text.en}\n${prompt.text.vi}`)).join("\n");
  assert.doesNotMatch(prompts, /most common colou?r|màu hay gặp nhất/);
});

test("Channel DNA describes the usual length and the highest video without judging them", () => {
  const dna = {
    length: { q25: 970, q75: 1173 },
    breakout: { title: "Why You'd Never Want To Meet A Mist Whale", ratio: 29.6 },
  };
  const en = channelDnaLines(dna as Parameters<typeof channelDnaLines>[0], "en").join("\n");
  const vi = channelDnaLines(dna as Parameters<typeof channelDnaLines>[0], "vi").join("\n");
  assert.doesNotMatch(en, /Sweet-spot|Breakout/);
  assert.doesNotMatch(vi, /Độ dài vàng|nổi bật/);
  assert.match(en, /Usual video length: most are between 16:10 and 19:33/);
  assert.match(vi, /Độ dài thường gặp: phần lớn nằm giữa 16:10 và 19:33/);
  assert.match(en, /Highest views against the usual level: Why You'd Never Want To Meet A Mist Whale, 29\.6×/);
  assert.match(vi, /Video có lượt xem cao nhất so với mức thường ngày: Why You'd Never Want To Meet A Mist Whale, 29\.6×/);
});
