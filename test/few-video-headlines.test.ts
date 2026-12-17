// Channels and videos are invented. No real channel or video is named.
// Spec: design/specs/2026-12-17-few-video-headlines.md
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { FEW_VIDEO, USUAL_LEVEL } from "../src/config.ts";
import { buildReport } from "../src/report/build.ts";
import { TEMPLATES, TEMPLATES_VI } from "../src/report/headline.ts";
import { renderHtml } from "../src/report/html.ts";
import { teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-01T00:00:00Z");

/** n long-form videos, newest first; views(j) with j = 0 the oldest. */
const channel = (n: number, views: (j: number) => number, over: (j: number) => Partial<Video> = () => ({})): ChannelSnapshot => ({
  channel: { id: "UCfictional0000000000000", title: "Fictional" },
  source: "youtube-data-api",
  fetchedAt: new Date(NOW).toISOString(),
  videos: Array.from({ length: n }, (_, i): Video => {
    const j = n - 1 - i;
    return { id: `vid${String(j).padStart(8, "0")}`, title: `Fictional ${["amber", "basin", "cedar", "drift", "ember", "flint", "grove", "harbor", "ivory", "juniper", "keel", "linen", "maple", "noble", "orbit", "pebble", "quartz", "ridge", "spruce", "thorn", "umbra", "violet", "willow", "xenon", "yarrow", "zircon"][j % 26]} notes ${j}`, durationSeconds: 700, views: views(j), publishedAt: new Date(NOW - (40 + 7 * i) * DAY).toISOString(), ...over(j) };
  }),
});

test("glossary rows: a breakout count leads, and a small channel does not lead with a failure", () => {
  assert.equal(FEW_VIDEO.minEligible, USUAL_LEVEL.minEligible);
  assert.equal(TEMPLATES.H6(52, 4), "4 of 52 videos got 3× or more this channel's normal views. They share no title trait we can see yet.");
  assert.equal(TEMPLATES.H6(40, 0), "None of the 40 videos got 3× this channel's normal views. They share no title trait we can see yet.");
  assert.equal(TEMPLATES.H7(true), "Too new to compare views yet. Here's what we can already tell.");
  assert.equal(TEMPLATES.H7(false), "Too new to compare views yet.");
  assert.equal(TEMPLATES_VI.H6(52, 4), "4 trên 52 video có lượt xem gấp 3 lần trở lên so với mức thường của kênh. Chưa thấy điểm chung ở tiêu đề.");
  assert.equal(TEMPLATES_VI.H6(40, 0), "Không video nào trong 40 video có lượt xem gấp 3 lần mức thường của kênh. Chưa thấy điểm chung ở tiêu đề.");
  assert.equal(TEMPLATES_VI.H7(true), "Kênh còn ít video để so lượt xem. Đây là những gì đã thấy được.");
  assert.equal(TEMPLATES_VI.H7(false), "Kênh còn ít video để so lượt xem.");
  for (const s of [TEMPLATES.H2("3.3", "upload 34 of 60"), TEMPLATES.H3(4, 5, "are longer", 6, 22), TEMPLATES.H6(52, 4), TEMPLATES.H7(true)]) {
    assert.equal(s.includes("provisional"), false, s);
    assert.equal(s.includes("No clear pattern"), false, s);
  }
});

test("a channel under the eligible minimum leads with rhythm and the top video, and shows the section", () => {
  const snap = channel(12, (j) => (j === 11 ? 9_000 : 1_000));
  const r = buildReport(teardownChannel(snap, { now: NOW }));
  assert.equal(r.teardown.usualLevel.measured, false);
  assert.equal(r.headline.template, "H8");
  assert.match(r.headline.text, /median gap between uploads is 7 days/);
  assert.match(r.headline.text, /The most viewed video has \d+(\.\d)?× the median views of the others/);
  assert.equal(r.headline.estimate, true);
  assert.equal(r.headline.text.includes("No clear pattern"), false);
  assert.equal(r.headline.text.includes("provisional"), false);
  assert.ok(r.fewVideo && r.fewVideo.length >= 2);
  const html = renderHtml(r);
  assert.match(html, /Our estimate, not YouTube's numbers\./);
  assert.match(html, /Ước tính của Unbox, không phải số của YouTube\./);
  assert.match(html, /What we can already tell/);
  assert.match(html, /Những gì đã thấy được/);
  assert.match(html, /Fictional linen notes 11/);
  assert.match(html, /Khoảng cách trung vị giữa các lần đăng là 7 ngày/);
  assert.equal(html.includes("No clear pattern:"), false);
});

test("one video stays quiet: no breakout and no invented median", () => {
  const snap = channel(1, () => 2_100);
  const r = buildReport(teardownChannel(snap, { now: NOW }));
  assert.equal(r.headline.template, "H7");
  assert.match(r.headline.text, /^Too new to compare views yet/);
  assert.equal(r.headline.text.includes("3×"), false);
  assert.equal(r.headline.text.includes("median views"), false);
  assert.equal(r.headline.estimate, false);
  const bullets = (r.fewVideo ?? []).map((b) => b.en).join(" ");
  assert.equal(bullets.includes("median views"), false);
  assert.equal(bullets.includes("3×"), false);
});

test("a measured flat channel leads with the breakout count, and has no few-video section", () => {
  const snap = channel(40, (j) => Math.round(5_000 * (1 + (((j * 37) % 11) - 5) / 100)));
  const r = buildReport(teardownChannel(snap, { now: NOW }));
  assert.equal(r.teardown.usualLevel.measured, true);
  assert.equal(r.headline.template, "H6");
  assert.match(r.headline.text, /^None of the \d+ videos got 3× this channel's normal views/);
  assert.equal(r.fewVideo, undefined);
  const html = renderHtml(r);
  assert.equal(html.includes("What we can already tell"), false);
  assert.match(html, /Không video nào trong \d+ video có lượt xem gấp 3 lần/);
});

test("the example small channel does not lead with the failure reason", () => {
  const snap = JSON.parse(readFileSync("examples/channels/small-channel.json", "utf8")) as ChannelSnapshot;
  const r = buildReport(teardownChannel(snap, { now: NOW }));
  assert.equal(r.headline.text.includes("No clear pattern"), false);
  assert.equal(r.headline.text.includes("needed"), false);
});
