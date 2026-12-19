// Channels and videos are invented. No real channel, video, title or transcript is used.
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { runDiffCommand } from "../src/diff-run.ts";
import { buildReport } from "../src/report/build.ts";
import { renderChatSummary } from "../src/report/chat.ts";
import { renderHtml } from "../src/report/html.ts";
import { buildBreakdown, CATCHPHRASE_SHOWN, catchphraseMoreNote, catchphraseMoreNoteVi, renderBreakdownParts, type BreakdownInput, type BreakdownLine, type BreakdownResult, type BreakdownVideoInput } from "../src/signals/breakdown.ts";
import type { BreakdownSelection, BreakdownVideo } from "../src/signals/breakdown-selection.ts";
import { buildNextVideoIdeas } from "../src/signals/next-video-ideas.ts";
import { teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const idOf = (n: number) => `fict${String(n).padStart(7, "0")}`;
const filler = (id: string, count = 20) => Array.from({ length: count }, (_, index) => `${id}w${index}`).join(" ");

const video = (n: number): Video => ({
  id: idOf(n),
  title: `Amber lantern anchor ${n}`,
  durationSeconds: 600,
  views: 10_000 - n,
  publishedAt: "2026-05-01T00:00:00.000Z",
});

const snap = (videos: Video[]): ChannelSnapshot => ({
  channel: { id: "UCfictional0000000000000", title: "Fictional Bench (fictional)" },
  source: "file",
  fetchedAt: "2026-06-01T00:00:00.000Z",
  videos,
});

function selectionOf(videos: Video[]): BreakdownSelection {
  const order = videos.map((item) => item.id);
  const row = (videoId: string): BreakdownVideo => {
    const found = videos.find((item) => item.id === videoId);
    return { videoId, title: found?.title ?? "", ...(found?.views !== undefined ? { views: found.views } : {}), ...(found?.publishedAt ? { publishedAt: found.publishedAt } : {}) };
  };
  return {
    mostViewed: order.slice(0, 5).map(row),
    newest: order.slice(5).map(row),
    order,
    longForm: videos.length,
    dated: videos.length,
    leftOut: { shorts: 0, unknownLength: 0 },
  };
}

const run = (videos: Video[], input: BreakdownInput) => buildBreakdown(snap(videos), selectionOf(videos), input);
const spoken = (id: string, prefix: string): BreakdownVideoInput => ({ videoId: id, text: `${prefix} ${filler(id, 15)}` });

test("overlapping repeated phrases collapse, and the list is capped with a note", () => {
  const videos = Array.from({ length: 6 }, (_, index) => video(index + 1));
  const long = Array.from({ length: 60 }, (_, index) => `span${String(index).padStart(2, "0")}`).join(" ");
  const distinct = Array.from({ length: 12 }, (_, index) => `alpha${index} bravo${index} charlie${index} delta${index} echo${index}`);
  const result = run(videos, {
    videos: videos.map((item, index) => (index < 2 ? spoken(item.id, [long, ...distinct].join(` ${filler(item.id, 8)} `)) : { videoId: item.id, text: filler(item.id) })),
  });
  const lines = result.notToCopy.filter((line) => line.id.startsWith("catchphrase-"));
  const markdown = renderBreakdownParts(result);
  const section = markdown.slice(markdown.indexOf("## What not to copy"));

  assert.equal(CATCHPHRASE_SHOWN, 8);
  assert.equal(lines.length, CATCHPHRASE_SHOWN);
  assert.deepEqual(lines.map((line) => line.id), Array.from({ length: CATCHPHRASE_SHOWN }, (_, index) => `catchphrase-${index + 1}`));
  assert.equal(result.catchphrasesLeftOut, 5);
  assert.match(section, /and 5 more repeated phrases\./);
  assert.equal((section.match(/Repeated in \d+ videos:/g) ?? []).length, CATCHPHRASE_SHOWN);
  assert.equal(section.includes(long), false);
  assert.equal(JSON.stringify(result).includes(long), false);
  for (const line of lines) assert.match(line.text, /Repeated in 2 videos: "[^"]+"/);
  assert.equal(catchphraseMoreNote(5), "and 5 more repeated phrases.");
  assert.equal(catchphraseMoreNote(1), "and 1 more repeated phrase.");
  assert.equal(catchphraseMoreNoteVi(5), "và 5 cụm lặp khác.");
  assert.equal(catchphraseMoreNoteVi(1), "và 1 cụm lặp khác.");
});

test("a quiet channel with no catchphrase, and a channel with two distinct lines, stay unchanged", () => {
  const videos = Array.from({ length: 6 }, (_, index) => video(index + 1));
  const quiet = run(videos, { videos: videos.map((item) => ({ videoId: item.id, text: filler(item.id) })) });
  const quietMarkdown = renderBreakdownParts(quiet);
  assert.equal(quiet.notToCopy.some((line) => line.id.startsWith("catchphrase-")), false);
  assert.equal(quiet.catchphrasesLeftOut, undefined);
  assert.match(quietMarkdown, /No signature element found\./);
  assert.equal(quietMarkdown.includes("more repeated phrase"), false);

  const phraseA = "blue kettle whistles at noon";
  const phraseB = "cedar maple olive pine quartz";
  const few = run(videos, {
    videos: videos.map((item, index) => (index < 2 ? spoken(item.id, `${phraseA} ${filler(item.id, 8)} ${phraseB}`) : { videoId: item.id, text: filler(item.id) })),
  });
  const fewLines = few.notToCopy.filter((line) => line.id.startsWith("catchphrase-"));
  const fewMarkdown = renderBreakdownParts(few);
  assert.equal(fewLines.length, 2);
  assert.equal(few.catchphrasesLeftOut, undefined);
  assert.equal(fewMarkdown.includes("more repeated phrase"), false);
  assert.equal(fewMarkdown.includes(`"${phraseA}"`), true);
  assert.equal(fewMarkdown.includes(`"${phraseB}"`), true);
  assert.equal(JSON.stringify(few).includes(phraseA), true);
  assert.equal(JSON.stringify(few).includes(phraseB), true);
});

const htmlBlocks = (html: string) => {
  const enAt = html.indexOf('<div class="en" lang="en">');
  const viAt = html.indexOf('<div class="vi" lang="vi">');
  assert.ok(enAt >= 0 && viAt > enAt, "both language blocks");
  return { en: html.slice(enAt, viAt), vi: html.slice(viAt) };
};

const crowdedResult = () => {
  const videos = Array.from({ length: 6 }, (_, index) => video(index + 1));
  const long = Array.from({ length: 60 }, (_, index) => `span${String(index).padStart(2, "0")}`).join(" ");
  const distinct = Array.from({ length: 12 }, (_, index) => `alpha${index} bravo${index} charlie${index} delta${index} echo${index}`);
  const snapshot = snap(videos);
  const result = run(videos, {
    videos: videos.map((item, index) => (index < 2 ? spoken(item.id, [long, ...distinct].join(` ${filler(item.id, 8)} `)) : { videoId: item.id, text: filler(item.id) })),
  });
  return { videos, snapshot, result };
};

test("HTML in English and Vietnamese, and the chat summary, print the left-out catchphrase note", () => {
  const { snapshot, result } = crowdedResult();
  assert.equal(result.catchphrasesLeftOut, 5);
  const teardown = teardownChannel(snapshot);
  const report = buildReport(teardown, { transcriptBreakdown: true });
  const ideas = buildNextVideoIdeas(teardown, result, {});
  const html = renderHtml(report, { nextVideoIdeas: { ideas, breakdown: result } });
  const { en, vi } = htmlBlocks(html);
  const chat = renderChatSummary({
    report,
    breakdown: result,
    ideas,
    reportPath: "/tmp/unbox-fictional/report.html",
    cardPath: "/tmp/unbox-fictional/report-card.png",
  });

  assert.match(en, /and 5 more repeated phrases\./);
  assert.match(vi, /và 5 cụm lặp khác\./);
  assert.equal(vi.includes("and 5 more repeated phrases."), false);
  assert.match(chat, /and 10 more repeated phrases\./);
  assert.equal(chat.includes("and 5 more repeated phrases."), false);
  const long = Array.from({ length: 60 }, (_, index) => `span${String(index).padStart(2, "0")}`).join(" ");
  assert.equal(en.includes(long), false);
  assert.equal(vi.includes(long), false);
  assert.equal(chat.includes(long), false);
  assert.match(chat, /Repeated in 2 videos:/);
});

test("HTML and chat stay quiet when no catchphrase was left out", () => {
  const videos = Array.from({ length: 6 }, (_, index) => video(index + 1));
  const snapshot = snap(videos);
  const result = run(videos, { videos: videos.map((item) => ({ videoId: item.id, text: filler(item.id) })) });
  const teardown = teardownChannel(snapshot);
  const report = buildReport(teardown, { transcriptBreakdown: true });
  const ideas = buildNextVideoIdeas(teardown, result, {});
  const html = renderHtml(report, { nextVideoIdeas: { ideas, breakdown: result } });
  const { en, vi } = htmlBlocks(html);
  const chat = renderChatSummary({
    report,
    breakdown: result,
    ideas,
    reportPath: "/tmp/unbox-fictional/report.html",
    cardPath: "/tmp/unbox-fictional/report-card.png",
  });
  assert.equal(result.catchphrasesLeftOut, undefined);
  assert.equal(en.includes("more repeated phrase"), false);
  assert.equal(vi.includes("cụm lặp khác"), false);
  assert.equal(chat.includes("more repeated phrase"), false);
});

const catchphraseLine = (n: number): BreakdownLine => ({
  id: `catchphrase-${n}`,
  part: "not-to-copy",
  text: `Repeated in 2 videos: "amber lantern waits by noon". If your channel copies this, it will look like this line.`,
  seen: 2,
  of: 6,
  ofWhat: "readable videos",
  kind: "measured",
  evidence: [],
  quotes: [],
});

const chatBreakdown = (catchphrases: number, leftOut: number | undefined, extra: BreakdownLine[] = []): BreakdownResult => ({
  channelId: "UCfictional0000000000000",
  order: [],
  selected: 6,
  readable: 6,
  videos: [],
  patternsTried: 0,
  patternsShown: 0,
  keep: [],
  change: [],
  notToCopy: [...Array.from({ length: catchphrases }, (_, index) => catchphraseLine(index + 1)), ...extra],
  ...(leftOut !== undefined ? { catchphrasesLeftOut: leftOut } : {}),
  notMeasured: [],
  longFormTitles: [],
});

test("chat counts catchphrases hidden by its 3-line limit together with the cap", () => {
  const videos = Array.from({ length: 6 }, (_, index) => video(index + 1));
  const snapshot = snap(videos);
  const report = buildReport(teardownChannel(snapshot), { transcriptBreakdown: true });
  const series: BreakdownLine = {
    id: "series-1",
    part: "not-to-copy",
    text: "Amber lantern, seen in 3 of 6 videos.",
    seen: 3,
    of: 6,
    ofWhat: "selected videos",
    kind: "measured",
    evidence: [],
    quotes: [],
  };
  const crowded = renderChatSummary({
    report,
    breakdown: chatBreakdown(8, 5, [series]),
    ideas: { ideas: [], empty: "No idea with enough evidence." },
    reportPath: "/tmp/unbox-fictional/report.html",
    cardPath: "/tmp/unbox-fictional/report-card.png",
  });
  const leave = crowded.split("## What not to copy")[1]?.split("##")[0] ?? "";
  assert.match(leave, /and 10 more repeated phrases\./);
  assert.equal(leave.includes("and 5 more repeated phrases."), false);
  assert.equal((leave.match(/Repeated in 2 videos:/g) ?? []).length, 3);

  const few = renderChatSummary({
    report,
    breakdown: chatBreakdown(3, undefined),
    ideas: { ideas: [], empty: "No idea with enough evidence." },
    reportPath: "/tmp/unbox-fictional/report.html",
    cardPath: "/tmp/unbox-fictional/report-card.png",
  });
  assert.equal(few.includes("more repeated phrase"), false);
});

test("diff reads a saved breakdown that also stores catchphrasesLeftOut", () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-catchphrase-diff-"));
  const file = join(dir, "saved.json");
  writeFileSync(file, JSON.stringify({
    channelId: "UCfictional0000000000000",
    longFormTitles: [{ videoId: idOf(1), title: "Amber lantern anchor 1" }],
    catchphrasesLeftOut: 5,
    notToCopy: [],
  }));
  const checked = runDiffCommand({ titles: ["Notes on garden wax"], against: [file] });
  assert.equal(checked.status, 0, checked.stderr);
  assert.match(checked.stdout, /Checked against local breakdown files/);
});
