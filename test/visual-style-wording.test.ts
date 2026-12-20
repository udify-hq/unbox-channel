// Channels, frames and video ids are invented. No real channel is named.
// Issue #188. Visual keep and change lines describe the look in plain language,
// and the Vietnamese HTML never drops that description down to a bare count.
import assert from "node:assert/strict";
import { test } from "node:test";
import { breakdownPhrase } from "../src/breakdown-run.ts";
import { buildReport, type ReportLine } from "../src/report/build.ts";
import { renderHtml } from "../src/report/html.ts";
import { lineText } from "../src/report/wording.ts";
import { buildVisualLines, buildVisualStyle, type VisualBreakdownLine, type VisualLineVideo } from "../src/signals/visual-style.ts";
import { teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const NOW = Date.parse("2026-12-01T00:00:00Z");
const DAY = 86_400_000;
const CHANNEL = "UCfictionalVisualWording1";
const ALT = Array.from({ length: 12 }, (_, index) => (index % 2 === 0 ? "hash-a" : "hash-b"));
const BEATS = [{ name: "body", startSeconds: 30 }, { name: "ending", startSeconds: null as number | null }];
const BARE = /^(light grey|dark|blue|close-up|split screen|title card|caption|label|text cards)$/i;
const COUNT_ONLY = /Có ở \d+ trên \d+ video đã đọc\./;

const idOf = (n: number) => `vis${String(n).padStart(8, "0")}`;

function videoLine(n: number, label?: { footage?: string; framing?: string; textRole?: string }, hue?: string): VisualLineVideo {
  const id = idOf(n);
  return {
    videoId: id,
    title: `Fictional look ${n}`,
    style: buildVisualStyle({
      videoId: id,
      title: `Fictional look ${n}`,
      channelId: CHANNEL,
      durationSeconds: 60,
      intervalSeconds: 5,
      hashes: ALT,
      beats: BEATS,
      ...(hue !== undefined ? { frames: [{ index: 0, hues: [{ name: hue, share: 1 }] }] } : {}),
      ...(label !== undefined ? { labels: [{ index: 0, ...label }] } : {}),
    }),
  };
}

function nine(hit: (n: number) => VisualLineVideo): VisualLineVideo[] {
  return [...[1, 2, 3, 4, 5].map(hit), ...[6, 7, 8, 9].map((n) => videoLine(n))];
}

function reportLine(line: VisualBreakdownLine): ReportLine {
  return {
    id: line.id,
    text: breakdownPhrase({ text: line.text, seen: line.seen, of: line.of, ofWhat: "videos" }),
    count: [line.seen, line.of],
    note: "videos",
    kind: line.kind,
    evidence: line.evidence.map((item) => ({ videoId: item.videoId, title: item.title, url: `https://www.youtube.com/watch?v=${item.videoId}` })),
  };
}

function channel(): ChannelSnapshot {
  return {
    channel: { id: CHANNEL, title: "Fictional Look Bench" },
    source: "file",
    fetchedAt: new Date(NOW).toISOString(),
    videos: Array.from({ length: 9 }, (_, i): Video => ({
      id: idOf(i + 1),
      title: `Fictional look ${i + 1}`,
      durationSeconds: 600,
      views: 1_000 * (i + 1),
      publishedAt: new Date(NOW - (40 + 7 * i) * DAY).toISOString(),
    })),
  };
}

function htmlOf(lines: { keep: VisualBreakdownLine[]; change: VisualBreakdownLine[] }): string {
  const teardown = teardownChannel(channel(), { now: NOW });
  const report = buildReport(teardown, {
    keep: lines.keep.map(reportLine),
    change: lines.change.map(reportLine),
    transcriptBreakdown: true,
  });
  return renderHtml(report, { lang: "en" });
}

function slice(html: string, lang: "en" | "vi"): string {
  const start = html.indexOf(`<div class="${lang}"`);
  assert.ok(start >= 0, lang);
  const end = lang === "en" ? html.indexOf('<div class="vi"', start) : html.length;
  return html.slice(start, end).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
}

function visible(line: VisualBreakdownLine): string {
  return breakdownPhrase({ text: line.text, seen: line.seen, of: line.of, ofWhat: "videos" });
}

test("English visual keep and change lines describe the look, not a bare label", () => {
  const grey = buildVisualLines({ videos: nine((n) => videoLine(n, undefined, "light grey")) });
  const greyLine = grey.change.find((line) => line.id === "visual-change-hue-light-grey");
  assert.ok(greyLine);
  assert.match(greyLine.text, /Most frames look light grey/);
  assert.equal(BARE.test(visible(greyLine).split(/[.,]/)[0]!.trim()), false);
  assert.notEqual(visible(greyLine).trim(), "light grey");

  const dark = buildVisualLines({ videos: nine((n) => videoLine(n, undefined, "dark")) });
  assert.match(dark.change.find((line) => line.id === "visual-change-hue-dark")?.text ?? "", /Most frames look dark/);

  const warm = buildVisualLines({ videos: nine((n) => videoLine(n, undefined, "0°–30°")) });
  assert.match(warm.change.find((line) => line.id === "visual-change-hue-0-30")?.text ?? "", /Most frames use the 0°–30° colour range/);

  const cool = buildVisualLines({ videos: nine((n) => videoLine(n, undefined, "210°–240°")) });
  assert.match(cool.change.find((line) => line.id === "visual-change-hue-210-240")?.text ?? "", /Most frames use the 210°–240° colour range/);

  const framed = buildVisualLines({ videos: nine((n) => videoLine(n, { framing: "split screen" })) });
  assert.match(framed.keep.find((line) => line.id === "visual-keep-framing-split-screen")?.text ?? "", /Videos mostly use split screen/);
  assert.match(framed.change.find((line) => line.id === "visual-change-framing-split-screen")?.text ?? "", /Split-screen framing/);

  const close = buildVisualLines({ videos: nine((n) => videoLine(n, { framing: "close-up" })) });
  assert.match(close.keep.find((line) => line.id === "visual-keep-framing-close-up")?.text ?? "", /Videos are mostly close-up/);
  assert.match(close.change.find((line) => line.id === "visual-change-framing-close-up")?.text ?? "", /Close-up framing/);

  const cards = buildVisualLines({ videos: nine((n) => videoLine(n, { footage: "text cards" })) });
  assert.match(cards.keep.find((line) => line.id === "visual-keep-footage-text-cards")?.text ?? "", /Videos mostly use text cards/);

  const wide = buildVisualLines({ videos: nine((n) => videoLine(n, { framing: "wide shot" })) });
  assert.match(wide.keep.find((line) => line.id === "visual-keep-framing-wide-shot")?.text ?? "", /Videos are mostly wide shots/);
  assert.match(wide.change.find((line) => line.id === "visual-change-framing-wide-shot")?.text ?? "", /Wide-shot framing/);

  const pip = buildVisualLines({ videos: nine((n) => videoLine(n, { framing: "picture-in-picture" })) });
  assert.match(pip.keep.find((line) => line.id === "visual-keep-framing-picture-in-picture")?.text ?? "", /Videos mostly use picture-in-picture/);
  assert.match(pip.change.find((line) => line.id === "visual-change-framing-picture-in-picture")?.text ?? "", /Picture-in-picture framing/);

  const full = buildVisualLines({ videos: nine((n) => videoLine(n, { framing: "full-screen text" })) });
  assert.match(full.keep.find((line) => line.id === "visual-keep-framing-full-screen-text")?.text ?? "", /Videos mostly use full-screen text/);
  assert.match(full.change.find((line) => line.id === "visual-change-framing-full-screen-text")?.text ?? "", /Full-screen text framing/);

  const stock = buildVisualLines({ videos: nine((n) => videoLine(n, { footage: "stock" })) });
  assert.match(stock.keep.find((line) => line.id === "visual-keep-footage-stock")?.text ?? "", /Videos mostly use stock footage/);

  const title = buildVisualLines({ videos: nine((n) => videoLine(n, { textRole: "title card" })) });
  assert.match(title.keep.find((line) => line.id === "visual-keep-text-title-card")?.text ?? "", /On-screen text is mostly a title card/);

  const caption = buildVisualLines({ videos: nine((n) => videoLine(n, { textRole: "caption" })) });
  assert.match(caption.keep.find((line) => line.id === "visual-keep-text-caption")?.text ?? "", /On-screen text is mostly a caption/);

  const label = buildVisualLines({ videos: nine((n) => videoLine(n, { textRole: "label" })) });
  assert.match(label.keep.find((line) => line.id === "visual-keep-text-label")?.text ?? "", /On-screen text is mostly a label/);

  const quiet = buildVisualLines({ videos: [...[1, 2, 3, 4].map((n) => videoLine(n, undefined, "light grey")), ...[5, 6, 7, 8, 9].map((n) => videoLine(n))] });
  assert.equal(quiet.change.some((line) => line.id.startsWith("visual-change-hue-")), false);
});

test("Vietnamese lineText translates every visual keep and change line", () => {
  const teardown = teardownChannel(channel(), { now: NOW });
  const cases: { id: string; english: string; vi: string }[] = [
    { id: "visual-change-hue-light-grey", english: "Most frames look light grey", vi: "Hầu hết khung hình xem trước trông xám nhạt" },
    { id: "visual-change-hue-dark", english: "Most frames look dark", vi: "Hầu hết khung hình xem trước trông tối" },
    { id: "visual-change-hue-0-30", english: "Most frames use the 0°–30° colour range", vi: "Hầu hết khung hình xem trước dùng dải màu 0°–30°" },
    { id: "visual-change-hue-210-240", english: "Most frames use the 210°–240° colour range", vi: "Hầu hết khung hình xem trước dùng dải màu 210°–240°" },
    { id: "visual-keep-framing-split-screen", english: "Videos mostly use split screen", vi: "Video chủ yếu chia đôi màn hình" },
    { id: "visual-change-framing-split-screen", english: "Split-screen framing", vi: "Khung hình chia đôi màn hình" },
    { id: "visual-keep-framing-close-up", english: "Videos are mostly close-up", vi: "Video chủ yếu quay cận cảnh" },
    { id: "visual-change-framing-close-up", english: "Close-up framing", vi: "Khung hình cận cảnh" },
    { id: "visual-keep-footage-text-cards", english: "Videos mostly use text cards", vi: "Video chủ yếu dùng thẻ chữ" },
    { id: "visual-keep-footage-stock", english: "Videos mostly use stock footage", vi: "Video chủ yếu dùng cảnh quay có sẵn" },
    { id: "visual-keep-footage-animation", english: "Videos mostly use animation", vi: "Video chủ yếu dùng hoạt hình" },
    { id: "visual-keep-footage-ai-generated-look", english: "Videos mostly have an AI-generated look, a look", vi: "Video chủ yếu có vẻ ngoài kiểu AI, một vẻ ngoài" },
    { id: "visual-keep-footage-screen-recording", english: "Videos mostly use screen recording", vi: "Video chủ yếu quay màn hình" },
    { id: "visual-keep-footage-talking-head", english: "Videos mostly show a talking head", vi: "Video chủ yếu có người nói trước máy" },
    { id: "visual-keep-footage-maps", english: "Videos mostly show maps", vi: "Video chủ yếu hiện bản đồ" },
    { id: "visual-keep-framing-wide-shot", english: "Videos are mostly wide shots", vi: "Video chủ yếu quay toàn cảnh" },
    { id: "visual-change-framing-wide-shot", english: "Wide-shot framing", vi: "Khung hình toàn cảnh" },
    { id: "visual-keep-framing-picture-in-picture", english: "Videos mostly use picture-in-picture", vi: "Video chủ yếu dùng hình trong hình" },
    { id: "visual-change-framing-picture-in-picture", english: "Picture-in-picture framing", vi: "Khung hình trong hình" },
    { id: "visual-keep-framing-full-screen-text", english: "Videos mostly use full-screen text", vi: "Video chủ yếu dùng chữ toàn màn hình" },
    { id: "visual-change-framing-full-screen-text", english: "Full-screen text framing", vi: "Khung hình chữ toàn màn hình" },
    { id: "visual-keep-text-title-card", english: "On-screen text is mostly a title card", vi: "Chữ trên hình chủ yếu là thẻ tiêu đề" },
    { id: "visual-keep-text-caption", english: "On-screen text is mostly a caption", vi: "Chữ trên hình chủ yếu là phụ đề" },
    { id: "visual-keep-text-label", english: "On-screen text is mostly a label", vi: "Chữ trên hình chủ yếu là nhãn" },
  ];
  for (const row of cases) {
    assert.equal(lineText(row.id, row.english, teardown), `Hình ảnh: ${row.vi}`, row.id);
  }
});

test("English and Vietnamese HTML keep the visual description in the lead and the columns", () => {
  const grey = buildVisualLines({ videos: nine((n) => videoLine(n, undefined, "light grey")) });
  const html = htmlOf(grey);
  const en = slice(html, "en");
  const vi = slice(html, "vi");
  assert.match(en, /Channel playbook/);
  assert.match(en, /Most frames look light grey/);
  assert.equal(en.includes(">light grey<") || />light grey\./.test(en), false);
  assert.match(vi, /Hầu hết khung hình xem trước trông xám nhạt/);
  assert.equal(COUNT_ONLY.test(vi), false);
  assert.match(vi, /Điều làm kênh của bạn trông giống kênh này: Hình ảnh: Hầu hết khung hình xem trước trông xám nhạt/);

  const framed = buildVisualLines({ videos: nine((n) => videoLine(n, { framing: "close-up" })) });
  const framedHtml = htmlOf(framed);
  assert.match(slice(framedHtml, "en"), /Videos are mostly close-up|Close-up framing/);
  assert.match(slice(framedHtml, "vi"), /Video chủ yếu quay cận cảnh/);
  assert.match(slice(framedHtml, "vi"), /Khung hình cận cảnh/);
  assert.equal(COUNT_ONLY.test(slice(framedHtml, "vi")), false);

  const titled = buildVisualLines({ videos: nine((n) => videoLine(n, { textRole: "title card" })) });
  const titledHtml = htmlOf(titled);
  assert.match(slice(titledHtml, "en"), /On-screen text is mostly a title card/);
  assert.match(slice(titledHtml, "vi"), /Chữ trên hình chủ yếu là thẻ tiêu đề/);
  assert.match(slice(titledHtml, "vi"), /Hay gặp hơn ở các video đứng đầu: Hình ảnh: Chữ trên hình chủ yếu là thẻ tiêu đề/);
  assert.equal(COUNT_ONLY.test(slice(titledHtml, "vi")), false);
});
