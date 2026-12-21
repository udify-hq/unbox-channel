// Channels and videos are invented. No test contacts YouTube.
// Spec: design/specs/2026-12-19-channel-dna.md. Issue #208.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { buildReport } from "../src/report/build.ts";
import { renderChatSummary } from "../src/report/chat.ts";
import { renderHtml } from "../src/report/html.ts";
import { channelDna, channelDnaLines, shareIntents, shareSummary } from "../src/signals/channel-dna.ts";
import { renderMarkdown, teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-01T00:00:00Z");
const BANNED = /\b(viral|secret|formula|what works|clone|safe|guaranteed|makes|drives|because)\b|viral score/i;

const channel = (n: number, views: (j: number) => number, over: (j: number) => Partial<Video> = () => ({})): ChannelSnapshot => ({
  channel: { id: "UCfictionalDnaBench000000", title: "Fictional DNA Bench", handle: "fictional-dna-bench" },
  source: "youtube-data-api",
  fetchedAt: new Date(NOW).toISOString(),
  videos: Array.from({ length: n }, (_, i): Video => {
    const j = n - 1 - i;
    return {
      id: `dna${String(j).padStart(8, "0")}`,
      title: j % 2 === 0 ? `Fixing the kettle ${j}` : `Fixing the lamp ${j}`,
      durationSeconds: 600 + (j % 5) * 30,
      views: views(j),
      publishedAt: new Date(NOW - (40 + 7 * i) * DAY).toISOString(),
      ...over(j),
    };
  }),
});

const established = channel(24, (j) => (j === 10 ? 20_000 : 8_000));
const drop = channel(24, (j) => (j >= 21 ? 400 : j === 10 ? 80_000 : 8_000));
const early = channel(2, (j) => 1_000 + j * 100);
const empty = channel(0, () => 0);

test("Channel DNA copies measured slots and leaves a missing slot out", () => {
  const full = teardownChannel(established, { now: NOW });
  const dna = channelDna(full);
  assert.equal(dna.titlePattern?.pattern, full.titleForms.frames[0]?.pattern);
  assert.ok(dna.titlePattern, JSON.stringify(full.titleForms.frames));
  assert.equal(dna.length?.q25, full.length.distribution?.q25);
  assert.equal(dna.length?.q75, full.length.distribution?.q75);
  assert.equal(dna.breakout?.id, full.usualLevel.videos[0]?.id);
  assert.equal(dna.breakout?.ratio, full.usualLevel.videos[0]?.ratio);
  assert.equal(dna.cadence?.medianGapDays, full.cadence.medianGapDays);
  assert.equal(dna.viewsDrop, undefined);

  const small = teardownChannel(early, { now: NOW });
  const smallDna = channelDna(small);
  assert.equal(small.usualLevel.measured, false);
  assert.equal(small.cadence.measured, false);
  assert.equal(smallDna.cadence, undefined);
  assert.equal(smallDna.titlePattern, undefined);
  assert.equal(smallDna.breakout?.id, small.mostViewed[0]?.id);
  assert.equal(smallDna.breakout?.ratio, undefined);
  assert.equal(smallDna.viewsDrop, undefined);

  const quiet = channelDna(teardownChannel(empty, { now: NOW }));
  assert.deepEqual(quiet, {});
});

test("the views-drop slot appears only when the existing note is present", () => {
  const noted = teardownChannel(drop, { now: NOW });
  const dna = channelDna(noted);
  assert.ok(dna.viewsDrop);
  assert.match(dna.viewsDrop!.en, /newest videos have/);
  assert.match(dna.viewsDrop!.vi, /video mới nhất/);
  assert.equal(channelDna(teardownChannel(established, { now: NOW })).viewsDrop, undefined);
});

test("Markdown, HTML, the chat summary, and the extension show Channel DNA in English and Vietnamese", () => {
  const teardown = teardownChannel(established, { now: NOW });
  const markdown = renderMarkdown(teardown);
  assert.match(markdown, /## Channel DNA/);
  assert.ok(markdown.indexOf("## Channel DNA") < markdown.indexOf("## Most viewed"));
  assert.match(markdown, /Strongest title pattern/);
  assert.match(markdown, /Usual video length/);
  assert.match(markdown, /Highest views against the usual level/);
  assert.match(markdown, /Upload cadence/);
  assert.doesNotMatch(markdown, /Views drop to note/);
  assert.doesNotMatch(markdown, BANNED);

  const report = buildReport(teardown);
  const html = renderHtml(report, { markdown });
  const english = html.split('<div class="vi"')[0] ?? "";
  const vietnamese = html.split('<div class="vi"')[1] ?? "";
  assert.match(english, /<details class="report-menu">/);
  assert.match(english, /<section class="this-channel" id="this-channel-en"><h2>This channel<\/h2>/);
  assert.match(english, /Strongest title pattern/);
  assert.match(english, /Usual video length/);
  assert.match(english, /Copy summary/);
  assert.match(english, /Download card image/);
  assert.match(english, /Share to X/);
  assert.match(english, /Share to Facebook/);
  assert.match(english, /Share to LinkedIn/);
  assert.match(english, /rel="noopener noreferrer"/);
  assert.match(vietnamese, /<h2>Kênh này<\/h2>/);
  assert.match(vietnamese, /Mẫu tiêu đề lặp lại nhiều nhất/);
  assert.match(vietnamese, /Độ dài thường gặp/);
  assert.match(vietnamese, /Nhịp đăng/);
  assert.match(vietnamese, /Sao chép tóm tắt/);
  const dnaCard = english.slice(english.indexOf('class="report-menu"'), english.indexOf("<h1>"));
  assert.doesNotMatch(dnaCard, BANNED);
  assert.doesNotMatch(html, /<script>alert/);

  const extension = renderHtml(report, { markdown, surface: "extension" });
  assert.match(extension, /<section class="this-channel"/);
  // The extension panel and its full-report tab have their own Download menu, so the report carries no Download / Share menu there.
  assert.doesNotMatch(extension, /<details class="report-menu"|<summary>(?:Download \/ Share|Tải về \/ Chia sẻ)<|<button type="button" data-dna-(?:copy|download)/);

  const chat = renderChatSummary({
    report,
    breakdown: {
      channelId: "UCfictionalDnaBench000000",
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
    reportPath: "/tmp/unbox-fictional/report.html",
    cardPath: "/tmp/unbox-fictional/report-card.png",
  });
  assert.match(chat, /## Channel DNA/);
  assert.ok(chat.indexOf("## Channel DNA") < chat.indexOf("## Key figures"));
});

test("a small channel omits unmeasured DNA slots without a not-measured line", () => {
  const teardown = teardownChannel(early, { now: NOW });
  const markdown = renderMarkdown(teardown);
  const dna = markdown.slice(markdown.indexOf("## Channel DNA"), markdown.indexOf("## Most viewed"));
  assert.match(dna, /## Channel DNA/);
  assert.doesNotMatch(dna, /Upload cadence/);
  assert.doesNotMatch(dna, /Not measured/);
  assert.doesNotMatch(dna, /usual level/);
  const html = renderHtml(buildReport(teardown), { markdown });
  const card = html.slice(html.indexOf('class="report-menu"'), html.indexOf("</section>", html.indexOf('class="this-channel"')));
  assert.doesNotMatch(card, /Upload cadence/);
  assert.doesNotMatch(card, /Not measured/);
});

test("share links encode the summary and the channel page", () => {
  const text = 'Fixing the kettle & lamp? 5.2× "usual"';
  const url = "https://www.youtube.com/@fictional-dna-bench";
  const links = shareIntents(text, url);
  assert.equal(links.x, `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`);
  assert.equal(links.facebook, `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}&quote=${encodeURIComponent(text)}`);
  assert.equal(links.linkedin, `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`);
  assert.equal(shareIntents(text).x.includes("url="), false);

  const teardown = teardownChannel(drop, { now: NOW });
  const summary = shareSummary(channelDna(teardown), "en");
  assert.match(summary, /Views drop to note/);
  const html = renderHtml(buildReport(teardown), { markdown: renderMarkdown(teardown) });
  const inHtml = encodeURIComponent(summary).replace(/'/g, "&#39;").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  assert.match(html, new RegExp(inHtml));
  const lines = channelDnaLines(channelDna(teardown), "vi").join("\n");
  assert.match(lines, /Điểm nghẽn \/ tụt view cần lưu ý/);
});

test("a breakout ratio uses the report estimate label, and the HTML sheet still prints it once", () => {
  const teardown = teardownChannel(established, { now: NOW });
  const dna = channelDna(teardown);
  assert.ok(dna.breakout?.ratio !== undefined);
  const english = channelDnaLines(dna, "en").join("\n");
  const vietnamese = channelDnaLines(dna, "vi").join("\n");
  assert.match(english, /Our estimate, not YouTube's numbers\./);
  assert.doesNotMatch(english, /Unbox estimate · not YouTube data/);
  assert.match(vietnamese, /Ước tính của Unbox, không phải số của YouTube\./);

  const markdown = renderMarkdown(teardown);
  const dnaMarkdown = markdown.slice(markdown.indexOf("## Channel DNA"), markdown.indexOf("## Most viewed"));
  assert.match(dnaMarkdown, /Our estimate, not YouTube's numbers\./);
  assert.doesNotMatch(dnaMarkdown, /Unbox estimate · not YouTube data/);

  const report = buildReport(teardown);
  const html = renderHtml(report, { markdown });
  const sheet = html.split('<div class="vi"')[0] ?? "";
  // "This channel" shows the breakout as a figure and prints the estimate label once, above its bullets.
  const card = sheet.slice(sheet.indexOf('class="this-channel"'), sheet.indexOf("</section>", sheet.indexOf('class="this-channel"')));
  assert.doesNotMatch(card, /Unbox estimate · not YouTube data/);
  assert.match(card, /<div class="big">[\d.]+×<\/div>/);
  assert.equal((card.match(/Our estimate, not YouTube(?:'|&#39;)s numbers\./g) ?? []).length, 1);
  assert.match(shareSummary(dna, "en"), /Our estimate, not YouTube's numbers\./);

  const chat = renderChatSummary({
    report,
    breakdown: {
      channelId: "UCfictionalDnaBench000000",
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
    reportPath: "/tmp/unbox-fictional/report.html",
    cardPath: "/tmp/unbox-fictional/report-card.png",
  });
  const dnaChat = chat.slice(chat.indexOf("## Channel DNA"), chat.indexOf("## Key figures"));
  assert.match(dnaChat, /Our estimate, not YouTube's numbers\./);
  assert.doesNotMatch(dnaChat, /Unbox estimate · not YouTube data/);
});

test("the DNA script falls back when the clipboard rejects, and the card image is not clipped", () => {
  const html = renderHtml(buildReport(teardownChannel(established, { now: NOW })));
  const script = html.slice(html.indexOf("<script>"), html.indexOf("</script>"));
  assert.match(script, /writeText/);
  assert.match(script, /\.catch\(/);
  assert.match(script, /execCommand\("copy"\)/);
  assert.match(script, /appendChild\(a\)/);
  assert.match(script, /setTimeout/);
  assert.match(script, /revokeObjectURL/);
  assert.match(script, /canvas\.height\s*=/);
  assert.doesNotMatch(script, /canvas\.height=630/);
});

test("the report script stays inline, and the extension frame can run it", () => {
  const html = renderHtml(buildReport(teardownChannel(established, { now: NOW })));
  assert.match(html, /<script>/);
  assert.match(html, /script-src 'unsafe-inline'/);
  assert.doesNotMatch(html, /<script[^>]+src=/);
  assert.doesNotMatch(html, /https?:\/\/(?!www\.youtube\.com|twitter\.com|www\.facebook\.com|www\.linkedin\.com|github\.com)/);
  const panel = readFileSync("extension/panel.html", "utf8");
  assert.match(panel, /sandbox="allow-scripts allow-downloads allow-popups allow-popups-to-escape-sandbox"/);
  assert.equal(panel.includes("Udify"), false);
});
