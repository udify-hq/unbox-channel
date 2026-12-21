// Channels and videos are invented. No real channel or video is named.
// Spec: design/specs/2026-12-07-html-report.md
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { buildReport } from "../src/report/build.ts";
import { renderHtml } from "../src/report/html.ts";
import { TEMPLATES, TEMPLATES_VI } from "../src/report/headline.ts";
import { UNLOCK } from "../src/report/unlock.ts";
import { H3_PHRASE, WEEKDAYS_EN, WEEKDAYS_VI, h3Phrase, lineLabel } from "../src/report/wording.ts";
import { renderMarkdown, teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-01T00:00:00Z");
const BANNED = /\b(viral|secret|formula|what works|clone|safe|guaranteed|makes|drives|because)\b|viral score/i;
const example = (name: string) => JSON.parse(readFileSync(`examples/channels/${name}.json`, "utf8")) as ChannelSnapshot;

/** n long-form videos, newest first; views(j) with j = 0 the oldest. */
const channel = (n: number, views: (j: number) => number, over: (j: number) => Partial<Video> = () => ({})): ChannelSnapshot => ({
  channel: { id: "UCfictional0000000000000", title: "Fictional" },
  source: "youtube-data-api",
  fetchedAt: new Date(NOW).toISOString(),
  videos: Array.from({ length: n }, (_, i): Video => {
    const j = n - 1 - i;
    return { id: `vid${String(j).padStart(8, "0")}`, title: `Fictional video ${j}`, durationSeconds: 700, views: views(j), publishedAt: new Date(NOW - (40 + 7 * i) * DAY).toISOString(), ...over(j) };
  }),
});
const wob = (j: number) => 1 + (((j * 37) % 11) - 5) / 100;
const TOP = new Set([10, 17, 24, 31, 38, 45]);
const withTop = channel(60, (j) => Math.round((TOP.has(j) ? 50_000 : 10_000) * wob(j)), (j) => ({ durationSeconds: TOP.has(j) ? 1_500 : 650 + (j % 5) * 10 }));

test("test 1: headline order: inflection (H2) leads over a trait (H3); a trait alone gives H3", () => {
  const step = channel(60, (j) => Math.round((j < 33 ? 1_900 : 6_200) * wob(j)), (j) => ({ durationSeconds: j % 7 === 0 ? 1_500 : 650 }));
  assert.equal(buildReport(teardownChannel(step, { now: NOW })).headline.template, "H2");
  const r = buildReport(teardownChannel(withTop, { now: NOW }));
  assert.equal(r.headline.template, "H3");
  assert.match(r.headline.text, /^6 of the 6 videos furthest above this channel's usual level are longer than the channel's median length, vs \d+ of 44 others$/);
  assert.equal(r.headline.estimate, true);
});

test("test 2: a flat channel leads with the breakout count (H6) and a small one does not lead with a failure (H7)", () => {
  const flat = buildReport(teardownChannel(channel(40, (j) => Math.round(5_000 * wob(j))), { now: NOW }));
  assert.equal(flat.headline.template, "H6");
  assert.match(flat.headline.text, /^None of the \d+ videos got 3× this channel's normal views\. They share no title trait we can see yet\.$/);
  const small = buildReport(teardownChannel(example("small-channel"), { now: NOW }));
  assert.ok(small.headline.template === "H6" || small.headline.template === "H7" || small.headline.template === "H8");
  assert.equal(small.headline.text.includes("No clear pattern"), false);
  assert.equal(small.headline.text.includes("needed"), false);
});

test("test 3: every template is free of banned words and carries its marks", () => {
  const phrases = ["are longer than the channel's median length", "have a number in the title", "are in the group 'radio · crystal'", "use large text on the thumbnail (estimated)"];
  const all = [
    ...phrases.map((p) => TEMPLATES.H1(2, 3, p)),
    TEMPLATES.H2("3.3", "upload 34 of 60"),
    ...phrases.map((p) => TEMPLATES.H3(4, 5, p, 6, 22)),
    TEMPLATES.H4("Fault named before 0:25", 8, 9),
    TEMPLATES.H5(14, 27, "[-ing word] a […]"),
    TEMPLATES.H6(27, 0),
    TEMPLATES.H7(true),
    TEMPLATES.H7(false),
  ];
  for (const s of all) assert.doesNotMatch(s, BANNED, s);
  for (const s of [TEMPLATES.H2("3.3", "x"), TEMPLATES.H3(4, 5, "x", 6, 22), TEMPLATES.H4("x", 8, 9), TEMPLATES.H6(27, 1), TEMPLATES.H7(true)]) assert.equal(s.includes("provisional"), false, s);
});

test("test 4: Do this next lists only commands this version has, with the unlock action first", () => {
  const noKey = example("no-dates-channel");
  const r = buildReport(teardownChannel(noKey, { now: NOW }));
  assert.match(r.next[0]!.text, /YOUTUBE_API_KEY/);
  assert.ok(r.next.every((n) => n.command === undefined), "no command that does not exist yet");
  const later = buildReport(teardownChannel(withTop, { now: NOW }), { commands: { diff: true, video: true, channels: true, mine: true } });
  const highest = teardownChannel(withTop, { now: NOW }).usualLevel.videos[0]!.id;
  assert.deepEqual(later.next.map((n) => n.command), ['unbox diff --title "..."', `unbox video ${highest}`, "unbox @… @… @this-channel"]);
  for (const n of later.next) assert.doesNotMatch(n.text, /title:|script|hook line/i);
});

test("test 5: every Not measured line has a code in the unlock registry", () => {
  for (const name of ["flat-channel", "small-channel", "no-dates-channel", "outliers-channel", "rising-channel", "fictional-channel"]) {
    const r = buildReport(teardownChannel(example(name), { now: NOW }));
    for (const l of r.notMeasured) {
      assert.ok(l.code in UNLOCK, `${name}: ${l.code}`);
      assert.ok(l.unlock.length > 0);
    }
  }
});

test("test 6: every Keep and Change line has evidence that resolves to a video page", () => {
  const r = buildReport(teardownChannel(withTop, { now: NOW }), { frame: { pattern: "[-ing word] a […]", titles: ["vid00000001", "vid00000002", "vid00000003"].concat(Array.from({ length: 15 }, (_, k) => `vid000000${String(k + 10)}`)), of: 60 } });
  assert.ok(r.keep.length > 0 && r.change.length > 0);
  for (const l of [...r.keep, ...r.change]) {
    assert.ok(l.evidence.length > 0, l.id);
    for (const e of l.evidence) assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=vid\d{8}$/);
  }
  assert.ok(r.keep.every((l) => /more common among top videos/.test(l.note!)));
});

test("key figures: cadence, usual level and highest ratio, with the estimate label where they rest on the usual level", () => {
  const r = buildReport(teardownChannel(withTop, { now: NOW }));
  const [cad, level, top] = r.figures as { id: string; big: string; small: string; estimate: boolean }[];
  assert.equal(cad!.big, "Weekly");
  assert.match(cad!.small, /59 of the last 59 uploads came 7 days apart/);
  assert.equal(level!.estimate, true);
  assert.match(level!.big, /^~10,000$/);
  assert.match(top!.big, /^\d+\.\d×$/);
  assert.match(top!.small, /breakout \(3× normal views\)/);
  const transcripts = r.figures[3];
  assert.equal(transcripts?.id, "transcripts-read");
  assert.equal(transcripts && "notMeasured" in transcripts ? transcripts.notMeasured : "", "transcripts read not measured");
});

test("cadence: an undated upload between two dated ones does not read as a two-week gap", () => {
  // Weekly uploads; every third video has no date (67% dated, under the 80% needed).
  const sparse = channel(60, (j) => Math.round(10_000 * wob(j)), (j) => (j % 3 === 1 ? { publishedAt: undefined } : {}));
  const sparseReport = buildReport(teardownChannel(sparse, { now: NOW }));
  const cadenceGap = sparseReport.notMeasured.find((line) => line.part === "Cadence");
  assert.match(cadenceGap?.reason ?? "", /fewer than 80% of long-form videos have an exact date/);
  assert.equal(sparseReport.figures.some((figure) => !("notMeasured" in figure) && figure.small?.includes("Not measured")), false);
  // Every sixth video undated (83% dated): still weekly, and the gaps that span one count per upload.
  const most = channel(60, (j) => Math.round(10_000 * wob(j)), (j) => (j % 6 === 1 ? { publishedAt: undefined } : {}));
  const [cad2] = buildReport(teardownChannel(most, { now: NOW })).figures as { id: string; big: string; small: string }[];
  assert.equal(cad2!.big, "Weekly");
  assert.match(cad2!.small, /59 of the last 59 uploads came 7 days apart/);
});

test("timeline: on the date axis an undated video sits between its dated neighbours, inside the chart", async () => {
  const { xValues, timelineSvg } = await import("../src/report/timeline-svg.ts");
  // 10 weekly videos, 2 without a date (80% dated, so the date axis is used).
  const s = channel(10, (j) => 1_000 + j, (j) => (j === 3 || j === 7 ? { publishedAt: undefined } : {}));
  const tl = buildReport(teardownChannel(s, { now: NOW })).timeline;
  assert.equal(tl.axis, "date");
  const xs = xValues(tl);
  for (let i = 1; i < xs.length; i++) assert.ok(xs[i]! > xs[i - 1]!, `upload order kept at ${i}`);
  const dated = tl.points.map((p) => p.date).filter((x): x is string => !!x).map((x) => Date.parse(x));
  for (const x of xs) assert.ok(x >= Math.min(...dated) && x <= Math.max(...dated));
  const cx = [...timelineSvg(tl).matchAll(/<circle cx="([\d.]+)"/g)].map((m) => Number(m[1]));
  assert.equal(cx.length, 10);
  for (const x of cx) assert.ok(x >= 60 && x <= 1080, `x ${x} inside the chart`);
  for (let i = 1; i < cx.length; i++) assert.ok(cx[i]! > cx[i - 1]!, `circles keep upload order at ${i}`);
  assert.ok(cx[0]! < 100 && cx.at(-1)! > 1040, "dated points span the chart");
});

test("test 7: the HTML has one inline script, no external source, no image data; hostile titles are escaped; CSP is set", async () => {
  const { renderHtml } = await import("../src/report/html.ts");
  const hostile = channel(40, (j) => Math.round((j === 20 ? 50_000 : 5_000) * wob(j)), (j) => (j === 20 ? { title: `<script>alert(1)</script>"><img src=x onerror=alert(2)>` } : {}));
  const html = renderHtml(buildReport(teardownChannel(hostile, { now: NOW })), { markdown: "## x\n<script>" });
  assert.equal((html.match(/<script/gi) ?? []).length, 1);
  assert.doesNotMatch(html, /<script[^>]+src=/i);
  assert.doesNotMatch(html, /<img/i);
  assert.doesNotMatch(html, /data:image|i\.ytimg\.com/);
  assert.doesNotMatch(html, /<[a-z][^>]*\ssrc=/i, "no tag loads a source");
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;&quot;&gt;&lt;img src=x onerror=alert\(2\)&gt;/);
  assert.match(html, /<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">/);
  for (const href of html.match(/href="[^"]*"/g) ?? []) assert.match(href, /^href="(#(keep|change|next|channel)-(en|vi)|https:\/\/(www\.youtube\.com\/(watch\?v=|channel\/|@)|github\.com\/udify-hq\/unbox-channel|twitter\.com\/intent\/tweet|www\.facebook\.com\/sharer\/sharer\.php|www\.linkedin\.com\/sharing\/share-offsite\/))/, href);
  assert.match(html, /Some labels may be tuned as we learn more\. Patterns are correlations, not causes\. No view or revenue prediction\./);
  assert.equal(html.includes("Labels marked provisional"), false);
  assert.match(html, /Một số cách gọi có thể được chỉnh khi chúng tôi biết thêm\./);
});

test("test 9: the same inputs give byte-identical HTML", async () => {
  const { renderHtml } = await import("../src/report/html.ts");
  const a = renderHtml(buildReport(teardownChannel(withTop, { now: NOW })));
  const b = renderHtml(buildReport(teardownChannel(structuredClone(withTop), { now: NOW })));
  assert.equal(a, b);
});

test("the CLI saves the report in the cache folder, prints its path, and copies it with --html", async () => {
  const { execFileSync } = await import("node:child_process");
  const { existsSync, mkdtempSync, readFileSync: read } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const dir = mkdtempSync(join(tmpdir(), "unbox-report-"));
  const copy = join(dir, "out", "report.html");
  const res = execFileSync(process.execPath, ["src/cli.ts", "channel", "--from", "examples/channels/outliers-channel.json", "--html", copy], { encoding: "utf8", env: { ...process.env, UNBOX_CACHE_DIR: dir }, stdio: ["ignore", "pipe", "pipe"] });
  assert.match(res, /## Views relative/);
  const saved = join(dir, "reports", "UCfictionalVoltBench00000-2026-11-30.html");
  assert.ok(existsSync(saved));
  assert.equal(read(copy, "utf8"), read(saved, "utf8"));
});

test("test 8: the share card shows no performance numbers, hides the channel name by default, and keeps its footer", async () => {
  const { buildCard, cardText, renderCardSvg, CARD_FOOTER } = await import("../src/report/card.ts");
  const examples = ["outliers-channel", "rising-channel", "flat-channel", "fictional-channel"].map((n) => example(n));
  for (const s of [...examples, withTop]) {
    const r = buildReport(teardownChannel(s, { now: NOW }), { frame: { pattern: "[-ing word] a […]", titles: s.videos.slice(0, 12).map((v) => v.id), of: 20 }, keep: [{ id: "r3:hook", text: "Fault or goal named before 0:25", count: [8, 9], kind: "measured", evidence: [] }] });
    const card = buildCard(r, { angle: "I fix things live" });
    const text = cardText(card);
    const svg = renderCardSvg(card);
    for (const out of [text, svg]) {
      assert.doesNotMatch(out.replaceAll("What drives views", ""), /×|views|outperformer|usual level|top videos|above/i);
      assert.ok(!out.includes(s.channel.title), "channel name hidden");
      assert.ok(out.includes(CARD_FOOTER));
    }
    // Every number on the card sits inside an "N of M" or the fixed hook time of the Keep line.
    const numbers = text.replace(/\d+ of \d+/g, "").replace(/0:25/g, "").match(/\d/g);
    assert.equal(numbers, null, text);
    assert.doesNotMatch(svg, /<image/);
    assert.ok(buildCard(r).keep.every((k) => !/more common/.test(k)));
  }
  const shown = buildCard(buildReport(teardownChannel(withTop, { now: NOW })), { showName: true });
  assert.equal(shown.title, "What I learned from Fictional");
  assert.equal(buildCard(buildReport(teardownChannel(withTop, { now: NOW })), { angle: "x".repeat(200) }).angle!.length, 120);
});

test("the share command draws a 1200×630 PNG from the last report and prints the text version", async () => {
  const { execFileSync } = await import("node:child_process");
  const { mkdtempSync, readFileSync: read } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const dir = mkdtempSync(join(tmpdir(), "unbox-share-"));
  const env = { ...process.env, UNBOX_CACHE_DIR: dir };
  execFileSync(process.execPath, ["src/cli.ts", "channel", "--from", "examples/channels/outliers-channel.json"], { env, stdio: "ignore" });
  const out = join(dir, "card.png");
  const text = execFileSync(process.execPath, ["src/cli.ts", "share", "--angle", "My own repairs, live", "--out", out], { env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  assert.match(text, /^What I learned from a channel in my niche/);
  assert.match(text, /My angle: My own repairs, live/);
  const png = read(out);
  assert.deepEqual([...png.subarray(1, 4)], [0x50, 0x4e, 0x47]);
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
  // Given a channel snapshot instead of a saved report, share says so and stops.
  const { spawnSync } = await import("node:child_process");
  const bad = spawnSync(process.execPath, ["src/cli.ts", "share", "--from", "examples/channels/outliers-channel.json"], { env, encoding: "utf8" });
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /is not an Unbox report/);
  const notJson = spawnSync(process.execPath, ["src/cli.ts", "share", "--from", "README.md"], { env, encoding: "utf8" });
  assert.equal(notJson.status, 2);
  assert.match(notJson.stderr, /is not an Unbox report/);
});

/** The two language blocks. The English block ends where the Vietnamese block starts. */
const blocks = (html: string) => {
  const enAt = html.indexOf('<div class="en" lang="en">');
  const viAt = html.indexOf('<div class="vi" lang="vi">');
  assert.ok(enAt >= 0 && viAt > enAt, "both language blocks");
  return { en: html.slice(enAt, viAt), vi: html.slice(viAt) };
};

/**
 * Counts, dates, ratios and en-US grouped figures. A comma is a thousands separator only.
 * A dotted run such as the version stays one token. Ordinals such as "75th" are the English
 * name of a percentile; the glossary prints that name in words, and the measured length is the clock.
 */
const numbersIn = (s: string) => s.replace(/\b\d+(?:st|nd|rd|th)\b/g, "").match(/\d+(?:,\d{3})*(?:\.\d+)*/g) ?? [];
const hasNumber = (hay: string, n: string) => new RegExp(`(?<![\\d.])${n.replace(/[.]/g, "\\.")}(?!\\d|\\.\\d)`).test(hay);

test("test 1: both languages, one checked radio, one inline script, hostile titles escaped in both blocks", () => {
  const hostile = channel(40, (j) => Math.round((j === 20 ? 50_000 : 5_000) * wob(j)), (j) => (j === 20 ? { title: `<script>alert(1)</script>"><img src=x onerror=alert(2)>` } : {}));
  const html = renderHtml(buildReport(teardownChannel(hostile, { now: NOW })), { markdown: "## Most viewed\n<script>" });
  assert.equal((html.match(/<script/gi) ?? []).length, 1);
  assert.doesNotMatch(html, /<script[^>]+src=/i);
  assert.doesNotMatch(html, /<img/i);
  assert.doesNotMatch(html, /data:image|i\.ytimg\.com/);
  assert.doesNotMatch(html, /<[a-z][^>]*\ssrc=/i);
  assert.match(html, /<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">/);
  const radios = [...html.matchAll(/<input\b[^>]*name="unbox-lang"[^>]*>/g)].map((m) => m[0]);
  assert.deepEqual(
    radios.map((r) => r.match(/id="([^"]+)"/)?.[1]),
    ["lang-en", "lang-vi"],
  );
  assert.equal(radios.filter((r) => / checked(?:=|>|\s)/.test(r)).length, 1);
  const inputRule = html.match(/input\[name="unbox-lang"\]\{[^}]*\}/)?.[0] ?? "";
  assert.match(inputRule, /clip:rect\(0,0,0,0\)/);
  assert.doesNotMatch(inputRule, /display:\s*none/);
  const { en, vi } = blocks(html);
  const escaped = "&lt;script&gt;alert(1)&lt;/script&gt;&quot;&gt;&lt;img src=x onerror=alert(2)&gt;";
  assert.ok(en.includes(escaped), "English block escapes the title");
  assert.ok(vi.includes(escaped), "Vietnamese block escapes the title");
  assert.equal(en.includes(hostile.videos.find((v) => v.title.startsWith("<script"))!.title), false);
  assert.equal(vi.includes(hostile.videos.find((v) => v.title.startsWith("<script"))!.title), false);
});

test("test 2: --lang chooses the checked radio; any other value returns 2 and writes nothing", () => {
  const report = buildReport(teardownChannel(withTop, { now: NOW }));
  const def = renderHtml(report);
  const en = renderHtml(report, { lang: "en" });
  const vi = renderHtml(report, { lang: "vi" });
  assert.match(def, /id="lang-en" checked/);
  assert.match(en, /id="lang-en" checked/);
  assert.doesNotMatch(def, /id="lang-vi" checked/);
  assert.match(vi, /id="lang-vi" checked/);
  assert.doesNotMatch(vi, /id="lang-en" checked/);
  assert.equal(def, en);

  const dir = mkdtempSync(join(tmpdir(), "unbox-lang-"));
  const env = { ...process.env, UNBOX_CACHE_DIR: dir };
  const bad = spawnSync(process.execPath, ["src/cli.ts", "channel", "--from", "examples/channels/outliers-channel.json", "--lang", "fr"], { env, encoding: "utf8" });
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /--lang/);
  assert.doesNotMatch(bad.stderr, /[àáạảãâăêôơưđ]/i);
  const written = existsSync(dir) ? readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith(".html") || f.endsWith(".json")) : [];
  assert.deepEqual(written, []);

  const copy = join(dir, "out.html");
  const ok = spawnSync(process.execPath, ["src/cli.ts", "channel", "--from", "examples/channels/outliers-channel.json", "--lang", "vi", "--html", copy], { env, encoding: "utf8" });
  assert.equal(ok.status, 0);
  assert.match(ok.stdout, /## Most viewed/);
  assert.doesNotMatch(ok.stdout, /Nhiều lượt xem nhất/);
  assert.match(readFileSync(copy, "utf8"), /id="lang-vi" checked/);
});

test("test 3: the same digits in both blocks, grouped as en-US", () => {
  const html = renderHtml(buildReport(teardownChannel(withTop, { now: NOW })), { markdown: renderMarkdown(teardownChannel(withTop, { now: NOW })) });
  const { en, vi } = blocks(html);
  for (const n of new Set(numbersIn(en))) assert.ok(hasNumber(vi, n), `missing ${n}`);
  assert.ok(en.includes("10,000") && vi.includes("10,000"));
  assert.ok(en.includes("51,000") && vi.includes("51,000"));
  assert.equal(vi.includes("10.000"), false);
  assert.equal(vi.includes("51.000"), false);
});

test("test 4: channel name and video titles are the same strings in both blocks", () => {
  const html = renderHtml(buildReport(teardownChannel(withTop, { now: NOW })));
  const { en, vi } = blocks(html);
  assert.ok(en.includes("Fictional") && vi.includes("Fictional"));
  for (const v of withTop.videos) {
    assert.ok(en.includes(v.title), v.title);
    assert.ok(vi.includes(v.title), v.title);
  }
});

test("test 5: Vietnamese names the next steps without CLI commands and drops the banned claims", () => {
  const noKey = buildReport(teardownChannel(example("no-dates-channel"), { now: NOW }));
  const withCommands = buildReport(teardownChannel(withTop, { now: NOW }), { commands: { diff: true, video: true, channels: true, mine: true } });
  const vi = blocks(renderHtml(noKey)).vi + blocks(renderHtml(withCommands)).vi;
  assert.match(vi, /YOUTUBE_API_KEY/);
  // The HTML is read by people who may not use a terminal, so steps are named in words, not commands.
  assert.doesNotMatch(vi, /unbox diff --title|unbox video |<code>/);
  assert.match(vi, /So tiêu đề nháp của bạn với kênh này\./);
  assert.match(vi, /https:\/\/github\.com\/udify-hq\/unbox-channel#try-it/);
  assert.match(vi, /Công thức kéo view/);
  assert.doesNotMatch(vi.replaceAll("Công thức kéo view", ""), /công thức|đảm bảo|điểm viral/i);
});

test("test 6: a known trait id uses the glossary; a missing id fails", () => {
  assert.equal(lineLabel("length-below-q25"), "Thời lượng: Thuộc nhóm 25% video ngắn nhất");
  assert.equal(lineLabel("length-above-median"), "Thời lượng: Dài hơn mức giữa của kênh");
  assert.equal(
    TEMPLATES_VI.H3(3, 5, h3Phrase("words-short"), 1, 8),
    "Trong 5 video đứng xa nhất so với mức thường ngày của kênh, 3 video có tiêu đề từ 6 từ trở xuống, so với 1 trên 8 video còn lại",
  );
  assert.equal(
    TEMPLATES_VI.H3(3, 5, h3Phrase("length-below-q25"), 1, 8),
    "Trong 5 video đứng xa nhất so với mức thường ngày của kênh, 3 video nằm trong một phần tư video ngắn nhất của kênh, so với 1 trên 8 video còn lại",
  );
  const report = buildReport(teardownChannel(withTop, { now: NOW }));
  assert.match(blocks(renderHtml(report)).vi, /Thời lượng: Dài hơn mức giữa của kênh/);
  report.keep.push({ id: "trait:missing-trait", text: "Missing", count: [1, 2], kind: "measured", evidence: [] });
  assert.throws(() => renderHtml(report), /missing-trait/);
  assert.throws(() => h3Phrase("missing-trait"), /missing-trait/);
});

test("test 7: not-english is still about the titles, in both languages", () => {
  const titles = channel(30, (j) => Math.round(5_000 * wob(j)), (j) => ({ title: `Sửa máy cũ ${j}` }));
  const html = renderHtml(buildReport(teardownChannel(titles, { now: NOW })), { markdown: renderMarkdown(teardownChannel(titles, { now: NOW })) });
  const { en, vi } = blocks(html);
  assert.match(en, /titles are not in English/);
  assert.match(vi, /tiêu đề không phải tiếng Anh/);
  assert.match(vi, /Chưa có việc gì bạn cần làm: đo các ngôn ngữ khác của tiêu đề sẽ có sau/);
  assert.doesNotMatch(vi, /báo cáo không thể là tiếng Việt|không viết được báo cáo bằng tiếng Việt/);
});

test("test 8: the same inputs and the same lang are byte-identical, and the locale is not read", () => {
  const a = renderHtml(buildReport(teardownChannel(withTop, { now: NOW })), { lang: "vi" });
  const b = renderHtml(buildReport(teardownChannel(structuredClone(withTop), { now: NOW })), { lang: "vi" });
  assert.equal(a, b);
  for (const file of ["src/report/html.ts", "src/report/wording.ts", "src/report/timeline-svg.ts", "src/report/headline.ts", "src/report/unlock.ts", "src/report/build.ts"]) {
    const src = readFileSync(file, "utf8");
    assert.doesNotMatch(src, /toLocaleString\(\s*\)/, file);
    assert.doesNotMatch(src, /toLocaleDateString|navigator\.language/, file);
  }
});

test("test 9: print hides the other language, and the test reads the print stylesheet", () => {
  const html = renderHtml(buildReport(teardownChannel(withTop, { now: NOW })));
  const print = html.match(/@media print\{([\s\S]*?)\n\}/)?.[1] ?? html.slice(html.indexOf("@media print"));
  assert.match(print, /#lang-en:checked ~ \.report \.vi\{display:none !important\}/);
  assert.match(print, /#lang-vi:checked ~ \.report \.en\{display:none !important\}/);
  assert.equal(print.includes("@media"), false);
  assert.doesNotMatch(html, /<details[^>]*>\s*<div class="(?:en|vi)"/);
});

test("test 10: weekday names come from getUTCDay, not from the machine locale", () => {
  const sunday = Date.parse("2026-11-29T00:00:00Z");
  assert.equal(new Date(sunday).getUTCDay(), 0);
  const sundayChannel: ChannelSnapshot = {
    channel: { id: "UCfictional0000000000000", title: "Fictional Sunday" },
    source: "youtube-data-api",
    fetchedAt: new Date(NOW).toISOString(),
    videos: Array.from({ length: 16 }, (_, i): Video => ({
      id: `vid${String(i).padStart(8, "0")}`,
      title: `Fictional Sunday video ${i}`,
      durationSeconds: 700,
      views: 5_000,
      publishedAt: new Date(sunday - i * 7 * DAY).toISOString(),
    })),
  };
  for (const v of sundayChannel.videos) assert.equal(new Date(v.publishedAt!).getUTCDay(), 0);
  const { en, vi } = blocks(renderHtml(buildReport(teardownChannel(sundayChannel, { now: NOW }))));
  assert.match(en, new RegExp(`${WEEKDAYS_EN[0]}s, \\d+ of the last \\d+ uploads came \\d+ days apart`));
  assert.match(vi, new RegExp(`${WEEKDAYS_VI[0]}, \\d+ trên \\d+ lần đăng gần nhất cách nhau \\d+ ngày`));
  assert.equal(WEEKDAYS_VI[0], "Chủ Nhật");
  assert.equal(WEEKDAYS_EN[0], "Sunday");
});

test("test 11: one bilingual file for 500 fictional videos stays under 1 MB", () => {
  const big = channel(500, (j) => Math.round((1_000 + (j % 50) * 100) * wob(j)));
  const files = [
    renderHtml(buildReport(teardownChannel(big, { now: NOW })), { lang: "vi" }),
    renderHtml(buildReport(teardownChannel(example("flat-channel"), { now: NOW }))),
    renderHtml(buildReport(teardownChannel(example("small-channel"), { now: NOW }))),
  ];
  for (const html of files) {
    const bytes = Buffer.byteLength(html);
    assert.ok(bytes < 1_000_000, `${bytes} bytes`);
    assert.ok(html.includes('lang="vi"') && html.includes('lang="en"'));
  }
});

test("the report stays light, including when a dark colour scheme is preferred", () => {
  const html = renderHtml(buildReport(teardownChannel(withTop, { now: NOW })), { markdown: "# Evidence body\n" });
  const css = html.slice(html.indexOf("<style>"), html.indexOf("</style>"));
  assert.match(css, /--bg:#f6f4ef/);
  assert.match(css, /color-scheme:light/);
  assert.equal(css.includes("#0d1f4a"), false);
  assert.equal(css.includes("prefers-color-scheme"), false);
  assert.match(css, /--ink:#1c2433/);
});

test("Evidence and Bằng chứng start closed, and print still opens every details element", () => {
  const html = renderHtml(buildReport(teardownChannel(withTop, { now: NOW })), { markdown: renderMarkdown(teardownChannel(withTop, { now: NOW })) });
  const { en, vi } = blocks(html);
  const enDetails = en.match(/<details class="evidence-block"[^>]*>/)?.[0] ?? "";
  const viDetails = vi.match(/<details class="evidence-block"[^>]*>/)?.[0] ?? "";
  assert.equal(enDetails, `<details class="evidence-block">`);
  assert.equal(viDetails, `<details class="evidence-block">`);
  assert.match(en, /<summary><h2>Evidence<\/h2><\/summary>/);
  assert.match(vi, /<summary><h2>Bằng chứng<\/h2><\/summary>/);
  assert.match(en, /Most viewed/);
  assert.match(vi, /Nhiều lượt xem nhất/);
  const withoutMarkdown = renderHtml(buildReport(teardownChannel(withTop, { now: NOW })));
  assert.equal(blocks(withoutMarkdown).en.includes("<h2>Evidence</h2>"), false);
  const print = html.match(/@media print\{([\s\S]*?)\n\}/)?.[1] ?? "";
  assert.match(print, /details,details>\*\{display:block !important\}/);
});

test("the timeline chart is drawn for the light card, and standouts stay magenta", async () => {
  const { timelineSvg } = await import("../src/report/timeline-svg.ts");
  const step = channel(60, (j) => Math.round((j < 33 ? 1_900 : 6_200) * wob(j)), (j) => ({ durationSeconds: j % 7 === 0 ? 1_500 : 650 }));
  const risen = timelineSvg(buildReport(teardownChannel(step, { now: NOW })).timeline);
  const topped = timelineSvg(buildReport(teardownChannel(withTop, { now: NOW })).timeline);
  for (const svg of [risen, topped]) {
    for (const old of ["#a9b6dc", "#2b3f80", "#5b6fb5", "#8fa2e6", "#5fe0a8", "#ffd166"]) assert.equal(svg.toLowerCase().includes(old), false, old);
  }
  assert.match(topped, /#e8175d/);
  assert.match(topped, /#4a5568/);
  assert.match(topped, /#1b7a45/);
  assert.match(risen, /#8a5a12/);
});

test("the share card uses the light report colours and still hides the reference channel", async () => {
  const { buildCard, renderCardSvg } = await import("../src/report/card.ts");
  const report = buildReport(teardownChannel(withTop, { now: NOW }));
  const svg = renderCardSvg(buildCard(report, { angle: "Live repairs" }));
  assert.equal(svg.includes("#0d1f4a"), false);
  assert.equal(svg.includes("#a9b6dc"), false);
  assert.match(svg, /fill="#f6f4ef"/);
  assert.match(svg, /fill="#1c2433"/);
  assert.equal(svg.includes(withTop.channel.title), false);
  assert.doesNotMatch(svg, /<image/);
});

test("test 12: Vietnamese evidence uses the glossary, and the English block keeps Most viewed", () => {
  const report = buildReport(teardownChannel(withTop, { now: NOW }));
  const line = report.keep[0]!;
  line.more = 3;
  const title = line.evidence[0]!.title;
  const ratio = line.evidence[0]!.ratio!;
  const html = renderHtml(report, { markdown: renderMarkdown(teardownChannel(withTop, { now: NOW })) });
  const { en, vi } = blocks(html);
  assert.match(en, /Most viewed/);
  assert.match(en, /and 3 more/);
  assert.match(vi, /Bằng chứng/);
  assert.match(vi, /Nhiều lượt xem nhất/);
  assert.match(vi, /và còn 3 nữa/);
  assert.equal(vi.includes(title), true);
  assert.ok(hasNumber(vi, ratio.toFixed(1)));
  assert.doesNotMatch(vi, /Most viewed/);
});

test("test 13: every H3 phrase starts with a lowercase letter", () => {
  // Reads the H3-phrase column only. The length-below-q25 label starts with a capital on purpose.
  const phrases = Object.entries(H3_PHRASE);
  assert.ok(phrases.length >= 8);
  for (const [id, phrase] of phrases) {
    const first = [...phrase][0] ?? "";
    assert.equal(first, first.toLocaleLowerCase("vi"), `${id}: ${phrase}`);
  }
  assert.equal(H3_PHRASE["length-below-q25"], "nằm trong một phần tư video ngắn nhất của kênh");
});
