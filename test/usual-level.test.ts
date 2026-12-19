// Channels and videos are invented. No real channel or video is named.
import assert from "node:assert/strict";
import { test } from "node:test";
import { SHORTS_MAX_SECONDS, USUAL_LEVEL } from "../src/config.ts";
import { EXPLAIN } from "../src/explain.ts";
import { usualLevel, type UsualLevel } from "../src/signals/usual-level.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-01T00:00:00Z");
const ago = (days: number) => new Date(NOW - days * DAY).toISOString();

/** n long-form videos, newest first, one a week, the newest 40 days old. views(i): i = 0 is the newest. */
const channel = (n: number, views: (i: number) => number | undefined, over: (i: number) => Partial<Video> = () => ({})): ChannelSnapshot => ({
  channel: { id: "UCfictional0000000000000", title: "Fictional" },
  source: "youtube-data-api",
  videos: Array.from({ length: n }, (_, i) => {
    const v: Video = { id: `vid${String(i).padStart(8, "0")}`, title: `Fictional video ${i}`, durationSeconds: 600, publishedAt: ago(40 + 7 * i) };
    const views_ = views(i);
    if (views_ !== undefined) v.views = views_;
    return { ...v, ...over(i) };
  }),
});

const total = (u: UsualLevel) => u.measuredCount + Object.values(u.excluded).reduce((a, b) => a + b, 0);
const check = (s: ChannelSnapshot, u: UsualLevel) => assert.equal(total(u), s.videos.length, "every video is counted exactly once");

test("the thresholds are the ones in the approved spec", () => {
  assert.deepEqual(USUAL_LEVEL, { window: 10, minPerSide: 5, minEligible: 20, minAgeDays: 28, minUsualLevel: 100 });
  for (const key of Object.keys(USUAL_LEVEL)) assert.match(EXPLAIN["usual-level"]!, new RegExp(String(USUAL_LEVEL[key as keyof typeof USUAL_LEVEL])), key);
  assert.match(EXPLAIN["usual-level"]!, new RegExp(`over ${SHORTS_MAX_SECONDS} seconds`));
});

test("case 1: a flat channel gives ratios close to 1, in a stable order", () => {
  const s = channel(40, (i) => 10_000 + (i % 3) * 100);
  const u = usualLevel(s, NOW);
  check(s, u);
  assert.equal(u.measured, true);
  assert.equal(u.measuredCount, 30);
  assert.ok(u.videos.every((v) => v.ratio > 0.97 && v.ratio < 1.03), "close to 1");
  for (let i = 1; i < u.videos.length; i++) {
    const [a, b] = [u.videos[i - 1]!, u.videos[i]!];
    assert.ok(a.ratio > b.ratio || (a.ratio === b.ratio && a.id < b.id), "sorted by ratio, then id");
  }
});

test("case 2: 19 long-form videos use the small-channel comparison", () => {
  const s = channel(19, () => 5_000);
  const u = usualLevel(s, NOW);
  check(s, u);
  assert.equal(u.measured, true);
  assert.equal(u.videos.length, 19);
  assert.ok(u.videos.every((video) => video.usualLevel === 5_000 && video.ratio === 1));
});

test("case 3: a video from 3 days ago is neither listed nor a neighbour", () => {
  const s = channel(31, (i) => (i === 0 ? 50 : 10_000), (i) => (i === 0 ? { publishedAt: ago(3) } : {}));
  const u = usualLevel(s, NOW);
  check(s, u);
  assert.equal(u.excluded.tooRecentOrAgeUnknown, 1);
  assert.ok(!u.videos.some((v) => v.id === "vid00000000"));
  assert.ok(u.videos.every((v) => v.usualLevel === 10_000), "the low recent views never pull a usual level down");
});

test("case 4: undated videos take their age from newer dated ones", () => {
  // Newest two are dated 5 and 10 days ago; the next two have no date and nothing newer is old enough.
  // Video 4 is dated 40 days ago, so every undated video after it is old enough.
  const s = channel(40, () => 8_000, (i) => (i === 0 ? { publishedAt: ago(5) } : i === 1 ? { publishedAt: ago(10) } : i === 4 ? { publishedAt: ago(40) } : { publishedAt: undefined }));
  for (const v of s.videos) if (v.publishedAt === undefined) delete v.publishedAt;
  const u = usualLevel(s, NOW);
  check(s, u);
  assert.equal(u.excluded.tooRecentOrAgeUnknown, 4);
  assert.equal(u.eligible, 36);
});

test("case 5: Shorts and videos of unknown length are never listed or neighbours", () => {
  const s = channel(36, (i) => (i % 6 === 0 ? 1_000_000 : 10_000), (i) => (i % 6 === 0 ? (i % 12 === 0 ? { durationSeconds: 45 } : { durationSeconds: undefined }) : {}));
  for (const v of s.videos) if (v.durationSeconds === undefined) delete v.durationSeconds;
  const u = usualLevel(s, NOW);
  check(s, u);
  assert.equal(u.excluded.short, 3);
  assert.equal(u.excluded.lengthUnknown, 3);
  assert.ok(u.videos.every((v) => v.views === 10_000 && v.usualLevel === 10_000));
});

test("hidden views are left out and counted under the first reason that applies", () => {
  const s = channel(30, (i) => (i === 3 || i === 4 ? undefined : 9_000), (i) => (i === 4 ? { durationSeconds: 30 } : {}));
  const u = usualLevel(s, NOW);
  check(s, u);
  assert.equal(u.excluded.viewsUnknown, 1);
  assert.equal(u.excluded.short, 1, "a Short with hidden views is counted as a Short only");
});

test("case 6: on a steady rise every measured ratio is between 0.9 and 1.1, and 5 at each end are not measured", () => {
  const n = 50;
  const s = channel(n, (i) => 1_000 + 200 * (n - 1 - i));
  const u = usualLevel(s, NOW);
  check(s, u);
  assert.equal(u.excluded.tooCloseToEdge, 10);
  assert.equal(u.measuredCount, 40);
  assert.ok(u.videos.every((v) => v.ratio >= 0.9 && v.ratio <= 1.1), u.videos.map((v) => v.ratio.toFixed(2)).join(" "));
  const ids = new Set(u.videos.map((v) => v.id));
  for (const i of [0, 4, 45, 49]) assert.ok(!ids.has(`vid${String(i).padStart(8, "0")}`));
  assert.equal(u.videos.find((v) => v.id === "vid00000005")!.neighbours, 10, "k = 5 next to the newest end");
  assert.equal(u.videos.find((v) => v.id === "vid00000020")!.neighbours, 20);
});

test("case 7: with no dated video a 30-video channel is a small sample, and the videos stay in", () => {
  const s = channel(30, () => 7_000, () => ({ publishedAt: undefined }));
  for (const v of s.videos) delete v.publishedAt;
  const u = usualLevel(s, NOW);
  check(s, u);
  assert.equal(u.measured, true);
  assert.equal(u.videos.length, 30);
  assert.equal(u.videos.every((video) => video.earlyViews !== true), true);
});

test("case 8: a usual level under 100 views gives no ratio", () => {
  const s = channel(30, (i) => (i < 15 ? 5_000 : 50));
  const u = usualLevel(s, NOW);
  check(s, u);
  assert.ok(u.excluded.usualLevelUnder100 > 0);
  assert.ok(u.videos.every((v) => v.usualLevel >= 100));
});

test("case 9: the same snapshot and now give the same result", () => {
  const s = channel(45, (i) => 3_000 + ((i * 7919) % 5000));
  assert.deepEqual(usualLevel(s, NOW), usualLevel(structuredClone(s), NOW));
  assert.equal(JSON.stringify(usualLevel(s, NOW)), JSON.stringify(usualLevel(s, NOW)));
});

test("a video well above its neighbours gets a high ratio and comes first", () => {
  const s = channel(40, (i) => (i === 20 ? 120_000 : 10_000));
  const u = usualLevel(s, NOW);
  assert.equal(u.videos[0]!.id, "vid00000020");
  assert.equal(u.videos[0]!.ratio, 12);
});
