// Channels and videos are invented. No real channel or video is named.
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildReport } from "../src/report/build.ts";
import { TEMPLATES, TEMPLATES_VI } from "../src/report/headline.ts";
import { renderHtml } from "../src/report/html.ts";
import { renderMarkdown, teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-01T00:00:00Z");

const video = (id: string, over: Partial<Video> = {}): Video => ({
  id,
  title: `Fictional ${id} notes`,
  durationSeconds: 700,
  views: 2_100,
  publishedAt: "2007-04-12T00:00:00.000Z",
  ...over,
});

const snapshot = (videos: Video[]): ChannelSnapshot => ({
  channel: { id: "UCfictional0000000000000", title: "Fictional Harbour" },
  source: "youtube-data-api",
  fetchedAt: new Date(NOW).toISOString(),
  videos,
});

const shorts = (n: number): Video[] =>
  Array.from({ length: n }, (_, i) =>
    video(`short${String(i).padStart(4, "0")}`, {
      durationSeconds: 45,
      publishedAt: new Date(Date.parse("2007-05-01T00:00:00Z") + i * DAY).toISOString(),
    }),
  );

const enOf = (html: string) => html.slice(html.indexOf('<div class="en"'), html.indexOf('<div class="vi"'));
const viOf = (html: string) => html.slice(html.indexOf('<div class="vi"'));

test("H7 never calls a channel too new, in English or Vietnamese", () => {
  assert.equal(TEMPLATES.H7(true), "Not enough long-form videos to compare views yet. Here's what we can already tell.");
  assert.equal(TEMPLATES.H7(false), "Not enough long-form videos to compare views yet.");
  assert.equal(TEMPLATES.H7(true).includes("Too new"), false);
  assert.equal(TEMPLATES.H7(false).includes("Too new"), false);
  assert.equal(TEMPLATES_VI.H7(true), "Kênh còn ít video để so lượt xem. Đây là những gì đã thấy được.");
  assert.equal(TEMPLATES_VI.H7(false), "Kênh còn ít video để so lượt xem.");
});

test("an established Shorts-heavy channel with 1 long-form video is not called too new", () => {
  const snap = snapshot([video("long0001"), ...shorts(109)]);
  const teardown = teardownChannel(snap, { now: NOW });
  const report = buildReport(teardown);
  const md = renderMarkdown(teardown);
  const html = renderHtml(report, { markdown: md });
  const en = enOf(html);
  const vi = viOf(html);

  assert.equal(teardown.videos, 1);
  assert.equal(teardown.excluded.shorts, 109);
  assert.equal(report.headline.template, "H7");
  assert.match(report.headline.text, /^Not enough long-form videos to compare views yet/);
  assert.equal(report.headline.text.includes("Too new"), false);
  assert.equal(html.includes("Too new"), false);
  assert.match(en, /Not enough long-form videos to compare views yet/);
  assert.match(vi, /Kênh còn ít video để so lượt xem/);
  assert.match(en, /1 long-form video \(109 Shorts are not counted\)/);
  assert.equal(en.includes("· 1 long-form videos"), false);
  assert.match(vi, /1 video dài \(109 Shorts không được tính\)/);
  assert.match(md, /1 long-form video \(109 Shorts are not counted\)/);
  assert.equal(md.includes("Long-form videos counted: 1"), false);
  assert.match(md, /Measured on 1 long-form title\./);
  assert.equal(md.includes("1 long-form titles"), false);
  assert.match(md, /1 long-form video\./);
  assert.equal(md.includes("1 long-form videos."), false);
  assert.equal(md.includes("1 long-form videos,"), false);
  assert.match(md, /No repeated title frame \(1 title\)\./);
});

test("one excluded Short uses the singular note", () => {
  const snap = snapshot([video("long0001"), video("short0001", { durationSeconds: 45 })]);
  const teardown = teardownChannel(snap, { now: NOW });
  const report = buildReport(teardown);
  const html = renderHtml(report, { markdown: renderMarkdown(teardown) });
  assert.equal(teardown.excluded.shorts, 1);
  assert.match(enOf(html), /1 long-form video \(1 Short is not counted\)/);
  assert.match(viOf(html), /1 video dài \(1 Short không được tính\)/);
  assert.match(renderMarkdown(teardown), /1 long-form video \(1 Short is not counted\)/);
});

test("a small channel with few long-form videos and no Shorts stays quiet about Shorts", () => {
  const one = snapshot([video("long0001", { publishedAt: new Date(NOW - 40 * DAY).toISOString() })]);
  const two = snapshot([
    video("long0002", { publishedAt: new Date(NOW - 40 * DAY).toISOString(), views: 4_000 }),
    video("long0001", { publishedAt: new Date(NOW - 47 * DAY).toISOString(), views: 1_000 }),
  ]);
  const oneReport = buildReport(teardownChannel(one, { now: NOW }));
  const twoReport = buildReport(teardownChannel(two, { now: NOW }));
  const oneHtml = renderHtml(oneReport, { markdown: renderMarkdown(oneReport.teardown) });
  const twoHtml = renderHtml(twoReport, { markdown: renderMarkdown(twoReport.teardown) });
  const oneMd = renderMarkdown(oneReport.teardown);
  const twoMd = renderMarkdown(twoReport.teardown);

  assert.equal(oneReport.teardown.excluded.shorts, 0);
  assert.equal(oneReport.headline.text.includes("Too new"), false);
  assert.match(enOf(oneHtml), /· 1 long-form video/);
  assert.equal(enOf(oneHtml).includes("· 1 long-form videos"), false);
  assert.equal(enOf(oneHtml).includes("Shorts are not counted"), false);
  assert.equal(viOf(oneHtml).includes("Shorts không được tính"), false);
  assert.match(oneMd, /Long-form video counted: 1 \(left out: 0 Shorts\)\./);
  assert.equal(oneMd.includes("Shorts are not counted"), false);
  assert.match(oneMd, /Measured on 1 long-form title\./);
  assert.match(oneMd, /1 long-form video\./);

  assert.match(enOf(twoHtml), /· 2 long-form videos/);
  assert.equal(enOf(twoHtml).includes("2 long-form video "), false);
  assert.match(twoMd, /Long-form videos counted: 2 \(left out: 0 Shorts\)\./);
  assert.match(twoMd, /Measured on 2 long-form titles\./);
});
