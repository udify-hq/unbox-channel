// Channels and videos are invented. No real channel or video is named.
// Spec: design/specs/2026-12-17-few-video-headlines.md
// Layout: design/specs/2026-12-17-one-report-layout.md
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { FEW_VIDEO, USUAL_LEVEL } from "../src/config.ts";
import { buildReport } from "../src/report/build.ts";
import { rhythmEn, rhythmVi, TEMPLATES, TEMPLATES_VI, topVersusEn, topVersusVi } from "../src/report/headline.ts";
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
  assert.equal(TEMPLATES.H7(true), "Not enough long-form videos to compare views yet. Here's what we can already tell.");
  assert.equal(TEMPLATES.H7(false), "Not enough long-form videos to compare views yet.");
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
  assert.match(html, /Các lần đăng cách nhau 7 ngày/);
  assert.equal(html.includes("normal views of the"), false);
  assert.equal(html.includes("No clear pattern:"), false);
});

test("one video stays quiet: no breakout and no invented median", () => {
  const snap = channel(1, () => 2_100);
  const r = buildReport(teardownChannel(snap, { now: NOW }));
  assert.equal(r.headline.template, "H7");
  assert.match(r.headline.text, /^Not enough long-form videos to compare views yet/);
  assert.equal(r.headline.text.includes("3×"), false);
  assert.equal(r.headline.text.includes("median views"), false);
  assert.equal(r.headline.estimate, false);
  const bullets = (r.fewVideo ?? []).map((b) => b.en).join(" ");
  assert.equal(bullets.includes("median views"), false);
  assert.equal(bullets.includes("3×"), false);
});

test("a measured channel leads with the breakout count, and shows what we can already tell above the usual level", () => {
  const snap = channel(40, (j) => Math.round(5_000 * (1 + (((j * 37) % 11) - 5) / 100)));
  const r = buildReport(teardownChannel(snap, { now: NOW }));
  assert.equal(r.teardown.usualLevel.measured, true);
  assert.ok(r.teardown.usualLevel.eligible >= USUAL_LEVEL.minEligible);
  assert.equal(r.headline.template, "H6");
  assert.match(r.headline.text, /^None of the \d+ videos got 3× this channel's normal views/);
  const bullets = (r.fewVideo ?? []).map((b) => b.en).join(" ");
  assert.match(bullets, /median gap between uploads is 7 days/);
  assert.match(bullets, /median views of the others/);
  assert.match(bullets, /Typical length is 12 minutes/);
  const html = renderHtml(r);
  const sectionAt = html.indexOf("What we can already tell");
  const usualAt = html.indexOf("normal views of the");
  assert.ok(sectionAt >= 0 && usualAt > sectionAt);
  assert.match(html, /Những gì đã thấy được/);
  assert.match(html, /lượt xem thường của/);
  assert.match(html, /Không video nào trong \d+ video có lượt xem gấp 3 lần/);
});

test("a measured channel leaves out a title frame when none repeats", () => {
  const snap = channel(40, (j) => 4_000 + j * 10, (j) => ({ title: `Solo${j} phrase${j} distinct${j}` }));
  const r = buildReport(teardownChannel(snap, { now: NOW }));
  assert.equal(r.teardown.usualLevel.measured, true);
  const bullets = (r.fewVideo ?? []).map((b) => b.en).join(" ");
  assert.match(bullets, /median gap between uploads/);
  assert.equal(bullets.includes("Title frame"), false);
});

test("counts are singular for 1 and plural above that, in English and in Vietnamese", () => {
  assert.equal(rhythmEn({ gapDays: 0 }), "The median gap between uploads is under 1 day.");
  assert.equal(rhythmEn({ gapDays: 1 }), "The median gap between uploads is 1 day.");
  assert.equal(rhythmEn({ gapDays: 7 }), "The median gap between uploads is 7 days.");
  assert.equal(rhythmEn({ gapDays: 14, perMonth: 1 }), "The median gap between uploads is 14 days, about 1 upload a month.");
  assert.equal(rhythmEn({ gapDays: 7, perMonth: 4.7 }), "The median gap between uploads is 7 days, about 4.7 uploads a month.");
  assert.equal(rhythmVi({ gapDays: 0 }), "Các lần đăng cách nhau chưa đầy 1 ngày.");
  assert.equal(rhythmVi({ gapDays: 1 }), "Các lần đăng cách nhau 1 ngày.");
  assert.equal(rhythmVi({ gapDays: 7 }), "Các lần đăng cách nhau 7 ngày.");
  assert.equal(rhythmVi({ gapDays: 1, perMonth: 1 }), "Các lần đăng cách nhau 1 ngày, khoảng 1 lần đăng một tháng.");
  assert.equal(TEMPLATES.H4("A question", 1, 1), "A question, seen in 1 of 1 video");
  assert.equal(TEMPLATES.H4("A question", 8, 10), "A question, seen in 8 of 10 videos");
  assert.equal(TEMPLATES.H5(1, 1, "how X"), '1 of 1 title shares one title frame: "how X"');
  assert.equal(TEMPLATES.H5(11, 27, "how X"), '11 of 27 titles share one title frame: "how X"');
  assert.equal(TEMPLATES.H6(1, 0), "The 1 video did not get 3× this channel's normal views. It shares no title trait we can see yet.");
  assert.equal(TEMPLATES.H6(1, 1), "1 of 1 video got 3× or more this channel's normal views. It shares no title trait we can see yet.");
  assert.equal(TEMPLATES_VI.H6(1, 0), "Video này không có lượt xem gấp 3 lần mức thường của kênh. Chưa thấy điểm chung ở tiêu đề.");
  assert.equal(TEMPLATES_VI.H6(1, 1), "Video này có lượt xem gấp 3 lần trở lên so với mức thường của kênh. Chưa thấy điểm chung ở tiêu đề.");
  const one = { title: "Fictional amber notes", views: 1, median: 1, times: 9, others: 1 };
  assert.equal(topVersusEn(one, false), "The most viewed video has 9× the median views of the other video.");
  assert.match(topVersusEn(one, true), /\(1 view,/);
  assert.equal(topVersusEn({ ...one, views: 9_000, others: 11 }, false), "The most viewed video has 9× the median views of the others.");
  assert.match(topVersusEn({ ...one, views: 9_000, others: 11 }, true), /9,000 views/);
  assert.match(topVersusVi(one, false), /video còn lại\./);
  assert.match(topVersusVi({ ...one, others: 11 }, false), /các video còn lại\./);
});

test("a one-day gap stays singular in the report", () => {
  const base = channel(10, (j) => (j === 9 ? 9_000 : 1_000));
  const snap: ChannelSnapshot = {
    ...base,
    videos: base.videos.map((v, i) => ({ ...v, publishedAt: new Date(NOW - (40 + i) * DAY).toISOString() })),
  };
  const r = buildReport(teardownChannel(snap, { now: NOW }));
  assert.match(r.headline.text, /is 1 day\./);
  assert.equal(r.headline.text.includes("1 days"), false);
  const html = renderHtml(r);
  assert.match(html, /Các lần đăng cách nhau 1 ngày/);
  assert.match(html, /Typical length is 12 minutes/);
  assert.match(html, /Độ dài thường gặp là 12 phút/);
  assert.match(html, /Some labels may be tuned as we learn more\./);
  assert.equal(html.includes("Labels marked provisional"), false);
  assert.match(html, /Một số cách gọi có thể được chỉnh khi chúng tôi biết thêm\./);
});

test("two videos name the other video", () => {
  const r = buildReport(teardownChannel(channel(2, (j) => (j === 1 ? 8_000 : 1_000)), { now: NOW }));
  const bullets = (r.fewVideo ?? []).map((b) => b.en).join(" ");
  assert.match(bullets, /the other video/);
  assert.equal(bullets.includes("the others"), false);
  assert.match((r.fewVideo ?? []).map((b) => b.vi).join(" "), /video còn lại/);
});

test("the example small channel does not lead with the failure reason", () => {
  const snap = JSON.parse(readFileSync("examples/channels/small-channel.json", "utf8")) as ChannelSnapshot;
  const r = buildReport(teardownChannel(snap, { now: NOW }));
  assert.equal(r.headline.text.includes("No clear pattern"), false);
  assert.equal(r.headline.text.includes("needed"), false);
});
