// Channels, titles and ids are invented. No real channel or video is named.
// Spec: design/specs/2026-12-16-html-next-video-ideas.md
// Decisions: 1A, 2A, 3A, 4A, 5A, 6B, 7A, 8A. #142 stays out of src/breakdown-run.ts until this merges.
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { runBreakdownCommand } from "../src/breakdown-run.ts";
import { buildCard, cardText } from "../src/report/card.ts";
import { buildReport } from "../src/report/build.ts";
import { renderHtml } from "../src/report/html.ts";
import { saveReport } from "../src/report/save.ts";
import type { BreakdownLine, BreakdownResult } from "../src/signals/breakdown.ts";
import { renderNextVideoIdeas, type NextVideoIdea, type NextVideoIdeas } from "../src/signals/next-video-ideas.ts";
import { teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-01T00:00:00Z");
const BANNED = /\b(clone|viral score|safe|guaranteed|secret|formula)\b|copy what works|\bmakes\b|this will get views/i;
const EMPTY = "No idea with enough evidence. No topic or title trait is more common among top videos, and no keep line has recurrence medium or high. More channels, or the same breakdown with --more 10, would add evidence.";
const INTRO = "Ideas come from what this channel already does. They are directions, not titles.";
const DIRECTION = "Pattern in the stronger videos:";
const CHANGE_TEXT = 'Title frame "how to [verb]", seen in 6 of 10 titles.';
const ASIDE_TEXT = "Whistle, seen in 7 of 10 readable videos.";
const TOPIC_LINE = "kettle · bench, seen in 4 of 6 top videos vs 1 of 12 others. Unbox estimate · not YouTube data (provisional)";
const HOOK_LINE = "Main question early, seen in 8 of 10 readable videos (provisional)";

const channel = (): ChannelSnapshot => ({
  channel: { id: "UCfictionalIdeasHtml0001", title: "Fictional Kettle" },
  source: "youtube-data-api",
  fetchedAt: new Date(NOW).toISOString(),
  videos: Array.from({ length: 12 }, (_, i): Video => ({
    id: `fict${String(i).padStart(7, "0")}`,
    title: `Fictional tape ${i}`,
    durationSeconds: 700,
    views: 1_000 + i * 10,
    publishedAt: new Date(NOW - (40 + 7 * i) * DAY).toISOString(),
  })),
});

const line = (id: string, part: "change" | "not-to-copy", text: string): BreakdownLine => ({
  id,
  part,
  text,
  seen: 6,
  of: 10,
  ofWhat: part === "change" ? "titles" : "readable videos",
  kind: "measured",
  evidence: [],
  quotes: [],
});

const breakdown = (change: BreakdownLine[], notToCopy: BreakdownLine[]): BreakdownResult => ({
  channelId: "UCfictionalIdeasHtml0001",
  order: [],
  selected: 10,
  readable: 10,
  videos: [],
  patternsTried: 1,
  patternsShown: 1,
  keep: [],
  change,
  notToCopy,
  notMeasured: [],
  longFormTitles: [],
});

const standApart = { change: ["title-frame"], notToCopy: ["signature-whistle"] };
const resolved = breakdown([line("title-frame", "change", CHANGE_TEXT)], [line("signature-whistle", "not-to-copy", ASIDE_TEXT)]);

const topic: NextVideoIdea = {
  id: "topic:bench-kettle",
  kind: "topic",
  evidenceKind: "measured",
  pointsTo: [{ type: "top-vs-rest", traitId: "topic:bench-kettle" }],
  lines: [TOPIC_LINE],
  evidence: [
    { videoId: "fict0000001", title: "Fictional kettle tape" },
    { videoId: "fict0000002", title: "Fictional whistle tape" },
  ],
  standApart,
};

const hook: NextVideoIdea = {
  id: "hook:keep:questionEarly",
  kind: "hook",
  evidenceKind: "judgment",
  pointsTo: [{ type: "keep", lineId: "keep:questionEarly" }],
  lines: [HOOK_LINE],
  evidence: [
    { videoId: "fict0000003", title: "Fictional question tape" },
    { videoId: "fict0000004", title: "Fictional answer tape" },
  ],
  standApart,
};

const emptyIdeas: NextVideoIdeas = { ideas: [], empty: EMPTY };
const topicIdeas: NextVideoIdeas = { ideas: [topic] };
const hookIdeas: NextVideoIdeas = { ideas: [hook] };

const report = () => buildReport(teardownChannel(channel(), { now: NOW }), { transcriptBreakdown: true });

const blocks = (html: string) => {
  const enAt = html.indexOf('<div class="en" lang="en">');
  const viAt = html.indexOf('<div class="vi" lang="vi">');
  assert.ok(enAt >= 0 && viAt > enAt, "both language blocks");
  return { en: html.slice(enAt, viAt), vi: html.slice(viAt) };
};

const ideasBlock = (langBlock: string): string => {
  const start = langBlock.indexOf('<details class="col next"');
  assert.ok(start >= 0, "next video ideas section");
  const channel = langBlock.indexOf('<details class="col channel"', start);
  const end = channel > start ? channel : langBlock.indexOf("\n</div>", start);
  assert.ok(end > start);
  return langBlock.slice(start, end);
};

/** "About these numbers", where a section with nothing measured gives its reason. */
const aboutBlock = (langBlock: string): string => {
  const at = langBlock.indexOf('class="section about"');
  assert.ok(at >= 0, "about these numbers");
  return langBlock.slice(at, langBlock.indexOf("</details>", at));
};

const playbookBlock = (langBlock: string): string => {
  const start = langBlock.indexOf('<details class="col change"');
  assert.ok(start >= 0, "channel playbook column");
  const end = langBlock.indexOf('<details class="col next"', start);
  assert.ok(end > start);
  return langBlock.slice(start, end);
};

const footer = (langBlock: string): string => {
  const at = langBlock.indexOf("<footer>");
  assert.ok(at >= 0);
  return langBlock.slice(at);
};

const render = (ideas?: NextVideoIdeas, lines: BreakdownResult = resolved) =>
  renderHtml(report(), {
    markdown: "Channel teardown markdown.",
    ...(ideas ? { nextVideoIdeas: { ideas, breakdown: lines } } : {}),
  });

test("an empty result hides the section and gives its reason in About these numbers, without a CLI flag", () => {
  // Spec 2026-12-21-report-one-fact-once, items 4 and 5.
  const shown = render(emptyIdeas, breakdown([], []));
  const { en } = blocks(shown);
  assert.doesNotMatch(en, /<h2>Next video patterns<\/h2>/);
  const about = aboutBlock(en);
  assert.match(about, /<b>Next video patterns<\/b>: No idea with enough evidence/);
  assert.match(about, /More channels, or a breakdown of more videos, would add evidence/);
  assert.doesNotMatch(en, /--more/);

  const plain = render();
  const quiet = blocks(plain);
  assert.doesNotMatch(quiet.en, /<h2>Next video patterns<\/h2>/);
  assert.doesNotMatch(quiet.vi, /<h2>Mẫu cho video tiếp theo<\/h2>/);
  assert.match(aboutBlock(quiet.en), /<b>Next video patterns<\/b>: appears after a channel breakdown\./);
  assert.match(aboutBlock(quiet.vi), /<b>Mẫu cho video tiếp theo<\/b>: hiện sau khi phân tích kênh\./);
  assert.match(footer(quiet.en), /next video ideas/);
  assert.match(footer(quiet.vi), /ý tưởng video tiếp theo/);
});

test("one idea copies the measured lines, and a withheld idea stays empty", () => {
  const { en } = blocks(render(topicIdeas));
  const section = ideasBlock(en);
  // Printed text does not add "provisional" (2026-12-21); the note lives in "About these numbers".
  assert.match(section, /kettle · bench, seen in 4 of 6 top videos vs 1 of 12 others\. Unbox estimate · not YouTube data<\/p>/);
  // Amended 2026-12-21: each evidence title links to its public video, and the id is not printed.
  assert.match(section, /Evidence: <a href="https:\/\/www\.youtube\.com\/watch\?v=fict0000001" rel="noopener noreferrer">Fictional kettle tape<\/a>; <a href="https:\/\/www\.youtube\.com\/watch\?v=fict0000002" rel="noopener noreferrer">Fictional whistle tape<\/a>\./);
  assert.equal(section.includes("(fict0000001)"), false);
  const viSection = ideasBlock(blocks(render(topicIdeas)).vi);
  assert.match(viSection, /Bằng chứng: <a href="https:\/\/www\.youtube\.com\/watch\?v=fict0000001" rel="noopener noreferrer">Fictional kettle tape<\/a>;/);
  assert.equal(viSection.includes("(fict0000001)"), false);
  assert.match(section, /Pattern(?: in the stronger videos)?: /);
  assert.equal(section.includes("Stand apart:"), false);
  assert.equal(section.includes("title-frame"), false);
  const playbook = playbookBlock(en);
  assert.match(playbook, /Title: Uses frame &quot;how to \[verb\]&quot;/);
  assert.match(playbook, /Whistle/);
  assert.equal(section.includes("Kind:"), false);
  assert.equal(section.includes("### "), false);
  assert.doesNotMatch(section, BANNED);

  const hookSection = ideasBlock(blocks(render(hookIdeas)).en);
  assert.match(hookSection, /Main question early, seen in 8 of 10 readable videos<\/p>/);
  assert.match(hookSection, /Pattern(?: in the stronger videos)?: /);
  assert.equal(hookSection.includes("Direction (judgment):"), false);
  assert.equal(hookSection.includes("Kind:"), false);

  const told: NextVideoIdeas = { ideas: [{ ...topic, sentence: "A kettle sits on the bench." }] };
  const toldSection = ideasBlock(blocks(render(told)).en);
  assert.match(toldSection, /Direction \(judgment\): A kettle sits on the bench\./);
  assert.equal(toldSection.includes(DIRECTION), false);

  const withheld = blocks(render(emptyIdeas, breakdown([], []))).en;
  assert.match(aboutBlock(withheld), /No idea with enough evidence/);
  assert.equal(withheld.includes(TOPIC_LINE), false);
});

test("breakdown footer drops the item in both languages and keeps the other items", () => {
  const { en, vi } = blocks(render(emptyIdeas, breakdown([], [])));
  const enFooter = footer(en);
  const viFooter = footer(vi);
  assert.match(enFooter, /Not in this version yet/);
  assert.equal(enFooter.includes("next video ideas"), false);
  assert.match(enFooter, /video teardown/);
  assert.match(enFooter, /title check/);
  assert.match(enFooter, /several channels side by side/);
  assert.match(enFooter, /your channel next to the reference/);
  assert.match(viFooter, /Bản này chưa có/);
  assert.equal(viFooter.includes("ý tưởng video tiếp theo"), false);
  assert.match(viFooter, /mổ xẻ video/);
  assert.match(viFooter, /kiểm tra tiêu đề/);
  assert.match(viFooter, /nhiều kênh cạnh nhau/);
  assert.match(viFooter, /kênh của bạn cạnh kênh tham khảo/);
});

test("hostile titles are escaped, the file stays the same, and the card does not gain the section", () => {
  const hostile: NextVideoIdeas = {
    ideas: [
      {
        ...topic,
        evidence: [
          { videoId: "fict0000001", title: "<script>alert(1)</script>" },
          { videoId: "fict0000002", title: '"><img src=x>' },
        ],
      },
    ],
  };
  const built = report();
  const opts = { markdown: "Channel teardown markdown.", nextVideoIdeas: { ideas: hostile, breakdown: resolved } };
  const html = renderHtml(built, opts);
  assert.equal(html, renderHtml(built, opts));
  assert.match(html, /Content-Security-Policy/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /&quot;&gt;&lt;img src=x&gt;/);
  assert.equal((html.match(/<script/gi) ?? []).length, 1);
  assert.doesNotMatch(html, /<script[^>]+src=/i);
  assert.doesNotMatch(html, /<img/i);
  assert.doesNotMatch(html, /i\.ytimg\.com/);
  assert.equal(cardText(buildCard(built)).includes("Next video ideas"), false);
});

test("the ideas column sits before the one-channel note and Evidence", () => {
  const { en, vi } = blocks(render(topicIdeas));
  const enNote = en.indexOf("These are this channel's patterns");
  const enHeading = en.indexOf("<h2>Next video patterns</h2>");
  const enEvidence = en.indexOf("<h2>Evidence</h2>");
  assert.ok(enHeading >= 0 && enNote > enHeading && enEvidence > enNote);
  const viNote = vi.indexOf("Đây là mẫu của riêng kênh này");
  const viHeading = vi.indexOf("<h2>Mẫu cho video tiếp theo</h2>");
  const viEvidence = vi.indexOf("<h2>Bằng chứng</h2>");
  assert.ok(viHeading >= 0 && viNote > viHeading && viEvidence > viNote);
  const section = ideasBlock(vi);
  assert.match(section, /Gợi ý dựa trên những gì kênh đang làm/);
  assert.doesNotMatch(section, /provisional|Not measured|Up to|Titles/);
  assert.equal(footer(vi).includes("ý tưởng video tiếp theo"), false);
});

test("saved report JSON does not gain a nextVideoIdeas field", () => {
  const previous = process.env.UNBOX_CACHE_DIR;
  const dir = mkdtempSync(join(tmpdir(), "unbox-ideas-html-"));
  process.env.UNBOX_CACHE_DIR = dir;
  try {
    const built = report();
    const html = renderHtml(built, {
      markdown: "Channel teardown markdown.",
      nextVideoIdeas: { ideas: topicIdeas, breakdown: resolved },
    });
    const saved = saveReport(built, html);
    const json = JSON.parse(readFileSync(saved.json, "utf8")) as Record<string, unknown>;
    assert.equal(Object.hasOwn(json, "nextVideoIdeas"), false);
    assert.equal(Object.hasOwn(built, "nextVideoIdeas"), false);
    assert.match(readFileSync(saved.html, "utf8"), /<h2>Next video patterns<\/h2>/);
  } finally {
    if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
    else process.env.UNBOX_CACHE_DIR = previous;
  }
});

test("the breakdown command writes the section, and confirm writes no HTML and reads no page", async () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-ideas-html-run-"));
  const previous = process.env.UNBOX_CACHE_DIR;
  process.env.UNBOX_CACHE_DIR = dir;
  try {
    const videos: Video[] = Array.from({ length: 10 }, (_, index) => ({
      id: `ficttape${String(index + 1).padStart(4, "0")}`,
      title: `Fictional bench tape ${index + 1}`,
      durationSeconds: 600,
      views: 10_000 - index,
      publishedAt: "2026-05-01T00:00:00.000Z",
    }));
    const snapshot: ChannelSnapshot = {
      channel: { id: "UCfictionalIdeasHtmlRun01", title: "Fictional Bench" },
      source: "file",
      fetchedAt: "2026-06-01T00:00:00.000Z",
      videos,
    };
    const words = "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty";
    const values = Object.fromEntries(videos.map((item, index) => [item.id, index < 8]));
    const pages: string[] = [];
    let transcripts = 0;
    const runResult = await runBreakdownCommand({
      files: [],
      refs: [],
      drop: [],
      add: [],
      confirm: false,
      noOpen: true,
      snapshot,
      keepFlags: [{ name: "questionEarly", text: "Main question early", kind: "judgment", hook: true, values }],
      fetchTranscript: async () => {
        transcripts += 1;
        return { kind: "text", text: words };
      },
      imageFetcher: null,
      fetcher: async (url) => {
        pages.push(String(url));
        throw new Error("page");
      },
    });
    assert.equal(runResult.status, 0, runResult.stderr);
    assert.deepEqual(pages, []);
    assert.ok(transcripts > 0);
    assert.ok(runResult.reportPath);
    const html = readFileSync(runResult.reportPath, "utf8");
    const { en } = blocks(html);
    assert.match(ideasBlock(en), /<h2>Next video patterns<\/h2>/);
    assert.equal(footer(en).includes("next video ideas"), false);
    const reportJson = JSON.parse(readFileSync(runResult.reportPath.replace(/\.html$/, ".json"), "utf8")) as Record<string, unknown>;
    assert.equal(Object.hasOwn(reportJson, "nextVideoIdeas"), false);

    const confirmDir = mkdtempSync(join(tmpdir(), "unbox-ideas-html-confirm-"));
    process.env.UNBOX_CACHE_DIR = confirmDir;
    const confirmPages: string[] = [];
    let confirmTranscripts = 0;
    const confirmed = await runBreakdownCommand({
      files: [],
      refs: [],
      drop: [],
      add: [],
      confirm: true,
      noOpen: true,
      snapshot,
      fetchTranscript: async () => {
        confirmTranscripts += 1;
        return { kind: "text", text: words };
      },
      imageFetcher: null,
      fetcher: async (url) => {
        confirmPages.push(String(url));
        throw new Error("page");
      },
    });
    assert.equal(confirmed.status, 0, confirmed.stderr);
    assert.equal(confirmed.reportPath, undefined);
    assert.equal(confirmTranscripts, 0);
    assert.deepEqual(confirmPages, []);
    assert.equal(readdirSync(confirmDir).includes("reports"), false);
  } finally {
    if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
    else process.env.UNBOX_CACHE_DIR = previous;
  }
});

test("the HTML body is the Markdown section without the id and the Kind line", () => {
  const markdown = renderNextVideoIdeas(topicIdeas, resolved);
  assert.match(markdown, /### Topic/);
  assert.equal(markdown.includes("### topic:bench-kettle"), false);
  assert.equal(markdown.includes("Kind: measured."), false);
  const section = ideasBlock(blocks(render(topicIdeas)).en);
  assert.equal(section.includes("topic:bench-kettle"), false);
  assert.equal(section.includes("Kind:"), false);
  assert.equal(section.includes("Stand apart:"), false);
});
