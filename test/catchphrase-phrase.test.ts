// Channels and videos are invented. No real channel, video, title or transcript is used.
// Issue #201. The 5-word match is printed so a creator can tell which repeated line it is.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { runBreakdownCommand } from "../src/breakdown-run.ts";
import { EXPLAIN } from "../src/explain.ts";
import { buildReport } from "../src/report/build.ts";
import { renderChatSummary } from "../src/report/chat.ts";
import { renderHtml } from "../src/report/html.ts";
import { buildBreakdown, renderBreakdownParts, type BreakdownInput, type BreakdownResult, type BreakdownVideoInput } from "../src/signals/breakdown.ts";
import type { BreakdownSelection, BreakdownVideo } from "../src/signals/breakdown-selection.ts";
import { buildNextVideoIdeas, renderNextVideoIdeas } from "../src/signals/next-video-ideas.ts";
import { teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const NOW = Date.parse("2026-06-01T00:00:00.000Z");
const PHRASE = "blue kettle whistles at noon";
const LONGER = `${PHRASE} beside the quiet shop`;
const BANNED = /\b(clone|viral score|viral|safe|guaranteed|secret|formula|what works)\b|makes a video|penalis|penaliz|breaks a rule/i;
const EN_LINE = `Repeated in 2 videos: "${PHRASE}". If your channel copies this, it will look like this line.`;
const VI_LINE = `Lặp lại trong 2 video: "${PHRASE}". Nếu kênh của bạn chép dòng này, nó sẽ trông giống dòng này.`;

const idOf = (n: number) => `fict${String(n).padStart(7, "0")}`;
const filler = (id: string, count = 20) => Array.from({ length: count }, (_, index) => `${id}w${index}`).join(" ");
const spoken = (id: string, prefix: string) => `${prefix} ${filler(id, 15)}`;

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

const htmlBlocks = (html: string) => {
  const enAt = html.indexOf('<div class="en" lang="en">');
  const viAt = html.indexOf('<div class="vi" lang="vi">');
  assert.ok(enAt >= 0 && viAt > enAt, "both language blocks");
  return { en: html.slice(enAt, viAt), vi: html.slice(viAt) };
};

function sharedPhrase(): { videos: Video[]; result: BreakdownResult; inputs: BreakdownVideoInput[]; keepFlags: { name: string; text: string; kind: "measured"; values: Record<string, boolean> }[] } {
  const videos = Array.from({ length: 6 }, (_, index) => video(index + 1));
  const inputs: BreakdownVideoInput[] = videos.map((item, index) =>
    index < 2 ? { videoId: item.id, segments: [{ startSeconds: index === 0 ? 12 : 40, text: spoken(item.id, PHRASE) }] } : { videoId: item.id, text: filler(item.id) },
  );
  const keepFlags = [{ name: "questionEarly", text: "Main question early", kind: "measured" as const, values: Object.fromEntries(videos.map((item) => [item.id, true])) }];
  return { videos, result: run(videos, { videos: inputs, keepFlags }), inputs, keepFlags };
}

async function withCache<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "unbox-phrase-"));
  const previous = process.env.UNBOX_CACHE_DIR;
  process.env.UNBOX_CACHE_DIR = dir;
  try {
    return await fn(dir);
  } finally {
    if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
    else process.env.UNBOX_CACHE_DIR = previous;
  }
}

test("Markdown, HTML in English and Vietnamese, chat, and Next video ideas print the 5-word phrase", () => {
  const { videos, result, keepFlags } = sharedPhrase();
  const line = result.notToCopy.find((item) => item.id === "catchphrase-1");
  assert.ok(line);
  assert.equal(line.text, EN_LINE);
  assert.deepEqual(line.quotes, []);
  assert.equal(line.id.includes("kettle"), false);

  const markdown = renderBreakdownParts(result);
  assert.equal(markdown.includes(EN_LINE), true);
  assert.equal(markdown.includes(LONGER), false);
  assert.doesNotMatch(markdown, BANNED);
  assert.doesNotMatch(markdown, /makes a video|predict|revenue/);

  const snapshot = snap(videos);
  const teardown = teardownChannel(snapshot);
  const report = buildReport(teardown, { transcriptBreakdown: true });
  const ideas = buildNextVideoIdeas(teardown, result, { hookFlags: keepFlags.map((flag) => flag.name) });
  const ideasMarkdown = renderNextVideoIdeas(ideas, result);
  assert.ok(ideas.ideas.length > 0);
  assert.equal(ideasMarkdown.includes(EN_LINE), true);
  assert.equal(ideasMarkdown.includes(LONGER), false);
  assert.equal(ideasMarkdown.includes(`${idOf(1)}w0`), false);

  const html = renderHtml(report, { markdown, nextVideoIdeas: { ideas, breakdown: result } });
  const { en, vi } = htmlBlocks(html);
  assert.equal(en.includes(PHRASE), true);
  assert.equal(en.includes("Repeated in 2 videos:"), true);
  assert.equal(en.includes(LONGER), false);
  assert.equal(vi.includes(PHRASE), true);
  assert.equal(vi.includes(VI_LINE.replaceAll('"', "&quot;")), true);
  assert.equal(vi.includes("Repeated in 2 videos:"), false);
  assert.equal(vi.includes(LONGER), false);
  assert.doesNotMatch(en.slice(en.indexOf("Next video ideas")), BANNED);
  assert.doesNotMatch(vi.slice(vi.indexOf("Ý tưởng video tiếp theo")), BANNED);

  const chat = renderChatSummary({
    report,
    breakdown: result,
    ideas,
    reportPath: "/tmp/unbox-fictional/report.html",
    cardPath: "/tmp/unbox-fictional/report-card.png",
  });
  assert.equal(chat.includes(EN_LINE), true);
  assert.equal(chat.includes(LONGER), false);
  assert.doesNotMatch(chat, BANNED);
});

test("saved breakdown JSON carries the 5-word match and not a longer transcript excerpt", async () => {
  const { videos, result, inputs, keepFlags } = sharedPhrase();
  const body = JSON.stringify(result);
  assert.equal(body.includes(PHRASE), true);
  assert.equal(body.includes(LONGER), false);
  assert.equal(body.includes(spoken(idOf(1), PHRASE)), false);
  assert.equal(body.includes(`${idOf(1)}w0`), false);
  assert.equal(body.includes(`${idOf(2)}w0`), false);
  for (const line of [...result.keep, ...result.change, ...result.notToCopy]) assert.deepEqual(line.quotes, []);

  await withCache(async (dir) => {
    const runResult = await runBreakdownCommand({
      files: [],
      refs: [],
      drop: [],
      add: [],
      confirm: false,
      snapshot: snap(videos),
      now: NOW,
      keepFlags,
      fetchTranscript: async (item) => {
        const input = inputs.find((entry) => entry.videoId === item.id);
        if (input && "segments" in input) return { kind: "segments", segments: input.segments };
        if (input && "text" in input) return { kind: "text", text: input.text };
        return { kind: "status", status: "no captions" };
      },
      imageFetcher: null,
    });
    assert.equal(runResult.status, 0, runResult.stderr);
    assert.equal(runResult.stdout.includes(EN_LINE), true);
    assert.equal(runResult.stdout.includes(LONGER), false);
    const saved = readFileSync(join(dir, "breakdowns", "UCfictional0000000000000.json"), "utf8");
    assert.equal(saved.includes(PHRASE), true);
    assert.equal(saved.includes(LONGER), false);
    assert.equal(saved.includes(spoken(idOf(1), PHRASE)), false);
    assert.equal(saved.includes(`${idOf(1)}w0`), false);
    const parsed = JSON.parse(saved) as BreakdownResult;
    assert.equal("transcript" in parsed, false);
    assert.equal("segments" in parsed, false);
    const reportLine = runResult.stderr.split("\n").find((line) => line.startsWith("Report: "));
    assert.ok(reportLine);
    const html = readFileSync(reportLine.slice("Report: ".length), "utf8");
    const { en, vi } = htmlBlocks(html);
    assert.equal(en.includes(PHRASE), true);
    assert.equal(vi.includes(PHRASE), true);
    assert.equal(html.includes(LONGER), false);
  });
});

test("a quiet channel with no repeated 5-word phrase stays unchanged", () => {
  const videos = Array.from({ length: 6 }, (_, index) => video(index + 1));
  const result = run(videos, { videos: videos.map((item) => ({ videoId: item.id, text: filler(item.id) })) });
  const markdown = renderBreakdownParts(result);
  assert.equal(result.notToCopy.some((line) => line.id.startsWith("catchphrase-")), false);
  assert.match(markdown, /No signature element found\./);
  assert.equal(markdown.includes("Repeated in"), false);
  assert.equal(markdown.includes(PHRASE), false);

  const snapshot = snap(videos);
  const teardown = teardownChannel(snapshot);
  const report = buildReport(teardown, { transcriptBreakdown: true });
  const ideas = buildNextVideoIdeas(teardown, result, {});
  const html = renderHtml(report, { markdown, nextVideoIdeas: { ideas, breakdown: result } });
  const { en, vi } = htmlBlocks(html);
  const chat = renderChatSummary({
    report,
    breakdown: result,
    ideas,
    reportPath: "/tmp/unbox-fictional/report.html",
    cardPath: "/tmp/unbox-fictional/report-card.png",
  });
  assert.equal(en.includes("Repeated in"), false);
  assert.equal(vi.includes("Lặp lại trong"), false);
  assert.equal(chat.includes("Repeated in"), false);
  assert.equal(renderNextVideoIdeas(ideas, result).includes("Repeated in"), false);
});

test("explain says the 5-word match is printed to identify the repeated line", () => {
  assert.match(EXPLAIN.breakdown, /5-word/);
  assert.match(EXPLAIN.breakdown, /printed/);
  assert.doesNotMatch(EXPLAIN.breakdown, /are not printed/);
  assert.match(EXPLAIN.breakdown, /not a line to reuse/);
});
