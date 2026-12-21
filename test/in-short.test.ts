// Channels, videos and comments are invented. No test contacts YouTube.
// Part B of design/specs/2026-12-21-patterns-summary-script-structure.md: a three-line "In short" block.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { inShort, inShortMarkdown } from "../src/signals/in-short.ts";
import { renderMarkdown, teardownChannel, type ChannelTeardown } from "../src/teardown.ts";
import { buildReport } from "../src/report/build.ts";
import { renderHtml } from "../src/report/html.ts";
import type { TraitResult } from "../src/signals/top-vs-rest.ts";
import type { ChannelSnapshot } from "../src/types.ts";

const snapshot: ChannelSnapshot = JSON.parse(readFileSync(new URL("../examples/channels/outliers-channel.json", import.meta.url), "utf8"));
const base = teardownChannel(snapshot, { now: Date.parse(snapshot.fetchedAt) });

const you: TraitResult = {
  id: "you",
  label: 'Title addresses the viewer ("you")',
  phrase: "address the viewer",
  judgment: false,
  top: [6, 6],
  rest: [2, 12],
  differencePoints: 83,
  p: 0.01,
  reported: true,
  evidence: ["volt0000007", "volt0000003"],
};

function withParts(parts: Partial<ChannelTeardown>): ChannelTeardown {
  return { ...base, ...parts };
}

const question = {
  id: "questions:bench lamp",
  label: "bench lamp",
  comments: 5,
  videos: 3,
  excerpts: [{ videoId: "volt0000003", title: "Fixing a bench lamp", text: "Which bulb fits the bench lamp?" }],
};

test("three lines, each with its count: the top videos' trait, the repeated pattern, the top viewer question", () => {
  const t = withParts({
    topVsRest: { ...base.topVsRest, measured: true, traits: [you] },
    viewerInsights: { measured: true, provisional: true, questions: [question], requests: [], praise: [], friction: [] },
  });
  const lines = inShort(t);
  assert.deepEqual(lines.map((line) => line.id), ["top", "pattern", "viewers"]);
  assert.equal(lines[0]!.en, 'What the top videos share: Title addresses the viewer ("you"), 6 of 6 top videos vs 2 of 12 others.');
  assert.match(lines[0]!.vi, /^Điểm chung của các video đứng đầu: .+, 6 trên 6 video đứng đầu so với 2 trên 12 video còn lại\.$/);
  assert.equal(lines[1]!.en, "Repeated pattern: titles like [-ing word] a […] (seen in 11 of 27 titles), most videos 12:36 to 17:37 long, uploads weekly, about 7 days apart.");
  assert.match(lines[1]!.vi, /^Khuôn lặp lại của kênh: tiêu đề kiểu \[-ing word\] a \[…\] \(thấy ở 11 trên 27 tiêu đề\)/);
  assert.equal(lines[2]!.en, 'What viewers ask most: bench lamp (5 comments), for example "Which bulb fits the bench lamp?"');
  assert.match(lines[2]!.vi, /^Người xem hỏi nhiều nhất: bench lamp \(5 bình luận\), ví dụ "Which bulb fits the bench lamp\?"$/);
});

test("with no shared trait, the opening comparison or the breakout fills the first line", () => {
  const breakout = inShort(withParts({ topVsRest: { ...base.topVsRest, measured: false, traits: [] }, hookComparison: undefined }));
  assert.equal(breakout[0]!.en, `What the top videos share: no clear pattern yet. One video reached 5.2× the channel's usual views ("Building a crystal set"). Our estimate, not YouTube's numbers.`);
  const marks = { question: 3, greeting: 0, intro: 0, throat: 0, promise: 0, stakes: 0, scene: 0, setting: 0, tension: 0 };
  const opening = inShort(
    withParts({
      topVsRest: { ...base.topVsRest, measured: false, traits: [] },
      hookComparison: { measured: true, top: [{}, {}, {}], bottom: [{}, {}, {}], marks: { top: marks, bottom: { ...marks, question: 1 } } } as unknown as ChannelTeardown["hookComparison"],
    }),
  );
  assert.equal(opening[0]!.en, "What the top videos share: top openings ask a question in the first 30 seconds, 3 of 3 vs 1 of 3 bottom openings.");
});

test("with no top-versus-rest difference, a printed Keep line fills the first line instead of 'no clear pattern'", () => {
  const t = withParts({ topVsRest: { ...base.topVsRest, measured: false, traits: [] }, hookComparison: undefined });
  const keep = { en: 'Title: Direct "you"', vi: 'Tiêu đề: Gọi thẳng người xem ("you")', count: [9, 10] as [number, number] };
  const lines = inShort(t, keep);
  assert.equal(lines[0]!.en, 'What the videos read share: Title: Direct "you", 9 of 10. Top videos and the rest show no clear difference yet.');
  assert.equal(lines[0]!.vi, 'Điểm chung của các video đã đọc: Tiêu đề: Gọi thẳng người xem ("you"), 9 trên 10. Chưa thấy khác biệt rõ giữa video đứng đầu và phần còn lại.');
  assert.doesNotMatch(lines[0]!.vi, /chưa thấy mẫu rõ/);
  const measured = inShort(withParts({ topVsRest: { ...base.topVsRest, measured: true, traits: [you] } }), keep);
  assert.match(measured[0]!.en, /^What the top videos share: Title addresses the viewer/, "a measured difference still comes first");
});

test("a line with nothing measured says so and names why", () => {
  const t = withParts({
    topVsRest: { ...base.topVsRest, measured: false, traits: [] },
    hookComparison: undefined,
    channelDna: {},
  });
  const lines = inShort(t);
  assert.match(lines[0]!.en, /^What the top videos share: no clear pattern yet\. /);
  assert.match(lines[1]!.en, /^Repeated pattern: no clear pattern yet\. No repeated title frame, length range or upload cadence was measured\.$/);
  assert.equal(lines[2]!.en, "What viewers ask most: comments were not read.");
  assert.equal(lines[2]!.vi, "Người xem hỏi nhiều nhất: chưa đọc bình luận.");
  const quiet = inShort(withParts({ viewerInsights: { measured: true, provisional: true, questions: [], requests: [], praise: [], friction: [] } }));
  assert.equal(quiet[2]!.en, "What viewers ask most: no clear pattern yet. No question or request repeats in the comments read.");
});

test("the block opens the Markdown above Channel DNA, and the HTML above This channel, in both languages", () => {
  const markdown = renderMarkdown(base);
  assert.ok(markdown.indexOf("## In short") > 0);
  assert.ok(markdown.indexOf("## In short") < markdown.indexOf("## Channel DNA"));
  assert.deepEqual(inShortMarkdown(base).slice(0, 2), ["## In short", ""]);
  const html = renderHtml(buildReport(base), { markdown });
  const [en, vi] = html.split('<div class="vi"');
  assert.ok((en ?? "").indexOf("In short") > 0 && (en ?? "").indexOf("In short") < (en ?? "").indexOf('class="this-channel"'));
  assert.ok((vi ?? "").indexOf("Tóm tắt") > 0 && (vi ?? "").indexOf("Tóm tắt") < (vi ?? "").indexOf('class="this-channel"'));
});
