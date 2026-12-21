// Channels, videos and transcripts are invented. No test contacts YouTube.
// Spec: design/specs/2026-12-19-hook-comparison.md. Issue #209.
import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runBreakdownCommand } from "../src/breakdown-run.ts";
import { buildReport } from "../src/report/build.ts";
import { renderChatSummary } from "../src/report/chat.ts";
import { renderHtml } from "../src/report/html.ts";
import { hookComparison, hookComparisonMarkdown } from "../src/signals/hook-comparison.ts";
import { renderMarkdown, teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, TranscriptSegment, Video } from "../src/types.ts";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-01T00:00:00Z");
const BANNED = /\b(viral|secret|formula|what works|clone|safe|guaranteed|makes|because)\b|viral score/i;

const TAIL = "The bench lamp stays on while the solder cools and the joint is checked twice.";

function opening(kind: "question" | "greeting" | "plain", stamp = false): TranscriptSegment[] {
  const first =
    kind === "question"
      ? "Why does this kettle click before the water boils?"
      : kind === "greeting"
        ? "Hey everyone, welcome back to the bench."
        : "The switch sits under the handle and the wire runs to the base.";
  const second = "Today the repair starts with the part that failed first.";
  const third = "By the end you will see which screw holds the cover.";
  const text = stamp ? `[music] 0:00 ${first}` : first;
  return [
    { startSeconds: 0, text },
    { startSeconds: 8, text: second },
    { startSeconds: 16, text: third },
    { startSeconds: 40, text: TAIL },
  ];
}

const channel = (n: number, views: (j: number) => number, transcript: (j: number) => TranscriptSegment[] | undefined): ChannelSnapshot => ({
  channel: { id: "UCfictionalHookBench00000", title: "Fictional Hook Bench", handle: "fictional-hook-bench" },
  source: "file",
  fetchedAt: new Date(NOW).toISOString(),
  videos: Array.from({ length: n }, (_, i): Video => {
    const j = n - 1 - i;
    const segments = transcript(j);
    return {
      id: `hook${String(j).padStart(7, "0")}`,
      title: `Fixing the kettle ${j}`,
      durationSeconds: 600,
      views: views(j),
      publishedAt: new Date(NOW - (40 + 7 * i) * DAY).toISOString(),
      ...(segments ? { transcriptSegments: segments, transcript: segments.map((segment) => segment.text).join(" "), transcriptSource: "file" as const } : {}),
    };
  }),
});

const eight = channel(
  8,
  (j) => (j >= 5 ? 20_000 - j : 1_000 + j),
  (j) => opening(j >= 5 ? "question" : "greeting", j === 7),
);
const four = channel(
  4,
  (j) => 8_000 - j * 500,
  (j) => opening(j >= 2 ? "question" : "greeting"),
);
const one = channel(3, (j) => 2_000 + j, (j) => (j === 0 ? opening("plain") : undefined));
const none = channel(8, (j) => 3_000 + j, () => undefined);

test("six or more readable openings compare the top 3 with the bottom 3, and no video is in both groups", () => {
  const teardown = teardownChannel(eight, { now: NOW });
  const comparison = hookComparison(eight, teardown);
  assert.equal(comparison.measured, true);
  assert.equal(comparison.top.length, 3);
  assert.equal(comparison.bottom.length, 3);
  assert.equal(comparison.heading.en, "Top 3 vs Bottom 3");
  assert.equal(comparison.heading.vi, "Top 3 so với 3 video thấp nhất");
  const ids = [...comparison.top, ...comparison.bottom].map((video) => video.id);
  assert.equal(new Set(ids).size, 6);
  assert.ok(comparison.top[0]!.views >= comparison.top[1]!.views);
  assert.ok(comparison.bottom[0]!.views <= comparison.top[2]!.views);
  assert.match(comparison.top[0]!.quote, /Why does this kettle click/);
  assert.doesNotMatch(comparison.top[0]!.quote, /0:00|\[music\]/);
  assert.equal(comparison.top[0]!.quote.split(/(?<=[.?!])\s+/).length <= 3, true);
  assert.ok(comparison.top.every((video) => video.marks.includes("question")));
  assert.ok(comparison.bottom.every((video) => video.marks.includes("greeting")));
  assert.match(comparison.callout.en, /question/i);
  assert.match(comparison.callout.en, /seen in 3 of 3/);
  assert.match(comparison.callout.en, /greet/i);
  assert.doesNotMatch(comparison.callout.en, BANNED);
  assert.match(comparison.callout.vi, /câu hỏi|chào/i);
});

test("two to five readable openings use non-overlapping groups labelled with the actual counts", () => {
  const comparison = hookComparison(four, teardownChannel(four, { now: NOW }));
  assert.equal(comparison.measured, true);
  assert.equal(comparison.top.length, 2);
  assert.equal(comparison.bottom.length, 2);
  assert.equal(comparison.heading.en, "Top 2 vs Bottom 2");
  assert.equal(comparison.heading.vi, "Top 2 so với 2 video thấp nhất");
  const ids = [...comparison.top, ...comparison.bottom].map((video) => video.id);
  assert.equal(new Set(ids).size, 4);
});

test("fewer than two readable openings omit the comparison", () => {
  const quiet = hookComparison(one, teardownChannel(one, { now: NOW }));
  assert.equal(quiet.measured, false);
  assert.deepEqual(quiet.top, []);
  assert.deepEqual(quiet.bottom, []);
  assert.equal(hookComparisonMarkdown(quiet).length, 0);

  const missing = hookComparison(none, teardownChannel(none, { now: NOW }));
  assert.equal(missing.measured, false);
  assert.doesNotMatch(renderMarkdown(teardownChannel(none, { now: NOW })), /## Opening hooks/);
});

test("a usual-level ratio is labelled as an estimate, and a missing ratio is not invented", () => {
  const teardown = teardownChannel(eight, { now: NOW });
  const comparison = hookComparison(eight, teardown);
  if (teardown.usualLevel.measured) {
    assert.ok(comparison.top.some((video) => video.ratio !== undefined));
    assert.match(comparison.estimate?.en ?? "", /Our estimate, not YouTube's numbers\./);
    assert.match(comparison.estimate?.vi ?? "", /Ước tính của Unbox, không phải số của YouTube\./);
  }
  const small = channel(2, (j) => 1_500 + j, () => opening("plain"));
  const smallComparison = hookComparison(small, teardownChannel(small, { now: NOW }));
  assert.equal(teardownChannel(small, { now: NOW }).usualLevel.measured, false);
  assert.ok(smallComparison.top.every((video) => video.ratio === undefined));
  assert.equal(smallComparison.estimate, undefined);
});

test("Markdown, HTML, the chat summary, and the extension show the comparison in English and Vietnamese", () => {
  const teardown = teardownChannel(eight, { now: NOW });
  const markdown = renderMarkdown(teardown);
  assert.match(markdown, /## Opening hooks/);
  assert.match(markdown, /Top 3 vs Bottom 3/);
  assert.match(markdown, /Why does this kettle click/);
  assert.doesNotMatch(markdown, /\[music\]/);
  assert.doesNotMatch(markdown, BANNED);
  const markdownVi = hookComparisonMarkdown(teardown.hookComparison, "vi").join("\n");
  assert.match(markdownVi, /## Mở đầu video/);
  assert.match(markdownVi, /Top 3 so với 3 video thấp nhất/);
  assert.match(markdownVi, /Why does this kettle click/);

  const report = buildReport(teardown);
  const html = renderHtml(report, { markdown });
  const english = html.split('<div class="vi"')[0] ?? "";
  const vietnamese = html.split('<div class="vi"')[1] ?? "";
  assert.match(english, /<details class="hooks" open>/);
  assert.match(english, /Opening hooks/);
  assert.match(english, /Top 3 vs Bottom 3/);
  assert.match(english, /class="hook-cols"/);
  assert.match(english, /Why does this kettle click/);
  assert.match(vietnamese, /Mở đầu video/);
  assert.match(vietnamese, /Top 3 so với 3 video thấp nhất/);
  assert.doesNotMatch(english, BANNED);
  if (teardown.channelDna.breakout?.ratio !== undefined && teardown.hookComparison?.estimate) {
    const hooks = english.slice(english.indexOf('class="hooks"'), english.indexOf("Evidence"));
    assert.doesNotMatch(hooks, /Our estimate, not YouTube(?:'|&#39;)s numbers\./);
    // "This channel" shows the breakout ratio and carries the one estimate label.
    const top = english.slice(english.indexOf('class="this-channel"'), english.indexOf("</section>", english.indexOf('class="this-channel"')));
    assert.equal((top.match(/Our estimate, not YouTube(?:'|&#39;)s numbers\./g) ?? []).length, 1);
  }

  const extension = renderHtml(report, { markdown, surface: "extension" });
  assert.match(extension, /<details class="hooks" open>/);
  assert.match(extension, /Top 3 vs Bottom 3/);

  const chat = renderChatSummary({
    report,
    breakdown: {
      channelId: eight.channel.id,
      order: [],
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
    },
    ideas: { ideas: [] },
    reportPath: "report.html",
    cardPath: "card.png",
  });
  assert.match(chat, /## Opening hooks/);
  assert.match(chat, /Top 3 vs Bottom 3/);
  assert.match(chat, /Why does this kettle click/);
});

test("a long opening sentence is shortened, and the structured marks stay on the teardown", () => {
  const long = "Why does this kettle click before the water boils and the handle warms and the base light turns on and the cord twists and the switch sticks and the lid rattles and the spout drips and the gauge climbs and the whistle starts and the steam rises past the mark?";
  const snapshot = channel(6, (j) => 1_000 + j * 500, (j) => [
    { startSeconds: 1, text: j >= 3 ? long : "Hey everyone, welcome back to the bench today." },
    { startSeconds: 12, text: "The repair starts with the part that failed first on this kettle." },
    { startSeconds: 22, text: "The cover comes off after the two screws beside the handle." },
    { startSeconds: 45, text: TAIL },
  ]);
  const teardown = teardownChannel(snapshot, { now: NOW });
  const comparison = teardown.hookComparison;
  assert.equal(comparison?.measured, true);
  const quote = comparison!.top[0]!.quote;
  const first = quote.split(/(?<=[.?!…])\s+/)[0] ?? "";
  assert.ok(first.endsWith("…"));
  assert.ok(first.replace(/…$/, "").split(/\s+/).length <= 40);
  assert.match(quote, /The repair starts with the part that failed first/);
  assert.ok(comparison!.top[0]!.marks.includes("question"));
  assert.equal(JSON.stringify(teardown).includes(TAIL), false);
});

test("an opening estimated from word count is labelled on the report", () => {
  const snapshot = channel(6, (j) => 1_000 + j * 500, (j) => opening(j >= 3 ? "question" : "greeting"));
  for (const video of snapshot.videos) {
    delete video.transcriptSegments;
    video.transcript = opening("plain").map((segment) => segment.text).join(" ");
  }
  const teardown = teardownChannel(snapshot, { now: NOW });
  const comparison = teardown.hookComparison;
  assert.equal(comparison?.measured, true);
  assert.ok(comparison?.top.every((video) => video.estimatedFromWordCount === true));
  assert.ok(comparison?.top.every((video) => video.startSeconds === undefined));
  const markdown = renderMarkdown(teardown);
  assert.match(markdown, /Estimated from word count\./);
  const html = renderHtml(buildReport(teardown), { markdown });
  const english = html.split('<div class="vi"')[0] ?? "";
  const vietnamese = html.split('<div class="vi"')[1] ?? "";
  assert.match(english, /Estimated from word count\./);
  assert.match(vietnamese, /Ước tính từ số từ\./);
});

test("breakdown JSON stores the opening comparison and not the rest of the transcript", async () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-hooks-"));
  const previous = process.env.UNBOX_CACHE_DIR;
  process.env.UNBOX_CACHE_DIR = dir;
  try {
    const snapshot = channel(6, (j) => 1_000 + j * 500, (j) => opening(j >= 3 ? "question" : "greeting"));
    const run = await runBreakdownCommand({
      files: [],
      refs: [],
      drop: [],
      add: [],
      confirm: false,
      json: true,
      snapshot,
      now: NOW,
      imageFetcher: null,
    });
    assert.equal(run.status, 0, run.stderr);
    const parsed = JSON.parse(run.stdout) as { hookComparison?: { measured: boolean; top: { quote: string }[]; bottom: { quote: string }[] } };
    assert.equal(parsed.hookComparison?.measured, true);
    assert.equal(parsed.hookComparison?.top.length, 3);
    assert.equal(parsed.hookComparison?.bottom.length, 3);
    assert.match(parsed.hookComparison?.top[0]?.quote ?? "", /Why does this kettle click/);
    assert.equal(run.stdout.includes(TAIL), false);
    const saved = readFileSync(join(dir, "breakdowns", "UCfictionalHookBench00000.json"), "utf8");
    assert.equal(saved.includes(TAIL), false);
    assert.equal(saved.includes("transcriptSegments"), false);
  } finally {
    if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
    else process.env.UNBOX_CACHE_DIR = previous;
  }
});
