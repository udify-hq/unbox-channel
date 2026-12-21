// Channels and videos are invented. No real channel, video, title or transcript is used.
// Issue #203. Duplicate lists, contraction topics, grouped preview notes, and plain report wording.
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { runBreakdownCommand } from "../src/breakdown-run.ts";
import { buildReport } from "../src/report/build.ts";
import { renderHtml } from "../src/report/html.ts";
import { buildBreakdown, renderBreakdownParts } from "../src/signals/breakdown.ts";
import { selectBreakdown } from "../src/signals/breakdown-selection.ts";
import { topicGroups } from "../src/signals/topics.ts";
import { buildVisualLines } from "../src/signals/visual-style.ts";
import { renderMarkdown, teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const NOW = Date.parse("2026-06-01T00:00:00.000Z");
const JARGON = /Source: public-pages|Source: file|does not take --mine|No signature labels were supplied|Visual style does not label them|needs an agent to label them|thumbnail traits sent to the top-vs-rest comparison|Patterns tried:|Transcript sources, in this order/;

const video = (id: string, title: string, publishedAt: string, views: number): Video => ({
  id,
  title,
  durationSeconds: 600,
  views,
  publishedAt,
});

/** Newest five and most-viewed five do not overlap, and every video is inside the 12-month window. */
function matchingChannel(source = "file"): ChannelSnapshot {
  const rows: Array<[string, string, string, number]> = [
    ["fict2030001", "Fictional newest one", "2026-05-20T00:00:00.000Z", 1_000],
    ["fict2030002", "Fictional newest two", "2026-05-10T00:00:00.000Z", 1_100],
    ["fict2030003", "Fictional newest three", "2026-05-01T00:00:00.000Z", 1_200],
    ["fict2030004", "Fictional newest four", "2026-04-20T00:00:00.000Z", 1_300],
    ["fict2030005", "Fictional newest five", "2026-04-10T00:00:00.000Z", 1_400],
    ["fict2030006", "Fictional middle tape", "2026-03-01T00:00:00.000Z", 5_000],
    ["fict2030007", "Fictional top one", "2026-02-01T00:00:00.000Z", 90_000],
    ["fict2030008", "Fictional top two", "2026-01-15T00:00:00.000Z", 80_000],
    ["fict2030009", "Fictional top three", "2026-01-01T00:00:00.000Z", 70_000],
    ["fict2030010", "Fictional top four", "2025-12-01T00:00:00.000Z", 60_000],
    ["fict2030011", "Fictional top five", "2025-11-01T00:00:00.000Z", 55_000],
    ["fict2030012", "Fictional quiet tape", "2025-10-01T00:00:00.000Z", 2_000],
  ];
  return {
    channel: { id: "UCfictionalNoise00000001", title: "Fictional Noise Bench" },
    source,
    fetchedAt: "2026-06-01T00:00:00.000Z",
    videos: rows.map(([id, title, publishedAt, views]) => video(id, title, publishedAt, views)),
  };
}

async function confirmRun(snapshot: ChannelSnapshot) {
  const dir = mkdtempSync(join(tmpdir(), "unbox-noise-"));
  const previous = process.env.UNBOX_CACHE_DIR;
  process.env.UNBOX_CACHE_DIR = dir;
  try {
    return await runBreakdownCommand({
      files: [],
      refs: [],
      drop: [],
      add: [],
      confirm: true,
      snapshot,
      now: NOW,
      fetcher: async () => {
        throw new Error("page");
      },
    });
  } finally {
    if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
    else process.env.UNBOX_CACHE_DIR = previous;
  }
}

test("a breakdown does not reprint the teardown video tables when the selection matches them", async () => {
  const snapshot = matchingChannel();
  const teardown = teardownChannel(snapshot, { now: NOW });
  const selected = selectBreakdown(snapshot, NOW);
  assert.deepEqual(
    selected.mostViewed.map((item) => item.videoId),
    teardown.mostViewed.map((item) => item.id),
  );
  assert.deepEqual(
    selected.newest.map((item) => item.videoId),
    teardown.newest.map((item) => item.id),
  );
  const run = await confirmRun(snapshot);
  assert.equal(run.status, 0, run.stderr);
  const selectedAt = run.stdout.indexOf("Selected for a breakdown");
  assert.ok(selectedAt > run.stdout.indexOf("## Newest"));
  const printed = run.stdout.slice(selectedAt);
  assert.doesNotMatch(printed, /## Most viewed in the last 12 months/);
  assert.doesNotMatch(printed, /## Newest\n/);
  assert.equal(printed.includes('"Fictional top one"'), false);
  assert.match(printed, /1\. fict2030007/);
  assert.match(printed, /The breakdown reads the videos already listed above/);
});

test("quiet: the selection list still prints when it differs from the teardown tables", async () => {
  const snapshot = matchingChannel();
  snapshot.videos.push(video("fict2030099", "Fictional older hit", "2024-01-01T00:00:00.000Z", 200_000));
  const teardown = teardownChannel(snapshot, { now: NOW });
  const selected = selectBreakdown(snapshot, NOW);
  assert.equal(teardown.mostViewed[0]?.id, "fict2030099");
  assert.equal(selected.mostViewed.some((item) => item.videoId === "fict2030099"), false);
  const run = await confirmRun(snapshot);
  assert.equal(run.status, 0, run.stderr);
  const printed = run.stdout.slice(run.stdout.indexOf("Selected for a breakdown"));
  assert.match(printed, /## Most viewed in the last 12 months/);
  assert.match(printed, /"Fictional top one"/);
});

test("contractions such as here's, that's and don't are not topic groups", () => {
  const titles = [
    "Here's a radio repair",
    "Here's a radio bench",
    "Here's a radio meter",
    "Here's a radio coil",
    "That's a kettle switch",
    "Don't open the kettle",
    "Painting a quiet wall",
    "Fixing a loose hinge",
    "Sorting a cable drawer",
    "Labelling a fuse box",
    "Winding a small coil",
    "Checking a door latch",
  ];
  const snapshot: ChannelSnapshot = {
    channel: { id: "UCfictionalTopicNoise0001", title: "Fictional Topic Bench" },
    source: "file",
    videos: titles.map((title, index) => video(`ficttop${String(index).padStart(4, "0")}`, title, "2026-04-01T00:00:00.000Z", 1_000 + index)),
  };
  const groups = topicGroups(snapshot, { ratios: new Map() });
  assert.equal(groups.measured, true);
  const keywords = groups.groups.flatMap((group) => group.keywords);
  assert.equal(keywords.includes("here's"), false);
  assert.equal(keywords.includes("that's"), false);
  assert.equal(keywords.includes("don't"), false);
  assert.equal(keywords.includes("here"), false);
  assert.ok(keywords.includes("radio"));
});

test("quiet: a channel with no contraction filler does not invent a topic", () => {
  const snapshot: ChannelSnapshot = {
    channel: { id: "UCfictionalTopicQuiet0001", title: "Fictional Quiet Bench" },
    source: "file",
    videos: [
      "Amber kettle",
      "Blue hinge",
      "Copper latch",
      "Drift meter",
      "Ember coil",
      "Flint drawer",
      "Grove bench",
      "Harbor fuse",
      "Ivory cable",
      "Jade switch",
      "Kelp radio",
      "Linen wall",
    ].map((title, index) => video(`fictqui${String(index).padStart(4, "0")}`, title, "2026-04-01T00:00:00.000Z", 1_000)),
  };
  const groups = topicGroups(snapshot, { ratios: new Map() });
  assert.equal(groups.groups.length, 0);
});

test("missing preview images are one plain sentence, with no bare video ids", () => {
  const lines = buildVisualLines({
    videos: Array.from({ length: 10 }, (_, index) => ({
      videoId: `fictvis${String(index).padStart(4, "0")}`,
      title: `Fictional look ${index + 1}`,
    })),
  });
  assert.equal(lines.notMeasured.some((sentence) => /^fictvis\d+:/.test(sentence)), false);
  assert.ok(lines.notMeasured.includes("Preview images were not available for 10 of 10 videos."));
});

test("the Vietnamese report names missing preview images in one plain sentence", () => {
  const lines = buildVisualLines({
    videos: Array.from({ length: 10 }, (_, index) => ({
      videoId: `fictvis${String(index).padStart(4, "0")}`,
      title: `Fictional look ${index + 1}`,
    })),
  });
  const snapshot = matchingChannel();
  const html = renderHtml(buildReport(teardownChannel(snapshot, { now: NOW })), {
    lang: "vi",
    markdown: lines.notMeasured.join("\n"),
  });
  assert.match(html, /Không có ảnh xem trước cho 10 trên 10 video\./);
  assert.equal(/fictvis\d+:/.test(html), false);
});

test("quiet: a measured visual style does not print the missing-preview sentence", () => {
  const lines = buildVisualLines({
    videos: Array.from({ length: 6 }, (_, index) => ({
      videoId: `fictok${String(index).padStart(5, "0")}`,
      title: `Fictional measured ${index + 1}`,
      style: {
        measured: true,
        videoId: `fictok${String(index).padStart(5, "0")}`,
        title: `Fictional measured ${index + 1}`,
        notMeasured: [],
        sections: [],
        footageLabels: [],
        framingLabels: [],
        textRoleLabels: [],
      },
    })),
  });
  assert.equal(lines.notMeasured.some((sentence) => sentence.startsWith("Preview images were not available")), false);
});

test("reader-facing report text uses plain language in English and Vietnamese", async () => {
  const snapshot = matchingChannel("public-pages");
  const teardown = teardownChannel(snapshot, { now: NOW });
  const markdown = renderMarkdown(teardown);
  assert.match(markdown, /Read from public YouTube pages\./);
  assert.doesNotMatch(markdown, /Source: public-pages/);
  assert.doesNotMatch(markdown, JARGON);

  const html = renderHtml(buildReport(teardown), { markdown });
  assert.match(html, /Read from public YouTube pages\./);
  assert.match(html, /Đọc từ trang YouTube công khai\./);
  assert.equal(html.includes("public-pages"), false);
  assert.match(html, /What drives views/);
  assert.match(html, /<details class="evidence-block">/);
  assert.doesNotMatch(html, /needs an agent to label them/);

  const selection = selectBreakdown(snapshot, NOW);
  const breakdown = buildBreakdown(snapshot, selection, {
    videos: snapshot.videos.slice(0, 10).map((item) => ({ videoId: item.id, text: "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty" })),
  });
  const parts = renderBreakdownParts(breakdown);
  assert.doesNotMatch(parts, JARGON);
  assert.match(parts, /Channel name and handle are not compared in this read\./);
  assert.match(parts, /Characters, mascots, art style, logo and palette were not labelled\./);
  assert.doesNotMatch(parts, /Patterns tried:/);

  const run = await confirmRun(snapshot);
  assert.equal(run.status, 0, run.stderr);
  assert.doesNotMatch(run.stdout, /Transcript sources, in this order/);
  assert.match(run.stdout, /Transcripts are read in this order/);
  assert.doesNotMatch(run.stdout, JARGON);
});
