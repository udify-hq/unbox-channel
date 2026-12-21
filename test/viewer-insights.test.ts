// Channels, videos and comments are invented in memory. No comment text is written to a file.
// Issue #215. Spec: design/specs/2026-12-19-viewer-insights.md
import assert from "node:assert/strict";
import { test } from "node:test";
import { VIEWER_INSIGHTS } from "../src/config.ts";
import { buildReport } from "../src/report/build.ts";
import { renderChatSummary } from "../src/report/chat.ts";
import { renderHtml } from "../src/report/html.ts";
import { buildNextVideoIdeas } from "../src/signals/next-video-ideas.ts";
import { viewerInsightLines, viewerInsights } from "../src/signals/comment-themes.ts";
import { renderMarkdown, teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const NOW = Date.parse("2026-12-01T00:00:00Z");
const DAY = 86_400_000;

function channel(n: number, comments: (i: number) => Partial<Video>): ChannelSnapshot {
  return {
    channel: { id: "UCfictionalInsights00001", title: "Fictional Insight Bench", handle: "fictionalinsights" },
    source: "file",
    fetchedAt: new Date(NOW).toISOString(),
    videos: Array.from({ length: n }, (_, i): Video => ({
      id: `ins${String(i).padStart(7, "0")}`,
      title: `Fictional kettle repair ${i}`,
      durationSeconds: 600,
      views: 1_000 + i,
      publishedAt: new Date(NOW - (40 + 7 * i) * DAY).toISOString(),
      ...comments(i),
    })),
  };
}

const emptyBreakdown = {
  channelId: "UCfictionalInsights00001",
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

test("the insight floor is 2 comments, and it stays provisional", () => {
  assert.equal(VIEWER_INSIGHTS.minComments, 2);
  assert.equal(VIEWER_INSIGHTS.maxExcerpts, 2);
  assert.equal(VIEWER_INSIGHTS.provisional, true);
  const part = viewerInsights(channel(3, () => ({ comments: ["The bench is blue."] })));
  assert.equal(part.provisional, true);
});

test("four groups are found, and a one-off comment stays out", () => {
  const snap = channel(5, (i) => ({
    comments: [
      i < 2 ? "Why does the kettle click twice?" : "The repair looks tidy.",
      i < 2 ? "Can you cover the kettle lid next, part 2?" : "Thanks for the clear steps.",
      i < 2 ? "The explanation is clear and easy to follow." : "Nice bench.",
      i < 2 ? "The audio is hard to hear and the pace is too fast." : "Good light.",
      "A single remark about a blue mug.",
    ],
  }));
  const part = viewerInsights(snap);
  assert.equal(part.measured, true);
  assert.ok(part.questions.some((item) => item.comments >= 2));
  assert.ok(part.requests.some((item) => item.label.includes("part 2") || item.comments >= 2));
  assert.ok(part.praise.some((item) => item.comments >= 2));
  assert.ok(part.friction.some((item) => item.gap === "audio" || item.gap === "pacing"));
  assert.equal(part.questions.some((item) => item.label.includes("mug")), false);

  const markdown = renderMarkdown(teardownChannel(snap, { now: NOW }));
  assert.match(markdown, /## Viewer insights/);
  assert.match(markdown, /Top viewer questions/);
  assert.match(markdown, /Viewer video requests/);
  assert.match(markdown, /What viewers love/);
  assert.match(markdown, /Friction, critiques and gaps/);
  assert.match(markdown, /Early signal \(5 videos\)/);
  assert.equal(markdown.includes("## Viewer comment themes"), false);
});

test("Vietnamese comments fill the same four groups", () => {
  // A question theme names a topic of the channel's own titles, so these titles are in Vietnamese too.
  const snap = channel(5, (i) => ({
    title: `Sửa nắp bình ${i}`,
    comments: i < 2
      ? ["Tại sao nắp bình lại kêu?", "Làm thêm về nắp bình, phần 2.", "Giải thích dễ hiểu.", "Nghe khó nghe và nói nhanh quá."]
      : ["Bàn sạch."],
  }));
  const part = viewerInsights(snap);
  assert.equal(part.measured, true);
  assert.ok(part.questions.length >= 1);
  assert.ok(part.requests.length >= 1);
  assert.ok(part.praise.length >= 1);
  assert.ok(part.friction.length >= 1);

  const teardown = teardownChannel(snap, { now: NOW });
  const html = renderHtml(buildReport(teardown), { markdown: renderMarkdown(teardown), lang: "vi" });
  assert.match(html, /Khán giả đang hỏi gì nhiều nhất/);
  assert.match(html, /Khán giả đang đòi làm chủ đề nào/);
  assert.match(html, /Khán giả khen gì nhất/);
  assert.match(html, /Khán giả chê \/ góp ý gì/);
  assert.match(html, /<details[^>]*open/);
});

test("a quiet channel and comments turned off do not invent a group", () => {
  const quiet = channel(5, () => ({ comments: ["The bench is blue.", "Nice day."] }));
  const quietPart = viewerInsights(quiet);
  assert.equal(quietPart.measured, true);
  assert.equal(quietPart.questions.length, 0);
  assert.equal(quietPart.requests.length, 0);
  assert.equal(quietPart.praise.length, 0);
  assert.equal(quietPart.friction.length, 0);
  assert.match(renderMarkdown(teardownChannel(quiet, { now: NOW })), /No recurring viewer question, request, praise, or critique showed up/);

  const off = channel(3, () => ({ commentsOff: true }));
  const offPart = viewerInsights(off);
  assert.equal(offPart.measured, false);
  assert.equal(offPart.notMeasured, "Not measured: comments are turned off.");
  assert.equal(viewerInsightLines(offPart).some((line) => line.startsWith("- ")), false);

  const unread = channel(3, () => ({}));
  assert.equal(viewerInsights(unread).notMeasured, "Not measured: no comments were read.");
});

test("an excerpt redacts an @handle and a channel URL", () => {
  const snap = channel(4, (i) => ({
    comments: i < 2
      ? ["Why does @someone and https://www.youtube.com/@someone leave the kettle on?"]
      : ["The bench is blue."],
  }));
  const part = viewerInsights(snap);
  const texts = part.questions.flatMap((item) => item.excerpts.map((excerpt) => excerpt.text));
  assert.ok(texts.length >= 1);
  assert.equal(texts.some((text) => text.includes("@someone")), false);
  assert.equal(texts.some((text) => text.includes("youtube.com/@")), false);
  assert.equal(texts.some((text) => text.includes("@\u2026")), true);
});

test("a recurring question becomes the first next video idea", () => {
  const snap = channel(5, (i) => ({
    comments: i < 2 ? ["Why does the kettle click twice?"] : ["The bench is blue."],
  }));
  const teardown = teardownChannel(snap, { now: NOW });
  const ideas = buildNextVideoIdeas(teardown, { ...emptyBreakdown, channelId: snap.channel.id }, {});
  assert.ok(ideas.ideas.length >= 1);
  assert.ok(ideas.ideas.length <= 3);
  assert.match(ideas.ideas[0]!.lines.join(" "), /question/i);
  assert.equal(ideas.ideas[0]!.pointsTo.some((point) => point.type === "viewer-question"), true);
  assert.doesNotMatch(ideas.ideas[0]!.lines.join(" "), /Fictional kettle repair/);
});

test("negated praise and a bare thanks stay out of What viewers love", () => {
  const negated = channel(4, (i) => ({
    comments: i < 2 ? ["The steps are not clear.", "This is not helpful."] : ["The bench is blue."],
  }));
  const negatedPart = viewerInsights(negated);
  assert.equal(negatedPart.praise.length, 0);
  assert.ok(negatedPart.friction.some((item) => item.comments >= 2 && item.gap === "clarity"));

  const thanks = channel(4, (i) => ({
    comments: i < 2 ? ["Cảm ơn bạn."] : ["Bàn sạch."],
  }));
  assert.equal(viewerInsights(thanks).praise.length, 0);

  const year = channel(4, (i) => ({
    comments: i < 2 ? ["I watched part 2023 of the kettle series."] : ["The bench is blue."],
  }));
  assert.equal(viewerInsights(year).requests.length, 0);
});

test("HTML, the chat summary, and the extension surface show Viewer insights", () => {
  const snap = channel(5, (i) => ({
    comments: i < 2 ? ["Why does the kettle click twice?", "Can you cover the lid, part 2?"] : ["The bench is blue."],
  }));
  const teardown = teardownChannel(snap, { now: NOW });
  const markdown = renderMarkdown(teardown);
  const report = buildReport(teardown);
  const html = renderHtml(report, { markdown });
  const english = html.split('<div class="vi"')[0] ?? "";
  assert.match(english, /<h2>Viewer insights<\/h2>/);
  assert.match(english, /<h3>Top viewer questions<\/h3>/);
  assert.match(english, /<li>/);
  assert.equal(english.includes("### Top viewer questions"), false);
  assert.equal((english.match(/Top viewer questions/g) ?? []).length, 1);
  const vietnamese = renderHtml(report, { markdown, lang: "vi" }).split('<div class="vi"')[1] ?? "";
  assert.match(vietnamese, /<h3>Khán giả đang hỏi gì nhiều nhất<\/h3>/);
  assert.equal(vietnamese.includes("### Khán giả đang hỏi gì nhiều nhất"), false);
  assert.equal((vietnamese.match(/Khán giả đang hỏi gì nhiều nhất/g) ?? []).length, 1);
  const extension = renderHtml(report, { markdown, surface: "extension" });
  assert.match(extension, /Viewer insights/);
  assert.match(extension, /<details[^>]*open/);

  const chat = renderChatSummary({
    report,
    breakdown: emptyBreakdown,
    ideas: { ideas: [] },
    reportPath: "/tmp/unbox-fictional/report.html",
    cardPath: "/tmp/unbox-fictional/report-card.png",
  });
  assert.match(chat, /Viewer insights/);
  assert.match(chat, /Top viewer questions/);
});
