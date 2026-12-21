// Channels, videos and transcripts are invented. No test contacts YouTube.
// Part C of design/specs/2026-12-21-patterns-summary-script-structure.md: a measured Script structure section.
import assert from "node:assert/strict";
import { test } from "node:test";
import { scriptStructure, scriptStructureMarkdown } from "../src/signals/script-structure.ts";
import { renderMarkdown, teardownChannel } from "../src/teardown.ts";
import { buildReport } from "../src/report/build.ts";
import { renderHtml } from "../src/report/html.ts";
import { buildBreakdown } from "../src/signals/breakdown.ts";
import { selectBreakdown } from "../src/signals/breakdown-selection.ts";
import { buildNextVideoIdeas } from "../src/signals/next-video-ideas.ts";
import { buildNextVideoBlueprint } from "../src/signals/next-video-blueprint.ts";
import { buildChannelBlueprint } from "../src/signals/channel-blueprint.ts";
import type { ChannelSnapshot, TranscriptSegment, Video } from "../src/types.ts";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-01T00:00:00Z");
const ORDINAL = ["seven", "six", "five", "four", "three", "two", "one"];

/** A countdown list: a promise at 0:20, seven numbered items two minutes apart, a call to comment, a next-video tease. */
function listTalk(length: number): TranscriptSegment[] {
  const segments: TranscriptSegment[] = [
    { startSeconds: 0, text: "This lamp died on my bench last winter." },
    { startSeconds: 20, text: "By the end of this video you will know which part fails first." },
  ];
  for (let i = 0; i < 7; i += 1) {
    segments.push({ startSeconds: 40 + i * 120, text: `Number ${ORDINAL[i]}, the part that sits behind the cover plate.` });
    segments.push({ startSeconds: 100 + i * 120, text: "But here's the strange bit about it, why does it get warm?" });
  }
  segments.push({ startSeconds: Math.round(length * 0.5), text: "If this helps, subscribe for the next repair." });
  segments.push({ startSeconds: length - 40, text: "That was the last one on the list for today." });
  segments.push({ startSeconds: length - 20, text: "The next video on screen opens up a kettle." });
  return segments;
}

/** One continuous story: no markers, no promise, ends on a cut. */
function storyTalk(length: number): TranscriptSegment[] {
  const segments: TranscriptSegment[] = [];
  for (let at = 0; at < length - 30; at += 60) segments.push({ startSeconds: at, text: `The workshop was quiet at minute ${at / 60} while the solder cooled down slowly.` });
  return segments;
}

function video(i: number, kind: "list" | "story" | "chapters", views: number): Video {
  const length = 960;
  const segments = kind === "list" ? listTalk(length) : storyTalk(length);
  const description =
    kind === "chapters" ? "Parts of this repair:\n0:00 Opening the case\n3:10 The switch\n7:45 The heating coil\n12:30 Putting it back" : "A fictional repair video.";
  return {
    id: `lamp${String(i).padStart(7, "0")}`,
    title: `Fictional lamp repair ${i}`,
    durationSeconds: length,
    views,
    publishedAt: new Date(NOW - (20 + 7 * i) * DAY).toISOString(),
    description,
    transcriptSegments: segments,
    transcript: segments.map((segment) => segment.text).join(" "),
    transcriptSource: "file",
  };
}

/** Top videos (most views) are countdown lists; bottom videos are continuous stories. */
function lampLab(kinds: Array<"list" | "story" | "chapters">): ChannelSnapshot {
  const videos = kinds.map((kind, i) => video(i, kind, kind === "story" ? 20_000 + i * 100 : 300_000 - i * 1_000));
  // Untranscribed videos give the usual level enough videos to rank.
  for (let i = kinds.length; i < 12; i += 1) {
    videos.push({ id: `lamp${String(i).padStart(7, "0")}`, title: `Fictional lamp note ${i}`, durationSeconds: 900, views: 50_000 + i * 1_000, publishedAt: new Date(NOW - (20 + 7 * i) * DAY).toISOString() });
  }
  return { channel: { id: "UCfictionalLampLab0000001", title: "Lamp Fix Lab (fictional)", handle: "fictional-lamp-lab" }, source: "file", fetchedAt: new Date(NOW).toISOString(), videos };
}

const BANNED = /\b(viral|secret|formula|clone|safe|guaranteed|makes|drives|because|should|must|try)\b|copy this|avoid/i;

test("a countdown list is measured: format, sections, section length, promise, re-hooks, call to action, ending, pace", () => {
  const snapshot = lampLab(["list", "list", "list", "story", "story", "story"]);
  const t = teardownChannel(snapshot, { now: NOW });
  const part = scriptStructure(snapshot, t);
  assert.equal(part.measured, true);
  assert.equal(part.readable, 6);
  const first = part.videos.find((item) => item.id === "lamp0000000")!;
  assert.equal(first.format, "list");
  assert.equal(first.source, "transcript");
  assert.equal(first.sections, 7);
  assert.equal(first.sectionMinutes, 2);
  assert.equal(first.promiseSeconds, 20);
  assert.equal(first.ctaShare, 0.5);
  assert.equal(first.ending, "tease");
  assert.ok(first.rehooksPer5 !== undefined && first.rehooksPer5 > 1);
  assert.ok(first.wordsPerMinute > 0);
  const story = part.videos.find((item) => item.id === "lamp0000005")!;
  assert.equal(story.format, "story");
  assert.equal(story.promiseSeconds, undefined);
  assert.equal(story.ctaShare, undefined);
  assert.equal(story.ending, "cut");
  const text = part.lines.map((line) => line.en).join("\n");
  assert.match(text, /Format: list in 3 of 6, story in 3 of 6\./);
  assert.match(text, /Promise of what the video covers: seen in 3 of 6, median at 0:20\./);
  assert.doesNotMatch(text, BANNED);
});

test("the top and bottom videos are compared, and a difference is named only when the two sides differ", () => {
  const split = scriptStructure(lampLab(["list", "list", "list", "story", "story", "story"]), teardownChannel(lampLab(["list", "list", "list", "story", "story", "story"]), { now: NOW }));
  const compared = split.comparison.map((line) => line.en).join("\n");
  assert.match(compared, /List format: top 3 videos 3 of 3, bottom 3 videos 0 of 3\./);
  const same = lampLab(["list", "list", "list", "list", "list", "list"]);
  const even = scriptStructure(same, teardownChannel(same, { now: NOW }));
  assert.equal(even.comparison.some((line) => line.en.startsWith("List format")), false);
});

test("description chapters give the sections when there are at least 3", () => {
  const snapshot = lampLab(["chapters", "chapters", "chapters"]);
  const part = scriptStructure(snapshot, teardownChannel(snapshot, { now: NOW }));
  const first = part.videos[0]!;
  assert.equal(first.source, "chapters");
  assert.equal(first.format, "chapters");
  assert.equal(first.sections, 4);
  assert.match(part.lines.map((line) => line.en).join("\n"), /Sections: median 4 per video \(from description chapters in 3, transcript markers in 0\)/);
});

test("fewer than 3 readable transcripts: not measured, with the count", () => {
  const snapshot = lampLab(["list", "list"]);
  const part = scriptStructure(snapshot, teardownChannel(snapshot, { now: NOW }));
  assert.equal(part.measured, false);
  assert.equal(part.notMeasured?.en, "Not measured: 2 readable transcripts, at least 3 needed.");
  assert.equal(part.notMeasured?.vi, "Chưa đo được: 2 bản chép lời đọc được, cần ít nhất 3.");
});

test("the section shows in Markdown and in both languages of the HTML, and the script prompt adds the measured structure", () => {
  const snapshot = lampLab(["list", "list", "list", "story", "story", "story"]);
  const t = teardownChannel(snapshot, { now: NOW });
  assert.ok(t.scriptStructure?.measured);
  const markdown = renderMarkdown(t);
  assert.match(markdown, /## Script structure/);
  assert.deepEqual(scriptStructureMarkdown(t.scriptStructure).slice(0, 1), ["## Script structure"]);
  const html = renderHtml(buildReport(t), { markdown });
  const [en, vi] = html.split('<div class="vi"');
  assert.match(en ?? "", /Script structure/);
  assert.match(vi ?? "", /Cấu trúc kịch bản/);
  const breakdown = buildBreakdown(snapshot, selectBreakdown(snapshot), { videos: snapshot.videos.map((item) => ({ videoId: item.id, segments: item.transcriptSegments ?? [] })) });
  const measured = buildNextVideoIdeas(t, breakdown, {});
  const ideas = measured.ideas.length > 0 ? measured : { ideas: [{ id: "topic:lamps", kind: "topic" as const, evidenceKind: "measured" as const, pointsTo: [], lines: ["Videos on lamps sit above this channel's usual level more often (3 of 3)."], evidence: [], standApart: { change: [], notToCopy: [] } }] };
  const blueprint = buildNextVideoBlueprint({ teardown: t, ideas, breakdown, snapshot });
  assert.ok(blueprint.ideas.length > 0);
  for (const idea of blueprint.ideas) {
    const script = idea.prompts.find((prompt) => prompt.id === "script");
    assert.match(script?.text.en ?? "", /Measured structure of this channel's scripts: /);
    assert.match(script?.text.vi ?? "", /Cấu trúc kịch bản đã đo của kênh: /);
  }
});

test("a list marked with #3 is a list", () => {
  const snapshot = lampLab(["list", "list", "list"]);
  for (const item of snapshot.videos.slice(0, 3)) {
    item.transcriptSegments = item.transcriptSegments!.map((segment) => ({ ...segment, text: segment.text.replace(/^Number (\w+),/, (_, word: string) => `And #${ORDINAL.indexOf(word) + 1},`) }));
  }
  assert.match(snapshot.videos[0]!.transcriptSegments![2]!.text, /^And #1,/);
  const part = scriptStructure(snapshot, teardownChannel(snapshot, { now: NOW }));
  assert.equal(part.videos[0]!.format, "list");
  assert.equal(part.videos[0]!.sections, 7);
});

test("with a channel blueprint, script structure sits in Production system right after Opening, and the blueprint prompt carries it", () => {
  const snapshot = lampLab(["list", "list", "list", "story", "story", "story"]);
  const t = teardownChannel(snapshot, { now: NOW });
  assert.ok(t.scriptStructure?.measured);
  const breakdown = buildBreakdown(snapshot, selectBreakdown(snapshot), { videos: snapshot.videos.map((item) => ({ videoId: item.id, segments: item.transcriptSegments ?? [] })) });
  const ideas = buildNextVideoIdeas(t, breakdown, {});
  const plan = buildChannelBlueprint({ teardown: t, ideas, breakdown, snapshot });
  const ids = plan.system.map((part) => part.id);
  const script = plan.system.find((part) => part.id === "script");
  assert.ok(script, ids.join(", "));
  assert.equal(script.label.en, "Script structure");
  assert.equal(script.label.vi, "Cấu trúc kịch bản");
  if (ids.includes("opening")) assert.equal(ids.indexOf("script"), ids.indexOf("opening") + 1, ids.join(", "));
  assert.match(plan.prompt.en, /Script structure: /);
  assert.match(plan.prompt.vi, /Cấu trúc kịch bản: /);
  const html = renderHtml(buildReport(t), { markdown: renderMarkdown(t), nextVideoIdeas: { ideas, breakdown: { ...breakdown, channelBlueprint: plan } } });
  const [en, vi] = html.split('<div class="vi"');
  assert.doesNotMatch(en ?? "", /<h2>Script structure<\/h2>/);
  assert.match(en ?? "", /<strong>Script structure:<\/strong>/);
  assert.doesNotMatch(vi ?? "", /<h2>Cấu trúc kịch bản<\/h2>/);
  assert.match(vi ?? "", /<strong>Cấu trúc kịch bản:<\/strong>/);
});
