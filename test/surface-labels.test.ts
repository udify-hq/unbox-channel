// Fictional channels only. Every What drives views and Channel playbook line names the surface it repeats on.
import assert from "node:assert/strict";
import { test } from "node:test";
import { htmlWithLang } from "../extension/panel.ts";
import { buildReport } from "../src/report/build.ts";
import { renderChatSummary } from "../src/report/chat.ts";
import { renderHtml } from "../src/report/html.ts";
import { lineSurface, printedLine, surfaceBadge } from "../src/report/wording.ts";
import { buildBreakdown, renderBreakdownParts } from "../src/signals/breakdown.ts";
import { selectBreakdown } from "../src/signals/breakdown-selection.ts";
import { buildNextVideoIdeas } from "../src/signals/next-video-ideas.ts";
import { renderMarkdown, teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-01T00:00:00Z");
const TOP = new Set([10, 17, 24, 31, 38, 45]);
const wob = (j: number) => 1 + (((j * 37) % 11) - 5) / 100;

const EN_SURFACE = /^(Title|Thumbnail|Length|Topic|Transcript|Script|Cadence|Visual): /;
const VI_SURFACE = /^(Tiêu đề|Thumbnail|Thời lượng|Chủ đề|Kịch bản \/ Mở đầu|Lịch đăng|Hình ảnh): /;
const BARE = ["Question", "6 words or fewer", "Câu hỏi", "6 từ trở xuống", "Có chứa một số", "Có chứa con số"];

function traitChannel(): ChannelSnapshot {
  return {
    channel: { id: "UCfictionalSurface000001", title: "Fictional Surface Bench" },
    source: "youtube-data-api",
    fetchedAt: new Date(NOW).toISOString(),
    videos: Array.from({ length: 60 }, (_, i): Video => {
      const j = 59 - i;
      const top = TOP.has(j);
      return {
        id: `surf${String(j).padStart(7, "0")}`,
        title: top ? "How does the kettle hold?" : `Fictional video ${j} stays quiet on the bench`,
        durationSeconds: top ? 1_500 : 650 + (j % 5) * 10,
        views: Math.round((top ? 50_000 : 10_000) * wob(j)),
        publishedAt: new Date(NOW - (40 + 7 * i) * DAY).toISOString(),
      };
    }),
  };
}

function breakdownChannel(): ChannelSnapshot {
  return {
    channel: { id: "UCfictionalSurface000002", title: "Fictional Surface Breakdown", handle: "fictional-surface-breakdown" },
    source: "file",
    fetchedAt: new Date(NOW).toISOString(),
    videos: Array.from({ length: 8 }, (_, i): Video => {
      const j = 7 - i;
      const segments = [
        { startSeconds: 0, text: j >= 5 ? "Why does this kettle click before the water boils?" : "Hey everyone, welcome back to the bench." },
        { startSeconds: 8, text: "Today the repair starts with the part that failed first." },
        { startSeconds: 16, text: "By the end you will see which screw holds the cover." },
        { startSeconds: 40, text: "The bench lamp stays on while the solder cools." },
      ];
      return {
        id: `brkd${String(j).padStart(7, "0")}`,
        title: `Fixing the kettle ${j}`,
        durationSeconds: 480 + j * 30,
        views: j >= 5 ? 20_000 - j : 1_000 + j,
        publishedAt: new Date(NOW - (40 + 7 * i) * DAY).toISOString(),
        transcriptSegments: segments,
        transcript: segments.map((segment) => segment.text).join(" "),
        transcriptSource: "file",
      };
    }),
  };
}

const enOf = (html: string) => html.slice(html.indexOf('<div class="en"'), html.indexOf('<div class="vi"'));
const viOf = (html: string) => html.slice(html.indexOf('<div class="vi"'));
const decode = (text: string) => text.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

function section(html: string, id: string): string {
  const at = html.indexOf(`id="${id}"`);
  assert.ok(at >= 0, id);
  const next = html.indexOf('<details class="col ', at + 1);
  return html.slice(at, next < 0 ? undefined : next);
}

function cardTexts(block: string): string[] {
  return [...block.matchAll(/<span class="text">([^<]*)<\/span>/g)].map((match) => decode(match[1]!));
}

function assertSurfaced(texts: string[], surface: RegExp, where: string): void {
  assert.ok(texts.length > 0, `${where} has no lines`);
  for (const text of texts) {
    assert.match(text, surface, `${where}: ${text}`);
    assert.equal(BARE.includes(text), false, `${where} bare label: ${text}`);
  }
}

test("English and Vietnamese playbook and what-drives-views lines name the surface", () => {
  const teardown = teardownChannel(traitChannel(), { now: NOW });
  const report = buildReport(teardown);
  assert.ok(report.keep.some((line) => line.id === "trait:question"), report.keep.map((line) => line.id).join(", "));
  assert.ok(report.keep.some((line) => line.id === "trait:words-short"));
  assert.ok(report.keep.some((line) => line.id.startsWith("trait:topic:")));
  assert.ok(report.change.some((line) => line.id === "frame"));

  const html = renderHtml(report, { markdown: renderMarkdown(teardown) });
  const english = enOf(html);
  const vietnamese = viOf(html);
  const enKeep = cardTexts(section(english, "keep-en"));
  const enChange = cardTexts(section(english, "change-en"));
  const viKeep = cardTexts(section(vietnamese, "keep-vi"));
  const viChange = cardTexts(section(vietnamese, "change-vi"));

  assertSurfaced(enKeep, EN_SURFACE, "English what drives views");
  assertSurfaced(enChange, EN_SURFACE, "English channel playbook");
  assertSurfaced(viKeep, VI_SURFACE, "Vietnamese what drives views");
  assertSurfaced(viChange, VI_SURFACE, "Vietnamese channel playbook");

  assert.ok(enKeep.includes("Title: Question"), enKeep.join(" | "));
  assert.ok(enKeep.includes("Title: 6 words or fewer"), enKeep.join(" | "));
  assert.ok(enKeep.some((text) => text.startsWith("Topic: ")), enKeep.join(" | "));
  assert.ok(enChange.some((text) => text.startsWith('Title: Uses frame "')), enChange.join(" | "));
  assert.ok(viKeep.includes("Tiêu đề: Dạng câu hỏi"), viKeep.join(" | "));
  assert.ok(viKeep.includes("Tiêu đề: 6 từ trở xuống"), viKeep.join(" | "));
  assert.ok(viKeep.some((text) => text.startsWith("Chủ đề: ")), viKeep.join(" | "));
  assert.ok(viChange.some((text) => text.startsWith('Tiêu đề: Dùng khung "')), viChange.join(" | "));

  for (const block of [section(english, "keep-en"), section(english, "change-en"), section(vietnamese, "keep-vi"), section(vietnamese, "change-vi")]) {
    const cards = [...block.matchAll(/<details class="line"[\s\S]*?<\/details>/g)];
    assert.ok(cards.length > 0);
    for (const card of cards) assert.match(card[0], /<span class="surface">/);
  }

  assert.match(english, /Patterns this channel repeats across its titles, thumbnails, length, and topics\./);
  assert.match(vietnamese, /Các đặc điểm lặp lại đều đặn ở tiêu đề, thumbnail, thời lượng và chủ đề của kênh này\./);

  const extensionVi = viOf(htmlWithLang(html, "vi"));
  assertSurfaced(cardTexts(section(extensionVi, "keep-vi")), VI_SURFACE, "extension Vietnamese what drives views");
  assertSurfaced(cardTexts(section(extensionVi, "change-vi")), VI_SURFACE, "extension Vietnamese channel playbook");
});

test("breakdown Markdown and the chat summary name the surface on every playbook line", () => {
  const snapshot = breakdownChannel();
  const teardown = teardownChannel(snapshot, { now: NOW });
  const breakdown = buildBreakdown(snapshot, selectBreakdown(snapshot), {
    videos: snapshot.videos.map((video) => ({ videoId: video.id, segments: video.transcriptSegments ?? [] })),
  });
  const ideas = buildNextVideoIdeas(teardown, breakdown, {});
  const markdown = renderBreakdownParts(breakdown);
  const chat = renderChatSummary({
    report: buildReport(teardown, { transcriptBreakdown: true }),
    breakdown,
    ideas,
    reportPath: "/tmp/fictional-surface.html",
    cardPath: "/tmp/fictional-surface-card.png",
  });

  const bullets = (text: string, heading: string) => {
    const at = text.indexOf(heading);
    assert.ok(at >= 0, heading);
    const rest = text.slice(at + heading.length);
    const end = rest.search(/\n## /);
    return [...(end < 0 ? rest : rest.slice(0, end)).matchAll(/^- (.+)$/gm)].map((match) => match[1]!);
  };

  const markdownLines = [...bullets(markdown, "## What drives views"), ...bullets(markdown, "## Channel playbook")];
  const chatLines = [...bullets(chat, "## What drives views"), ...bullets(chat, "## Channel playbook")];
  assertSurfaced(markdownLines, EN_SURFACE, "breakdown Markdown");
  assertSurfaced(chatLines, EN_SURFACE, "chat summary");

  const html = renderHtml(buildReport(teardown), { nextVideoIdeas: { ideas, breakdown } });
  assertSurfaced(cardTexts(section(enOf(html), "change-en")), EN_SURFACE, "breakdown English playbook");
  assertSurfaced(cardTexts(section(viOf(html), "change-vi")), VI_SURFACE, "breakdown Vietnamese playbook");
});

test("an unmapped line id is not labelled as a transcript pattern", () => {
  assert.equal(lineSurface("keep:opens-with-a-question"), "script");
  assert.equal(lineSurface("catchphrase-1"), "script");
  assert.equal(lineSurface("script-skeleton-1"), "script");
  assert.equal(lineSurface("premise-1"), "script");
  assert.equal(lineSurface("reads-out"), "script");
  assert.equal(lineSurface("series-1", "readable videos"), "script");
  assert.equal(lineSurface("series-1", "titles"), "title");
  assert.equal(lineSurface("mystery-line"), undefined);
  assert.equal(printedLine("mystery-line", "A pattern with no known surface", "en"), "A pattern with no known surface");
  assert.equal(printedLine("mystery-line", "A pattern with no known surface", "vi"), "A pattern with no known surface");
  assert.equal(surfaceBadge("mystery-line", "en"), "");
  assert.equal(printedLine("keep:opens-with-a-question", "Opens with a question", "en"), "Transcript: Opens with a question");
  assert.doesNotMatch(printedLine("mystery-line", "A pattern with no known surface", "en"), /Transcript:/);
});

test("a channel with no repeated trait stays quiet", () => {
  const snapshot: ChannelSnapshot = {
    channel: { id: "UCfictionalSurfaceQuiet1", title: "Fictional Quiet Bench" },
    source: "file",
    fetchedAt: new Date(NOW).toISOString(),
    videos: Array.from({ length: 8 }, (_, i): Video => ({
      id: `quiet${String(i).padStart(6, "0")}`,
      title: `Quiet bench note ${i}`,
      durationSeconds: 600,
      views: 1_000 + i,
      publishedAt: new Date(NOW - (40 + 7 * i) * DAY).toISOString(),
    })),
  };
  const report = buildReport(teardownChannel(snapshot, { now: NOW }));
  assert.equal(report.keep.length, 0);
  assert.equal(report.change.length, 0);
  const html = renderHtml(report);
  assert.match(enOf(html), /No clear pattern among top videos yet\./);
  assert.match(enOf(html), /No playbook pattern yet\./);
  // Both sections are hidden, so no card can show; About gives the reasons above.
  assert.equal(enOf(html).includes('id="keep-en"'), false);
  assert.equal(enOf(html).includes('id="change-en"'), false);
});
