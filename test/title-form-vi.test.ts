// Channels and titles are invented. No real channel is named.
// Issue #181. English labels stay on the teardown and in Markdown. Vietnamese HTML uses the glossary.
import assert from "node:assert/strict";
import { test } from "node:test";
import { htmlWithLang } from "../extension/panel.ts";
import { TITLE_FRAMES } from "../src/config.ts";
import { buildReport } from "../src/report/build.ts";
import { renderHtml } from "../src/report/html.ts";
import { LINE_LABEL } from "../src/report/wording.ts";
import { teardownChannel, renderMarkdown } from "../src/teardown.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const NOW = Date.parse("2026-12-01T00:00:00Z");
const DAY = 86_400_000;

const ENGLISH_TITLE_FORMS = [
  `${TITLE_FRAMES.shortWords} words or fewer`,
  `${TITLE_FRAMES.longWords} words or more`,
  "Contains a number",
  "Question",
  'Addresses the viewer ("you")',
  "Contains a capitalized word",
  "Contains brackets",
  "Contains colon or dash separator",
] as const;

function channel(title: string, n = 8): ChannelSnapshot {
  return {
    channel: { id: "UCfictionalTitleFormsVi1", title: "Fictional Bench" },
    source: "youtube-data-api",
    fetchedAt: new Date(NOW).toISOString(),
    videos: Array.from({ length: n }, (_, i): Video => ({
      id: `fict${String(i).padStart(7, "0")}`,
      title,
      durationSeconds: 600,
      views: 1_000 + i,
      publishedAt: new Date(NOW - (40 + 7 * i) * DAY).toISOString(),
    })),
  };
}

function opened(title: string) {
  const teardown = teardownChannel(channel(title), { now: NOW });
  const report = buildReport(teardown);
  const row = (report.fewVideo ?? []).find((item) => item.en.startsWith("Title style:"));
  assert.ok(row, (report.fewVideo ?? []).map((item) => item.en).join("\n"));
  return { teardown, report, row };
}

function viSlice(html: string): string {
  const at = html.indexOf('<div class="vi"');
  assert.ok(at >= 0);
  return html.slice(at).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}

test("Vietnamese title-form labels match the report glossary, and English labels stay put", () => {
  const cases: { title: string; id: keyof typeof LINE_LABEL; english: string }[] = [
    { title: "the amber notes", id: "words-short", english: `${TITLE_FRAMES.shortWords} words or fewer` },
    { title: "the amber basin holds a steady quiet morning light today now", id: "words-long", english: `${TITLE_FRAMES.longWords} words or more` },
    { title: "the amber basin holds 3 steady pieces", id: "number", english: "Contains a number" },
    { title: "how does the amber basin really hold", id: "question", english: "Question" },
    { title: "your amber basin really holds steady now", id: "you", english: 'Addresses the viewer ("you")' },
    { title: "the AMBER basin really holds steady now", id: "caps-word", english: "Contains a capitalized word" },
    { title: "the amber basin really holds (north) today", id: "brackets", english: "Contains brackets" },
    { title: "the amber basin: a steady hold today", id: "colon-or-dash", english: "Contains colon or dash separator" },
  ];
  for (const row of cases) {
    const openedRow = opened(row.title);
    const trait = openedRow.teardown.titleForms.traits.find((item) => item.seen > 0);
    assert.equal(trait?.id, row.id, row.title);
    assert.equal(trait?.label, row.english);
    assert.equal(openedRow.row.en, `Title style: ${row.english}, in 8 of 8 titles.`);
    assert.equal(openedRow.row.vi, `Kiểu tiêu đề "${LINE_LABEL[row.id]}" có ở 8 trên 8 tiêu đề.`);
    assert.equal(openedRow.row.vi.includes(row.english), false);
    assert.match(renderMarkdown(openedRow.teardown), new RegExp(row.english.replace(/[()]/g, "\\$&")));
  }
});

test("the Vietnamese report and the extension VI view do not print English title-form labels", () => {
  const titles = [
    "the amber notes",
    "the amber basin holds a steady quiet morning light today now",
    "the amber basin holds 3 steady pieces",
    "how does the amber basin really hold",
    "your amber basin really holds steady now",
    "the AMBER basin really holds steady now",
    "the amber basin really holds (north) today",
    "the amber basin: a steady hold today",
  ];
  // The short title repeats most, so the summary names it: a title style is named only when it is the most common one and repeats.
  const doubled = [...titles.flatMap((title) => [title, title]), titles[0]!, titles[0]!];
  const teardown = teardownChannel(
    {
      ...channel(doubled[0]!, doubled.length),
      videos: doubled.map((title, i) => ({ ...channel(title, 1).videos[0]!, id: `fict${String(i).padStart(7, "0")}`, title, views: 1_000 + i, publishedAt: new Date(NOW - (40 + 7 * i) * DAY).toISOString() })),
    },
    { now: NOW },
  );
  const shown = htmlWithLang(renderHtml(buildReport(teardown)), "vi");
  assert.match(shown, /id="lang-vi" checked/);
  const vi = viSlice(shown);
  assert.match(vi, /<h2>Kênh này<\/h2>/);
  assert.match(vi, /Tiêu đề: 6 từ trở xuống/);
  assert.match(vi, /Tiêu đề: 11 từ trở lên/);
  assert.match(vi, /Tiêu đề: Có chứa con số/);
  assert.match(vi, /Tiêu đề: Dạng câu hỏi/);
  assert.match(vi, /Tiêu đề: Gọi thẳng người xem \("you"\)/);
  assert.match(vi, /Tiêu đề: Có từ viết hoa/);
  assert.match(vi, /Tiêu đề: Có ngoặc/);
  assert.match(vi, /Tiêu đề: Dấu hai chấm hoặc gạch ngang/);
  for (const label of ENGLISH_TITLE_FORMS) assert.equal(vi.includes(label), false, label);
  const en = shown.slice(0, shown.indexOf('<div class="vi"'));
  assert.match(en, /6 words or fewer/);
  assert.equal(en.includes("Những gì đã thấy được"), false);
});
