// Channels and videos are invented. No real channel, video, title or transcript is used.
// Issue #202. Maintainer-approved 2026-12-19 reverse-engineering layout.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { runBreakdownCommand } from "../src/breakdown-run.ts";
import { buildReport } from "../src/report/build.ts";
import { buildCard, cardText } from "../src/report/card.ts";
import { renderChatSummary } from "../src/report/chat.ts";
import { renderHtml } from "../src/report/html.ts";
import { buildBreakdown, renderBreakdownParts, type BreakdownLine, type BreakdownResult } from "../src/signals/breakdown.ts";
import { selectBreakdown } from "../src/signals/breakdown-selection.ts";
import { buildNextVideoIdeas, renderNextVideoIdeas } from "../src/signals/next-video-ideas.ts";
import { renderMarkdown, teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const NOW = Date.parse("2026-06-01T00:00:00.000Z");
const BANNED = /\b(clone|viral score|safe|guaranteed|secret|formula)\b|copy what works|makes a video|this will get views/i;
const POLICE = /What not to copy|What to avoid copying|don't copy|do not copy|avoid copying|Stand apart|Change to stand apart|If your channel copies this|Nothing here you'd need to avoid|Điều nên tránh|Không được chép|Đừng dùng lại|không nên bắt chước/i;
const PLACEHOLDER = "Direction: an agent writes this sentence. This command does not.";
const FOOTER_EN = "For studying channel structure and optimizing your own original videos.";
const FOOTER_VI = "Dùng để tham khảo cấu trúc kênh và tối ưu nội dung gốc của bạn.";
const PHRASE = "blue kettle whistles at noon";

const video = (n: number): Video => ({
  id: `fict${String(n).padStart(7, "0")}`,
  title: `Fictional tape ${n}`,
  durationSeconds: 600,
  views: 10_000 - n * 10,
  publishedAt: "2026-05-01T00:00:00.000Z",
});

const snapshotOf = (count: number, title = "Fictional Bench"): ChannelSnapshot => ({
  channel: { id: "UCfictionalReverse000001", title },
  source: "file",
  fetchedAt: "2026-06-01T00:00:00.000Z",
  videos: Array.from({ length: count }, (_, index) => video(index + 1)),
});

const blocks = (html: string) => {
  const enAt = html.indexOf('<div class="en" lang="en">');
  const viAt = html.indexOf('<div class="vi" lang="vi">');
  assert.ok(enAt >= 0 && viAt > enAt, "both language blocks");
  return { en: html.slice(enAt, viAt), vi: html.slice(viAt) };
};

function leaveLine(id: string, text: string): BreakdownLine {
  return {
    id,
    part: "not-to-copy",
    text,
    seen: 2,
    of: 10,
    ofWhat: "readable videos",
    kind: "measured",
    evidence: [video(1), video(2)].map((item) => ({ videoId: item.id, title: item.title })),
    quotes: [],
  };
}

function changeLine(id: string, text: string): BreakdownLine {
  return {
    id,
    part: "change",
    text,
    seen: 6,
    of: 10,
    ofWhat: "titles",
    kind: "measured",
    evidence: [],
    quotes: [],
  };
}

function keepLine(): BreakdownLine {
  return {
    id: "keep:questionEarly",
    part: "keep",
    text: "Main question early, seen in 8 of 10 readable videos",
    seen: 8,
    of: 10,
    ofWhat: "readable videos",
    kind: "judgment",
    evidence: [video(1), video(2)].map((item) => ({ videoId: item.id, title: item.title })),
    quotes: [],
    recurrence: "high",
    provisional: true,
  };
}

function breakdownOf(over: Partial<BreakdownResult> = {}): BreakdownResult {
  return {
    channelId: "UCfictionalReverse000001",
    order: [],
    selected: 10,
    readable: 10,
    videos: [],
    patternsTried: 1,
    patternsShown: 1,
    keep: [keepLine()],
    change: [changeLine("title-frame", 'Title frame "how to [verb]", seen in 6 of 10 titles.')],
    notToCopy: [leaveLine("catchphrase-1", `Repeated in 2 videos: "${PHRASE}".`)],
    notMeasured: [],
    longFormTitles: [],
    ...over,
  };
}

test("HTML uses the three reverse-engineering blocks and hides copy-policing labels", () => {
  const snapshot = snapshotOf(12);
  const teardown = teardownChannel(snapshot, { now: NOW });
  const breakdown = breakdownOf();
  const ideas = buildNextVideoIdeas(teardown, breakdown, { hookFlags: ["questionEarly"] });
  const html = renderHtml(buildReport(teardown, { transcriptBreakdown: true, keep: [], change: [] }), {
    markdown: renderMarkdown(teardown),
    nextVideoIdeas: { ideas, breakdown },
  });
  const { en, vi } = blocks(html);
  assert.match(en, /What drives views/);
  assert.match(en, /Channel playbook/);
  assert.match(en, /Next video patterns/);
  assert.match(vi, /Công thức kéo view/);
  assert.match(vi, /Khuôn mẫu &amp; dấu ấn kênh|Khuôn mẫu & dấu ấn kênh/);
  assert.match(vi, /Mẫu cho video tiếp theo/);
  assert.match(en, new RegExp(FOOTER_EN.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.match(vi, new RegExp(FOOTER_VI.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.doesNotMatch(en, POLICE);
  assert.doesNotMatch(vi, POLICE);
  assert.doesNotMatch(en, /What works here|Try next/);
  assert.equal(en.includes(PLACEHOLDER), false);
  assert.equal(en.includes("keep:questionEarly"), false);
  assert.equal(en.includes("catchphrase-1"), false);
  assert.match(en, /Main question early/);
  assert.match(en, new RegExp(PHRASE));
  assert.doesNotMatch(en, BANNED);
  assert.doesNotMatch(vi, BANNED);
});

test("sections and line evidence start open; Evidence, the full Data table, prompts and the menu start closed", () => {
  const teardown = teardownChannel(snapshotOf(12), { now: NOW });
  const html = renderHtml(buildReport(teardown), { markdown: renderMarkdown(teardown) });
  const tags = html.match(/<details\b[^>]*>/g) ?? [];
  assert.ok(tags.length > 0, "report has details");
  // Spec 2026-12-21-report-one-fact-once: these four start closed, everything else starts open.
  const closed = /class="(?:evidence-block|data|report-menu)"|^<details>$/;
  for (const tag of tags) {
    if (closed.test(tag)) assert.doesNotMatch(tag, /\sopen(?:\s|>)/);
    else assert.match(tag, /\sopen(?:\s|>)/);
  }
  assert.equal(html.includes('<details class="line">'), false);
  assert.match(html, /<details class="evidence-block">/);
});

test("the extension panel Download menu starts closed", () => {
  const panel = readFileSync(new URL("../extension/panel.html", import.meta.url), "utf8");
  assert.match(panel, /<details id="download">/);
  assert.doesNotMatch(panel, /<details id="download"[^>]*\sopen(?:\s|>|=)/);
});

test("Markdown breakdown uses the three blocks, hides ids, and opens with a summary", async () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-reverse-"));
  const previous = process.env.UNBOX_CACHE_DIR;
  process.env.UNBOX_CACHE_DIR = dir;
  try {
    const snapshot = snapshotOf(12);
    const values = Object.fromEntries(snapshot.videos.map((item, index) => [item.id, index < 8]));
    const words = `${PHRASE} one two three four five six seven eight nine ten eleven twelve thirteen fourteen`;
    const run = await runBreakdownCommand({
      files: [],
      refs: [],
      drop: [],
      add: [],
      confirm: false,
      snapshot,
      keepFlags: [{ name: "questionEarly", text: "Main question early", kind: "judgment", hook: true, values }],
      fetchTranscript: async (item) => ({ kind: "text", text: item.id.endsWith("1") || item.id.endsWith("2") ? `${words} seventeen eighteen nineteen twenty` : "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty" }),
      imageFetcher: null,
      fetcher: async () => {
        throw new Error("page");
      },
    });
    assert.equal(run.status, 0, run.stderr);
    const summaryAt = run.stdout.indexOf("## Summary");
    const teardownAt = run.stdout.indexOf("# Channel teardown:");
    const nextAt = run.stdout.indexOf("## Your next video");
    const drivesAt = run.stdout.indexOf("## What drives views");
    assert.ok(summaryAt >= 0 && teardownAt > summaryAt);
    const opening = run.stdout.slice(summaryAt, teardownAt);
    const bullets = opening.split("\n").filter((line) => line.startsWith("- "));
    assert.ok(bullets.length >= 3 && bullets.length <= 5, `summary had ${bullets.length} bullets`);
    assert.ok(nextAt >= 0 && drivesAt > nextAt);
    assert.match(run.stdout, /## Channel playbook/);
    assert.match(run.stdout, /## Next video ideas/);
    assert.doesNotMatch(run.stdout, /## Keep\b|## Change to stand apart|## What not to copy/);
    assert.doesNotMatch(run.stdout, POLICE);
    assert.equal(run.stdout.includes(PLACEHOLDER), false);
    assert.doesNotMatch(run.stdout, /^### (?:topic:|title:|hook:|keep:)/m);
    assert.match(run.stdout, /Pattern(?: in the stronger videos)?: /);
    assert.doesNotMatch(run.stdout, BANNED);

    const crowded = breakdownOf({
      notToCopy: Array.from({ length: 6 }, (_, index) => leaveLine(`catchphrase-${index + 1}`, `Repeated in 2 videos: "blue kettle phrase ${index + 1}".`)),
    });
    const ideas = renderNextVideoIdeas(buildNextVideoIdeas(teardownChannel(snapshot, { now: NOW }), crowded, { hookFlags: ["questionEarly"] }), crowded);
    for (const block of ideas.split(/^### /m).slice(1)) {
      const support = block.split("\n").filter((line) => line.startsWith("- "));
      assert.ok(support.length <= 3, `idea printed ${support.length} supporting bullets`);
    }
    assert.equal(ideas.includes("catchphrase-1"), false);
    assert.equal(ideas.includes("Stand apart"), false);
  } finally {
    if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
    else process.env.UNBOX_CACHE_DIR = previous;
  }
});

test("chat summary and share card use the new block names", () => {
  const teardown = teardownChannel(snapshotOf(12), { now: NOW });
  const report = buildReport(teardown, { transcriptBreakdown: true });
  const breakdown = breakdownOf();
  const ideas = buildNextVideoIdeas(teardown, breakdown, { hookFlags: ["questionEarly"] });
  const chat = renderChatSummary({
    report,
    breakdown,
    ideas,
    reportPath: "/tmp/unbox-fictional/report.html",
    cardPath: "/tmp/unbox-fictional/report-card.png",
  });
  assert.match(chat, /## What drives views/);
  assert.match(chat, /## Channel playbook/);
  assert.match(chat, /## Next video ideas/);
  assert.doesNotMatch(chat, /## Keep\b|## What not to copy|## Change\b/);
  assert.doesNotMatch(chat, POLICE);
  assert.equal(chat.includes(PLACEHOLDER), false);
  const card = cardText(buildCard(report));
  assert.match(card, /What drives views:/);
  assert.doesNotMatch(card, /Change to stand apart|^Keep:/m);
});

test("quiet: a few-video channel stays truthful and does not invent a direction", async () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-reverse-few-"));
  const previous = process.env.UNBOX_CACHE_DIR;
  process.env.UNBOX_CACHE_DIR = dir;
  try {
    const snapshot = snapshotOf(3, "Fictional few");
    const run = await runBreakdownCommand({
      files: [],
      refs: [],
      drop: [],
      add: [],
      confirm: false,
      snapshot,
      fetchTranscript: async () => ({ kind: "text", text: "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen" }),
      imageFetcher: null,
      fetcher: async () => {
        throw new Error("page");
      },
    });
    assert.equal(run.status, 0, run.stderr);
    assert.ok(run.stdout.indexOf("## Summary") >= 0);
    assert.ok(run.stdout.indexOf("# Channel teardown:") > run.stdout.indexOf("## Summary"));
    assert.match(run.stdout, /## Your next video/);
    assert.equal(run.stdout.includes(PLACEHOLDER), false);
    assert.match(run.stdout, /No idea with enough evidence|Not enough long-form videos/);
    assert.doesNotMatch(run.stdout, POLICE);
    assert.doesNotMatch(run.stdout, BANNED);

    const confirmed = await runBreakdownCommand({
      files: [],
      refs: [],
      drop: [],
      add: [],
      confirm: true,
      snapshot: snapshotOf(12),
      fetchTranscript: async () => ({ kind: "text", text: "unused" }),
      imageFetcher: null,
      fetcher: async () => {
        throw new Error("page");
      },
    });
    assert.equal(confirmed.status, 0, confirmed.stderr);
    assert.ok(confirmed.stdout.indexOf("## Summary") >= 0);
    assert.equal(confirmed.stdout.includes("## Your next video"), false);
    assert.equal(confirmed.stdout.includes("## What drives views"), false);
  } finally {
    if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
    else process.env.UNBOX_CACHE_DIR = previous;
  }
});

test("a real breakdown still stores the catchphrase and the internal idea id", () => {
  const snapshot = snapshotOf(6);
  const selection = selectBreakdown(snapshot, NOW);
  const inputs = snapshot.videos.map((item, index) =>
    index < 2
      ? { videoId: item.id, segments: [{ startSeconds: 12, text: `${PHRASE} ${Array.from({ length: 16 }, (_, n) => `${item.id}w${n}`).join(" ")}` }] }
      : { videoId: item.id, text: Array.from({ length: 20 }, (_, n) => `${item.id}w${n}`).join(" ") },
  );
  const result = buildBreakdown(snapshot, selection, { videos: inputs });
  const line = result.notToCopy.find((item) => item.id === "catchphrase-1");
  assert.ok(line);
  assert.equal(line.text.includes(PHRASE), true);
  assert.equal(line.text.includes("If your channel copies this"), false);
  const markdown = renderBreakdownParts(result);
  assert.match(markdown, /## Channel playbook/);
  assert.equal(markdown.includes(PHRASE), true);
  assert.doesNotMatch(markdown, POLICE);
});
