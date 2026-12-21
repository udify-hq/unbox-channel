// Fictional channels only. Spec: design/specs/2026-12-17-plain-copy.md
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { buildReport } from "../src/report/build.ts";
import { renderHtml } from "../src/report/html.ts";
import { NOT_IN_THIS_VERSION_VI } from "../src/report/wording.ts";
import type { BreakdownResult } from "../src/signals/breakdown.ts";
import type { NextVideoIdeas } from "../src/signals/next-video-ideas.ts";
import { teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-01T00:00:00Z");
const example = (name: string) => JSON.parse(readFileSync(`examples/channels/${name}.json`, "utf8")) as ChannelSnapshot;

const channel = (n: number, gapDays: number): ChannelSnapshot => ({
  channel: { id: "UCfictional0000000000000", title: "Fictional Daily" },
  source: "youtube-data-api",
  fetchedAt: new Date(NOW).toISOString(),
  videos: Array.from({ length: n }, (_, i): Video => ({
    id: `vid${String(i).padStart(8, "0")}`,
    title: `Fictional video ${i}`,
    durationSeconds: 700,
    views: 5_000,
    publishedAt: new Date(NOW - (40 + gapDays * i) * DAY).toISOString(),
  })),
});

const viOf = (html: string) => html.slice(html.indexOf('<div class="vi"'));
const enOf = (html: string) => html.slice(html.indexOf('<div class="en"'), html.indexOf('<div class="vi"'));

test("one-day gaps say a day apart, and a measured cadence names the month", () => {
  const daily = buildReport(teardownChannel(channel(14, 1), { now: NOW }));
  const cadence = daily.figures.find((figure) => figure.id === "cadence" && !("notMeasured" in figure));
  assert.ok(cadence && !("notMeasured" in cadence));
  assert.match(cadence.small, /of the last \d+ uploads came a day apart/);
  assert.doesNotMatch(cadence.small, /1 days/);
  assert.match(daily.lead.join(" "), /Posts almost every day \(since \w+ \d{4}\)\./);
  const html = renderHtml(daily);
  assert.match(viOf(html), /lần đăng gần nhất cách nhau 1 ngày/);
});

test("figure cards never say Not measured, and the list has one period", () => {
  const report = buildReport(teardownChannel(example("small-channel"), { now: NOW }));
  const html = renderHtml(report);
  const cards = enOf(html).match(/<div class="figs">[\s\S]*?<\/div>/)?.[0] ?? "";
  assert.doesNotMatch(cards, /Not measured/);
  assert.equal(cards.includes(".."), false);
  const about = enOf(html).split("<h2>About these numbers</h2>")[1] ?? "";
  assert.ok(about.length > 0);
  assert.doesNotMatch(about, /Not measured: Not measured/);
  assert.doesNotMatch(about, /needed\.\./);
  assert.doesNotMatch(about, /Nothing for you to do/);
});

test("the plain section titles name an empty section in About these numbers", () => {
  // Spec 2026-12-21-report-one-fact-once, item 4: an empty section is not drawn; its reason is listed at the end.
  const html = renderHtml(buildReport(teardownChannel(example("small-channel"), { now: NOW })));
  const en = enOf(html);
  assert.match(en, /<b>What drives views<\/b>: No clear pattern among top videos yet\./);
  assert.match(en, /<b>Channel playbook<\/b>: No playbook pattern yet\./);
  assert.match(en, /<b>Next video patterns<\/b>/);
  assert.doesNotMatch(en, /No step to take in this version/);
  assert.doesNotMatch(en, /No clear inflection\./);
  const estimate = en.match(/Our estimate, not YouTube's numbers\./g) ?? [];
  assert.ok(estimate.length <= 1);
  const vi = viOf(html);
  assert.match(vi, /<b>Công thức kéo view<\/b>/);
  assert.match(vi, /<b>Khuôn mẫu &amp; dấu ấn kênh<\/b>: Chưa thấy khuôn mẫu\./);
  assert.match(vi, /<b>Mẫu cho video tiếp theo<\/b>/);
});

test("the extension surface hides CLI and agent hints, and the CLI says the evidence hint in words", () => {
  const report = buildReport(teardownChannel(example("small-channel"), { now: NOW }));
  const ideas: NextVideoIdeas = {
    ideas: [],
    empty: "No idea with enough evidence. Not measured: 6 long-form videos, 10 needed. More channels, or the same breakdown with --more 10, would add evidence.",
  };
  const nextVideoIdeas = { ideas, breakdown: { keep: [], change: [], notToCopy: [] } as unknown as BreakdownResult };
  const cli = enOf(renderHtml(report, { nextVideoIdeas }));
  const extension = enOf(renderHtml(report, { nextVideoIdeas, surface: "extension" }));
  const viaOrg = enOf(renderHtml(report, { nextVideoIdeas, orgLinks: false }));
  assert.match(cli, /a breakdown of more videos/);
  assert.doesNotMatch(cli, /--more/);
  for (const en of [extension, viaOrg]) {
    assert.doesNotMatch(en, /--more/);
    assert.doesNotMatch(en, /What thumbnails show/);
    assert.doesNotMatch(en, /Claude Code/);
    assert.doesNotMatch(en, /<code>unbox /);
    assert.match(en, /Not enough to suggest a topic yet/);
  }
});

test("the Vietnamese block has no English fallback from the word list", () => {
  for (const name of ["small-channel", "flat-channel", "no-dates-channel", "outliers-channel"]) {
    const html = renderHtml(buildReport(teardownChannel(example(name), { now: NOW })), { lang: "vi" });
    const vi = viOf(html);
    for (const word of ["Not measured", "provisional", "Titles", "Up to", "needed"]) {
      assert.equal(vi.includes(word), false, `${name} still has ${word}`);
    }
    const report = buildReport(teardownChannel(example(name), { now: NOW }));
    for (const item of report.notInThisVersion) {
      assert.equal(typeof NOT_IN_THIS_VERSION_VI[item], "string", `${name} has no Vietnamese line for ${item}`);
    }
  }
});
