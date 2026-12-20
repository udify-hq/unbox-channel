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
  assert.match(viOf(html), /Đăng gần như mỗi ngày \(từ \d+\/\d{4}\)\./);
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

test("the three rows use the plain titles, including when a column is empty", () => {
  const html = renderHtml(buildReport(teardownChannel(example("small-channel"), { now: NOW })));
  const en = enOf(html);
  assert.match(en, /What drives views/);
  assert.match(en, /Channel playbook/);
  assert.match(en, /Next video ideas/);
  assert.match(en, /No playbook pattern yet\./);
  assert.doesNotMatch(en, /No step to take in this version/);
  assert.doesNotMatch(en, /No clear inflection\./);
  const estimate = en.match(/Our estimate, not YouTube's numbers\./g) ?? [];
  assert.ok(estimate.length <= 1);
  const vi = viOf(html);
  assert.match(vi, /Điểm chung của video nhiều lượt xem/);
  assert.match(vi, /Khuôn mẫu & dấu ấn kênh/);
  assert.match(vi, /Bản thiết kế video tiếp theo/);
  assert.match(vi, /Chưa thấy khuôn mẫu\./);
});

test("the extension surface hides CLI and agent hints, and the CLI keeps the evidence hint", () => {
  const report = buildReport(teardownChannel(example("small-channel"), { now: NOW }));
  const ideas: NextVideoIdeas = {
    ideas: [],
    empty: "No idea with enough evidence. Not measured: 6 long-form videos, 10 needed. More channels, or the same breakdown with --more 10, would add evidence.",
  };
  const nextVideoIdeas = { ideas, breakdown: { keep: [], change: [], notToCopy: [] } as unknown as BreakdownResult };
  const cli = enOf(renderHtml(report, { nextVideoIdeas }));
  const extension = enOf(renderHtml(report, { nextVideoIdeas, surface: "extension" }));
  const viaOrg = enOf(renderHtml(report, { nextVideoIdeas, orgLinks: false }));
  assert.match(cli, /--more 10/);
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
