// Channels and videos are invented. No real channel or video is named.
// Spec: design/specs/2026-12-08-upload-cadence.md (approved at 003f72b). Issue #4.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CADENCE, LENGTH, REPORT } from "../src/config.ts";
import { EXPLAIN, SIGNALS } from "../src/explain.ts";
import { buildReport } from "../src/report/build.ts";
import { unlock } from "../src/report/unlock.ts";
import { cadencePart } from "../src/signals/cadence.ts";
import { median, ratioShown, uploadGapsDays } from "../src/stats.ts";
import { renderMarkdown, teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const DAY = 86_400_000;
const START = Date.parse("2024-03-02T00:00:00.000Z");
const SNAPSHOT = Date.parse("2024-12-31T00:00:00.000Z");
const HINT_FEW = unlock("few-dated");
const HINT_NONE = unlock("no-dates");
const BANNED = /\b(clone|viral score|viral|safe|guaranteed|secret|formula|what works)\b|makes a video/i;

const iso = (ms: number) => new Date(ms).toISOString();
const ymd = (ms: number) => iso(ms).slice(0, 10);

const snap = (videos: Video[], over: Partial<ChannelSnapshot> = {}): ChannelSnapshot => ({
  channel: { id: "UCfictional0000000000000", title: "Fictional" },
  source: "file",
  videos,
  ...over,
});

/** Oldest first in `videos`; the snapshot lists newest first, as a real read does. */
const channel = (videos: Video[], now: number | undefined = SNAPSHOT): ChannelSnapshot => snap([...videos].reverse(), now === undefined ? {} : { fetchedAt: iso(now) });

const video = (id: string, over: Partial<Video> = {}): Video => ({
  id,
  title: `Fictional video ${id}`,
  durationSeconds: 600,
  ...over,
});

const at = (id: string, ms: number, over: Partial<Video> = {}): Video => video(id, { publishedAt: iso(ms), ...over });

const sectionOf = (md: string) => {
  const start = md.indexOf("## Upload cadence");
  assert.ok(start >= 0, "cadence section");
  const rest = md.slice(start);
  const next = rest.indexOf("\n## ", 1);
  return (next === -1 ? rest : rest.slice(0, next)).trimEnd();
};

const partOf = (videos: Video[], now: number | undefined = SNAPSHOT) => {
  const s = channel(videos, now);
  return { snapshot: s, part: cadencePart(s, now), md: renderMarkdown(teardownChannel(s, now === undefined ? {} : { now })) };
};

const ORD = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth"] as const;

/** The spec's sample: two older Shorts, then twelve Saturday tapes from 2024-03-02 every 7 days. */
function sampleVideos(): Video[] {
  const shorts = [0, 1].map((i) => video(`short${i}`, { title: `Older fictional short ${i + 1}`, durationSeconds: 20, publishedAt: iso(START - (2 - i) * DAY) }));
  const longs = ORD.map((word, i) => video(`tape${String(i).padStart(2, "0")}`, { title: `The ${word} fictional tape`, publishedAt: iso(START + i * 7 * DAY) }));
  return [...shorts, ...longs];
}

const SAMPLE = `## Upload cadence

Counts of public upload dates. Correlation, not cause.

First upload: 2024-03-02, "The first fictional tape".
2 Shorts are older and are not the first long-form upload.
Channel age: 304 days, from the first long-form upload 2024-03-02 to the snapshot time 2024-12-31.

Videos per month: 4.7 (12 dated long-form videos across 77.0 days, from the first dated long-form upload 2024-03-02 to the latest 2024-05-18).
Median gap: 7 days, median of 11 gaps, from 12 videos with an exact date of 12 long-form videos.
Day of week, UTC: Saturday, seen in 12 of 12 videos. Evidence: The first fictional tape; The second fictional tape; The third fictional tape and 9 more.

Per quarter (calendar quarters, UTC). A quarter with fewer than 3 dated long-form videos shows n/a.

| Quarter | Dated videos | Videos per month | Median gap | Day of week |
|---|---|---|---|---|
| 2024 Q1 | 5 | 5 videos across 28.0 days | 7 days | Saturday, seen in 5 of 5 videos |
| 2024 Q2 | 7 | 5.0 | 7 days | Saturday, seen in 7 of 7 videos |`;

test("config: a month is 30 days, and the cadence minimum stays 10", () => {
  assert.equal(CADENCE.monthDays, 30);
  assert.equal(REPORT.minDatedForCadence, 10);
  assert.equal(LENGTH.minPerPeriod, 3);
  assert.doesNotMatch(readFileSync("src/signals/cadence.ts", "utf8"), /datedShareForCadence/);
  assert.equal(SIGNALS[SIGNALS.indexOf("length") + 1], "cadence");
  assert.match(EXPLAIN.cadence, new RegExp(`${REPORT.minDatedForCadence} long-form`));
  assert.match(EXPLAIN.cadence, /80%/);
  assert.match(EXPLAIN.cadence, /unrounded/);
  assert.match(EXPLAIN.cadence, /round only for display|rounded only for display/);
  assert.match(EXPLAIN.cadence, /can differ/);
  assert.match(EXPLAIN.cadence, /Sunday/);
  assert.match(EXPLAIN.cadence, /seen in N of M/);
  assert.match(EXPLAIN.cadence, new RegExp(String(CADENCE.monthDays)));
  assert.match(EXPLAIN.cadence, /under 30 days/);
  assert.match(EXPLAIN.cadence, /snapshot time/);
  assert.match(EXPLAIN.cadence, /n\/a/);
  assert.match(EXPLAIN.cadence, new RegExp(String(LENGTH.minPerPeriod)));
  assert.match(EXPLAIN.cadence, /first long-form/);
  assert.doesNotMatch(EXPLAIN.cadence, /provisional|Unbox estimate/);
});

test("sample: the spec's twelve Saturday tapes, with the section and the JSON", () => {
  const { part, md } = partOf(sampleVideos(), SNAPSHOT);
  assert.equal(sectionOf(md), SAMPLE);
  assert.equal(part.measured, true);
  assert.equal(part.dated, 12);
  assert.equal(part.longForm, 12);
  assert.equal(part.needed, 10);
  assert.equal(part.notMeasured, undefined);
  assert.deepEqual(part.firstUpload, { videoId: "tape00", title: "The first fictional tape", date: "2024-03-02" });
  assert.equal(part.firstUploadNotMeasured, undefined);
  assert.deepEqual(part.olderLeftOut, { shorts: 2, unknownLength: 0 });
  assert.equal(part.channelAgeDays, 304);
  assert.equal(part.channelAgeNotMeasured, undefined);
  assert.equal(part.spanDays, 77);
  assert.equal(part.videosPerMonth, 12 / (77 / CADENCE.monthDays));
  assert.equal(ratioShown(part.videosPerMonth!), 4.7);
  assert.equal(part.medianGapDays, 7);
  assert.equal(part.gaps, 11);
  assert.deepEqual(part.weekdays, [{ day: 6, seen: 12, of: 12 }]);
  assert.equal(part.quarters?.length, 2);
  const [q1, q2] = part.quarters!;
  assert.equal(q1!.label, "2024 Q1");
  assert.equal(q1!.dated, 5);
  assert.equal(q1!.spanDays, 28);
  assert.equal(q1!.videosPerMonth, undefined);
  assert.equal(q1!.medianGapDays, 7);
  assert.equal(q1!.gaps, 4);
  assert.deepEqual(q1!.weekdays, [{ day: 6, seen: 5, of: 5 }]);
  assert.equal(q2!.label, "2024 Q2");
  assert.equal(q2!.dated, 7);
  assert.equal(q2!.spanDays, 42);
  assert.equal(q2!.videosPerMonth, 7 / (42 / CADENCE.monthDays));
  assert.equal(ratioShown(q2!.videosPerMonth!), 5);
  assert.equal(q2!.medianGapDays, 7);
  assert.equal(q2!.gaps, 6);
  assert.deepEqual(q2!.weekdays, [{ day: 6, seen: 7, of: 7 }]);
  const teardown = teardownChannel(channel(sampleVideos(), SNAPSHOT), { now: SNAPSHOT });
  assert.equal(teardown.firstUpload, iso(START));
  assert.match(md, /Livestreams and premieres are not told apart\. One that is long-form and dated is counted as an upload\./);
});

test("case 1: below the minimum stays quiet, with the count and the key hint", () => {
  const videos = Array.from({ length: 9 }, (_, i) => at(`d${i}`, START + i * 7 * DAY));
  const { part, md } = partOf(videos, SNAPSHOT);
  const sentence = `Not measured: 9 videos with an exact date, ${REPORT.minDatedForCadence} needed. ${HINT_FEW}`;
  assert.equal(part.measured, false);
  assert.equal(part.dated, 9);
  assert.equal(part.needed, 10);
  assert.equal(typeof part.notMeasured, "string");
  assert.equal(part.notMeasured, sentence);
  assert.equal(part.spanDays, undefined);
  assert.equal(part.videosPerMonth, undefined);
  assert.equal(part.medianGapDays, undefined);
  assert.equal(part.gaps, undefined);
  assert.equal(part.weekdays, undefined);
  assert.equal(part.quarters, undefined);
  assert.ok(part.firstUpload);
  assert.equal(part.channelAgeDays, (SNAPSHOT - START) / DAY);
  const section = sectionOf(md);
  assert.match(section, /Counts of public upload dates\. Correlation, not cause\./);
  assert.match(section, new RegExp(sentence.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.doesNotMatch(section, /Median gap|Day of week|Per quarter|\| Quarter \|/);
  assert.doesNotMatch(section, /Videos per month: \d/);
});

test("case 2: no dates, and a channel with no long-form video", () => {
  const undated = Array.from({ length: 4 }, (_, i) => video(`u${i}`));
  const none = cadencePart(channel(undated, SNAPSHOT), SNAPSHOT);
  assert.equal(none.measured, false);
  assert.equal(none.firstUpload, undefined);
  assert.equal(none.firstUploadNotMeasured, "Not measured: the oldest long-form video has no exact date (0 of 4 long-form videos have one).");
  assert.equal(none.notMeasured, `Not measured: no long-form video has an exact date. ${HINT_NONE}`);
  assert.equal(none.channelAgeDays, undefined);
  assert.equal(none.channelAgeNotMeasured, undefined);
  assert.match(sectionOf(renderMarkdown(teardownChannel(channel(undated, SNAPSHOT), { now: SNAPSHOT }))), /Channel age: not measured, for the same reason\./);

  const shortsOnly = [video("s0", { durationSeconds: 30, publishedAt: iso(START) }), video("s1", { durationSeconds: 40, publishedAt: iso(START + DAY) })];
  const empty = cadencePart(channel(shortsOnly, SNAPSHOT), SNAPSHOT);
  assert.equal(empty.longForm, 0);
  assert.equal(empty.dated, 0);
  assert.equal(empty.firstUploadNotMeasured, "Not measured: no long-form videos.");
  assert.equal(empty.notMeasured, none.notMeasured);
  assert.deepEqual(empty.olderLeftOut, { shorts: 0, unknownLength: 0 });
  assert.equal(empty.videosPerMonth, undefined);
});

test("case 3: Shorts do not count toward the ten, are never the first upload, and leave no slot", () => {
  const shorts = Array.from({ length: 10 }, (_, i) => video(`s${i}`, { durationSeconds: 30, publishedAt: iso(START - (10 - i) * DAY) }));
  const longs = Array.from({ length: 9 }, (_, i) => at(`l${i}`, START + i * 7 * DAY));
  const below = cadencePart(channel([...shorts, ...longs], SNAPSHOT), SNAPSHOT);
  assert.equal(below.measured, false);
  assert.equal(below.dated, 9);
  assert.match(below.notMeasured ?? "", /9 videos with an exact date/);
  assert.equal(below.firstUpload?.videoId, "l0");
  assert.equal(below.firstUpload?.date, ymd(START));
  assert.notEqual(below.firstUpload?.date, ymd(START - 10 * DAY));
  assert.equal(below.olderLeftOut.shorts, 10);

  // Ten dated long-form videos, 10 days apart, with a Short between the first pair.
  const spaced = [at("a", START), video("mid", { durationSeconds: 15, publishedAt: iso(START + 5 * DAY) }), ...Array.from({ length: 9 }, (_, i) => at(`r${i}`, START + (i + 1) * 10 * DAY))];
  const { part } = partOf(spaced, SNAPSHOT);
  const known = [START, ...Array.from({ length: 9 }, (_, i) => START + (i + 1) * 10 * DAY)];
  const gaps = uploadGapsDays(known);
  assert.equal(gaps.length, 9);
  assert.ok(gaps.every((g) => g === 10));
  assert.equal(part.gaps, gaps.length);
  assert.equal(part.medianGapDays, median(gaps));
  assert.equal(part.measured, true);
});

test("case 4: unknown length is left out of the ten, the gaps and the weekdays, and counted when it is older", () => {
  const older = video("old-unknown", { durationSeconds: undefined, publishedAt: iso(START - 5 * DAY) });
  const dated = Array.from({ length: 9 }, (_, i) => at(`k${i}`, START + i * DAY));
  const extraDatedUnknown = Array.from({ length: 6 }, (_, i) => video(`x${i}`, { durationSeconds: undefined, publishedAt: iso(START + 20 * DAY + i * DAY) }));
  const below = cadencePart(channel([older, ...dated, ...extraDatedUnknown], SNAPSHOT), SNAPSHOT);
  assert.equal(below.measured, false);
  assert.equal(below.dated, 9);
  assert.equal(below.olderLeftOut.unknownLength, 1);
  assert.match(below.notMeasured ?? "", /9 videos with an exact date/);

  // Ten dated long-form videos. An undated unknown-length video between two that are 10 days apart leaves no slot.
  // A second unknown-length video is older than the first long-form upload and is counted.
  const olderUnknown = video("old-unknown", { durationSeconds: undefined });
  const left = at("left", START);
  const hole = video("hole", { durationSeconds: undefined });
  const right = at("right", START + 10 * DAY);
  const tail = Array.from({ length: 8 }, (_, i) => at(`t${i}`, START + (i + 2) * 10 * DAY));
  const seq = [olderUnknown, left, hole, right, ...tail];
  const { part, md } = partOf(seq, SNAPSHOT);
  const knownDates = seq.filter((v) => v.durationSeconds !== undefined && v.durationSeconds > 180).map((v) => Date.parse(v.publishedAt!));
  const gaps = uploadGapsDays(knownDates);
  assert.equal(gaps.filter((g) => g === 10).length, 9);
  assert.equal(gaps.filter((g) => g === 5).length, 0);
  assert.equal(part.gaps, gaps.length);
  assert.equal(part.medianGapDays, median(gaps));
  assert.equal(part.dated, 10);
  assert.equal(part.weekdays?.reduce((sum, w) => sum + w.seen, 0), 10);
  assert.match(sectionOf(md), /1 video of unknown length is older and is not the first long-form upload\./);

  const combined = [
    video("sh1", { durationSeconds: 20 }),
    video("sh2", { durationSeconds: 20 }),
    video("unk", { durationSeconds: undefined }),
    ...Array.from({ length: 10 }, (_, i) => at(`c${i}`, START + i * 7 * DAY)),
  ];
  const both = sectionOf(renderMarkdown(teardownChannel(channel(combined, SNAPSHOT), { now: SNAPSHOT })));
  assert.match(both, /2 Shorts and 1 video of unknown length are older and are not the first long-form upload\./);
});

test("case 5: the oldest video undated does not become the first upload, and 12 of 40 is still measured", () => {
  const oldest = video("oldest");
  const dated = Array.from({ length: 12 }, (_, i) => at(`d${i}`, START + i * 7 * DAY));
  const rest = Array.from({ length: 27 }, (_, i) => video(`n${i}`));
  const videos = [oldest, ...dated, ...rest];
  assert.equal(videos.length, 40);
  const { part, md } = partOf(videos, SNAPSHOT);
  assert.equal(part.measured, true);
  assert.equal(part.dated, 12);
  assert.equal(part.longForm, 40);
  assert.equal(part.firstUpload, undefined);
  assert.equal(part.firstUploadNotMeasured, "Not measured: the oldest long-form video has no exact date (12 of 40 long-form videos have one).");
  assert.equal(part.channelAgeDays, undefined);
  assert.equal(part.channelAgeNotMeasured, undefined);
  assert.equal(part.spanDays, 77);
  assert.equal(part.videosPerMonth, 12 / (77 / CADENCE.monthDays));
  const section = sectionOf(md);
  assert.match(section, /First upload: Not measured: the oldest long-form video has no exact date \(12 of 40 long-form videos have one\)\./);
  assert.doesNotMatch(section, /First upload: \d{4}-\d{2}-\d{2}/);
  assert.match(section, /Channel age: not measured, for the same reason\./);
  assert.doesNotMatch(section, /Channel age: \d+ days/);
  assert.match(section, /from 12 videos with an exact date of 40 long-form videos/);
  assert.ok(part.quarters!.length > 0);
  for (const q of part.quarters!) assert.match(q.label, /^\d{4} Q[1-4]$/);
  assert.doesNotMatch(section, /videos \d/);
  const built = buildReport(teardownChannel(channel(videos, SNAPSHOT), { now: SNAPSHOT }));
  const cadenceGap = built.notMeasured.find((line) => line.part === "Cadence");
  assert.match(cadenceGap?.reason ?? "", /fewer than 80% of long-form videos have an exact date \(12 of 40\)/);
  const cadenceCard = built.figures.find((figure) => figure.id === "cadence");
  assert.equal(cadenceCard !== undefined && "notMeasured" in cadenceCard, false);
  assert.equal(cadenceCard && "standIn" in cadenceCard ? cadenceCard.standIn : undefined, "uploads");
});

test("case 6: one undated known long-form video splits a 10-day gap into two of 5", () => {
  const left = at("left", START);
  const hole = video("hole");
  const right = at("right", START + 10 * DAY);
  const tail = Array.from({ length: 8 }, (_, i) => at(`t${i}`, START + (i + 2) * 10 * DAY));
  const videos = [left, hole, right, ...tail];
  const dates = videos.map((v) => (v.publishedAt ? Date.parse(v.publishedAt) : undefined));
  const gaps = uploadGapsDays(dates);
  assert.equal(gaps.filter((g) => g === 5).length, 2);
  const dropped = uploadGapsDays(dates.filter((d): d is number => d !== undefined));
  assert.equal(gaps.length, dropped.length + 1);
  assert.ok(dropped.includes(10));
  assert.equal(dropped.filter((g) => g === 5).length, 0);
  const { part } = partOf(videos, SNAPSHOT);
  assert.equal(part.measured, true);
  assert.equal(part.gaps, gaps.length);
  assert.equal(part.medianGapDays, median(gaps));
  assert.notEqual(part.gaps, dropped.length);
});

test("case 7: a snapshot with holes is unchanged, and no date is invented", () => {
  const videos = [at("a", START), video("hole"), at("b", START + 10 * DAY), ...Array.from({ length: 8 }, (_, i) => at(`t${i}`, START + (i + 2) * 7 * DAY))];
  const before = structuredClone(videos);
  const s = channel(videos, SNAPSHOT);
  const frozen = structuredClone(s);
  cadencePart(s, SNAPSHOT);
  assert.deepEqual(s, frozen);
  const md = renderMarkdown(teardownChannel(structuredClone(s), { now: SNAPSHOT }));
  const known = new Set(before.flatMap((v) => (v.publishedAt ? [v.publishedAt.slice(0, 10)] : [])));
  known.add(ymd(SNAPSHOT));
  for (const d of sectionOf(md).match(/\d{4}-\d{2}-\d{2}/g) ?? []) assert.ok(known.has(d), d);
  assert.equal(before.find((v) => v.id === "hole")!.publishedAt, undefined);
});

test("case 8: weekdays are Sunday-first, sum to the dated count, and name no upload day", () => {
  // 2024-03-02 is a Saturday. Three Sundays, four Wednesdays, five Saturdays.
  const sunday = [3, 10, 17].map((day, i) => at(`su${i}`, Date.parse(`2024-03-${String(day).padStart(2, "0")}T00:00:00.000Z`)));
  const wednesday = [6, 13, 20, 27].map((day, i) => at(`we${i}`, Date.parse(`2024-03-${String(day).padStart(2, "0")}T00:00:00.000Z`)));
  const saturday = [2, 9, 16, 23, 30].map((day, i) => at(`sa${i}`, Date.parse(`2024-03-${String(day).padStart(2, "0")}T00:00:00.000Z`)));
  const videos = [...saturday, ...sunday, ...wednesday].sort((a, b) => Date.parse(a.publishedAt!) - Date.parse(b.publishedAt!));
  const { part, md } = partOf(videos, SNAPSHOT);
  assert.equal(part.dated, 12);
  assert.deepEqual(
    part.weekdays?.map((w) => w.day),
    [0, 3, 6],
  );
  assert.equal(part.weekdays?.reduce((sum, w) => sum + w.seen, 0), 12);
  assert.ok(part.weekdays?.every((w) => w.of === 12));
  const section = sectionOf(md);
  const sundayAt = section.indexOf("Sunday, seen in 3 of 12 videos");
  const wednesdayAt = section.indexOf("Wednesday, seen in 4 of 12 videos");
  const saturdayAt = section.indexOf("Saturday, seen in 5 of 12 videos");
  assert.ok(sundayAt >= 0 && sundayAt < wednesdayAt && wednesdayAt < saturdayAt);
  assert.doesNotMatch(section, /uploads on|upload day/i);

  const tied = [
    ...[3, 10, 17, 24, 31].map((day, i) => at(`tsu${i}`, Date.parse(`2024-03-${String(day).padStart(2, "0")}T00:00:00.000Z`))),
    at("tsu5", Date.parse("2024-04-07T00:00:00.000Z")),
    ...[2, 9, 16, 23, 30].map((day, i) => at(`tsa${i}`, Date.parse(`2024-03-${String(day).padStart(2, "0")}T00:00:00.000Z`))),
    at("tsa5", Date.parse("2024-04-06T00:00:00.000Z")),
  ].sort((a, b) => Date.parse(a.publishedAt!) - Date.parse(b.publishedAt!));
  const tie = sectionOf(renderMarkdown(teardownChannel(channel(tied, SNAPSHOT), { now: SNAPSHOT })));
  assert.match(tie, /Sunday, seen in 6 of 12 videos/);
  assert.match(tie, /Saturday, seen in 6 of 12 videos/);
  assert.ok(tie.indexOf("Sunday, seen in 6 of 12") < tie.indexOf("Saturday, seen in 6 of 12"));
});

test("case 9: correlation, no banned words, no estimate label, no provisional mark", () => {
  const measured = sectionOf(renderMarkdown(teardownChannel(channel(sampleVideos(), SNAPSHOT), { now: SNAPSHOT })));
  const quiet = sectionOf(renderMarkdown(teardownChannel(channel(Array.from({ length: 4 }, (_, i) => video(`u${i}`)), SNAPSHOT), { now: SNAPSHOT })));
  for (const section of [measured, quiet]) {
    assert.match(section, /Counts of public upload dates\. Correlation, not cause\./);
    assert.doesNotMatch(section, BANNED);
    assert.doesNotMatch(section, /Unbox estimate · not YouTube data/);
    assert.doesNotMatch(section, /provisional/i);
  }
});

test("case 10: the same snapshot and time give the same JSON; only age follows the snapshot time", () => {
  const s = channel(sampleVideos(), SNAPSHOT);
  assert.deepEqual(cadencePart(s, SNAPSHOT), cadencePart(structuredClone(s), SNAPSHOT));
  const later = Date.parse("2025-12-31T00:00:00.000Z");
  const early = cadencePart(s, SNAPSHOT);
  const next = cadencePart(s, later);
  assert.equal(early.channelAgeDays, 304);
  assert.equal(next.channelAgeDays, 669);
  const { channelAgeDays: _a, ...restEarly } = early;
  const { channelAgeDays: _b, ...restLater } = next;
  assert.deepEqual(restEarly, restLater);
  const strip = (now: number) => sectionOf(renderMarkdown(teardownChannel(channel(sampleVideos(), now), { now }))).replace(/^Channel age:.*$/m, "Channel age: AGE");
  assert.equal(strip(SNAPSHOT), strip(later));
  assert.notEqual(
    sectionOf(renderMarkdown(teardownChannel(channel(sampleVideos(), SNAPSHOT), { now: SNAPSHOT }))).match(/^Channel age:.*$/m)?.[0],
    sectionOf(renderMarkdown(teardownChannel(channel(sampleVideos(), later), { now: later }))).match(/^Channel age:.*$/m)?.[0],
  );
});

test("case 11: the HTML figure is unchanged, and the two medians can differ", () => {
  const NOW = Date.parse("2026-12-01T00:00:00.000Z");
  const wob = (j: number) => 1 + (((j * 37) % 11) - 5) / 100;
  const weekly = (n: number, views: (j: number) => number, over: (j: number) => Partial<Video> = () => ({})): ChannelSnapshot => ({
    channel: { id: "UCfictional0000000000000", title: "Fictional" },
    source: "youtube-data-api",
    fetchedAt: iso(NOW),
    videos: Array.from({ length: n }, (_, i): Video => {
      const j = n - 1 - i;
      return { id: `vid${String(j).padStart(8, "0")}`, title: `Fictional video ${j}`, durationSeconds: 700, views: views(j), publishedAt: iso(NOW - (40 + 7 * i) * DAY), ...over(j) };
    }),
  });
  const TOP = new Set([10, 17, 24, 31, 38, 45]);
  const withTop = weekly(60, (j) => Math.round((TOP.has(j) ? 50_000 : 10_000) * wob(j)), (j) => ({ durationSeconds: TOP.has(j) ? 1_500 : 650 + (j % 5) * 10 }));
  const weeklyTeardown = teardownChannel(withTop, { now: NOW });
  assert.match(sectionOf(renderMarkdown(weeklyTeardown)), /Median gap: 7 days, median of 59 gaps, from 60 videos with an exact date of 60 long-form videos\./);
  const weeklyFigure = buildReport(weeklyTeardown).figures[0] as { big?: string; small?: string };
  assert.equal(weeklyFigure.big, "Weekly");
  assert.match(weeklyFigure.small ?? "", /59 of the last 59 uploads came 7 days apart/);

  const msA = (86_400_000 * 66) / 10;
  const msB = (86_400_000 * 76) / 10;
  let cursor = Date.parse("2024-06-01T00:00:00.000Z");
  const times = [cursor];
  for (let i = 0; i < 10; i++) {
    cursor += i % 2 === 0 ? msA : msB;
    times.push(cursor);
  }
  const mixed = times.map((ms, i) => at(`g${i}`, ms));
  const gaps = uploadGapsDays(times);
  assert.equal(gaps.filter((g) => g === 6.6).length, 5);
  assert.equal(gaps.filter((g) => g === 7.6).length, 5);
  assert.equal(median(gaps), 7.1);
  const { part, md } = partOf(mixed, SNAPSHOT);
  assert.equal(part.medianGapDays, 7.1);
  assert.match(sectionOf(md), /Median gap: 7 days, median of 10 gaps, from 11 videos with an exact date of 11 long-form videos\./);
  const figure = buildReport(teardownChannel(channel(mixed, SNAPSHOT), { now: SNAPSHOT })).figures[0] as { big?: string; small?: string };
  assert.equal(figure.big, "Weekly");
  assert.match(figure.small ?? "", /8 days/);
});

test("case 12: videos per month uses the dated span, not the snapshot time", () => {
  const { part } = partOf(sampleVideos(), SNAPSHOT);
  assert.equal(ratioShown(part.videosPerMonth!), 4.7);
  const later = cadencePart(channel(sampleVideos(), Date.parse("2025-12-31T00:00:00.000Z")), Date.parse("2025-12-31T00:00:00.000Z"));
  assert.equal(later.videosPerMonth, part.videosPerMonth);
  assert.equal(later.spanDays, 77);
  assert.notEqual(later.videosPerMonth, 12 / (304 / CADENCE.monthDays));
  assert.notEqual(later.videosPerMonth, 12 / (669 / CADENCE.monthDays));

  const dozen = (spanMs: number) => {
    const videos = [at("a", START), ...Array.from({ length: 8 }, (_, i) => at(`m${i}`, START + DAY * (i + 1))), at("z", START + spanMs)];
    return partOf(videos, SNAPSHOT);
  };
  const twelve = dozen(12 * DAY);
  assert.equal(twelve.part.spanDays, 12);
  assert.equal(twelve.part.videosPerMonth, undefined);
  assert.match(sectionOf(twelve.md), /Videos per month: 10 dated long-form videos across 12\.0 days\. The span is under 30 days, so this is not a monthly rate\./);

  const thirty = dozen(30 * DAY);
  assert.equal(thirty.part.spanDays, 30);
  assert.equal(thirty.part.videosPerMonth, 10 / (30 / CADENCE.monthDays));
  assert.match(sectionOf(thirty.md), /Videos per month: 10\.0 \(10 dated long-form videos across 30\.0 days/);

  const almost = dozen((86_400_000 * 2996) / 100);
  assert.ok(almost.part.spanDays! < 30);
  assert.equal(almost.part.videosPerMonth, undefined);
  assert.equal(ratioShown(almost.part.spanDays!), 30);
  assert.match(sectionOf(almost.md), /across under 30 days/);
  assert.doesNotMatch(sectionOf(almost.md), /30\.0/);

  const sameInstant = Array.from({ length: 10 }, (_, i) => at(`z${i}`, START));
  const zero = partOf(sameInstant, SNAPSHOT);
  assert.equal(zero.part.spanDays, 0);
  assert.equal(zero.part.videosPerMonth, undefined);
  assert.match(sectionOf(zero.md), /10 dated long-form videos across 0\.0 days/);
});

test("case 13: quarters are calendar quarters, a short quarter is n/a, and a boundary gap is in neither", () => {
  const { part, md } = partOf(sampleVideos(), SNAPSHOT);
  assert.match(sectionOf(md), /\| 2024 Q1 \| 5 \| 5 videos across 28\.0 days \| 7 days \| Saturday, seen in 5 of 5 videos \|/);
  assert.match(sectionOf(md), /\| 2024 Q2 \| 7 \| 5\.0 \| 7 days \| Saturday, seen in 7 of 7 videos \|/);
  assert.equal(part.gaps, 11);
  assert.equal(part.quarters![0]!.gaps, 4);
  assert.equal(part.quarters![1]!.gaps, 6);
  assert.doesNotMatch(sectionOf(md), /2024 Q3/);

  const extra = [...sampleVideos(), at("q4a", Date.parse("2024-11-02T00:00:00.000Z")), at("q4b", Date.parse("2024-11-09T00:00:00.000Z"))];
  const more = partOf(extra, SNAPSHOT);
  const row = more.part.quarters!.find((q) => q.label === "2024 Q4");
  assert.deepEqual(row, { label: "2024 Q4", dated: 2 });
  assert.match(sectionOf(more.md), /\| 2024 Q4 \| 2 \| n\/a \| n\/a \| n\/a \|/);
  assert.doesNotMatch(sectionOf(more.md), /2024 Q3/);
});

test("case 14: channel age ends at the snapshot time, and a missing end is not a negative age", () => {
  const { part, md } = partOf(sampleVideos(), SNAPSHOT);
  assert.equal(part.channelAgeDays, 304);
  assert.match(sectionOf(md), /Channel age: 304 days, from the first long-form upload 2024-03-02 to the snapshot time 2024-12-31\./);
  assert.doesNotMatch(sectionOf(md), /Channel age: 77 days/);

  const noon = Date.parse("2024-12-31T15:30:00.000Z");
  const afternoon = partOf(sampleVideos(), noon);
  assert.match(sectionOf(afternoon.md), /to the snapshot time 2024-12-31\./);
  assert.equal(afternoon.part.channelAgeDays, (noon - START) / DAY);

  const undatedSnapshot = snap([...sampleVideos()].reverse());
  const noEnd = cadencePart(undatedSnapshot);
  assert.ok(noEnd.firstUpload);
  assert.equal(noEnd.channelAgeDays, undefined);
  assert.equal(noEnd.channelAgeNotMeasured, "Not measured: no snapshot time, so the channel age has no end.");
  assert.match(sectionOf(renderMarkdown(teardownChannel(undatedSnapshot))), /Not measured: no snapshot time, so the channel age has no end\./);

  const before = Date.parse("2024-03-01T00:00:00.000Z");
  const early = cadencePart(channel(sampleVideos(), before), before);
  assert.equal(early.channelAgeDays, undefined);
  assert.equal(early.channelAgeNotMeasured, "Not measured: the snapshot time is before the first long-form upload.");
  assert.doesNotMatch(JSON.stringify(early), /channelAgeDays/);
  assert.match(sectionOf(renderMarkdown(teardownChannel(channel(sampleVideos(), before), { now: before }))), /Not measured: the snapshot time is before the first long-form upload\./);
});

test("videos per month counts every long-form upload between the first and last dated one, like the gaps do", () => {
  // Fictional: 40 long-form uploads two days apart, newest first. Only every fourth one carries an exact date.
  const DAY_MS = 86_400_000;
  const newest = Date.parse("2026-06-01T00:00:00Z");
  const videos = Array.from({ length: 40 }, (_, i) => ({
    id: `fictrate${String(i).padStart(3, "0")}`,
    title: `Fictional rate story ${i}`,
    durationSeconds: 900,
    views: 1000,
    ...(i % 4 === 0 || i === 39 ? { publishedAt: new Date(newest - i * 2 * DAY_MS).toISOString() } : {}),
  }));
  const c = cadencePart({ channel: { id: "UCfictionalrate0000000001", title: "Fictional Rate" }, source: "file", videos }, newest);
  assert.equal(c.measured, true);
  assert.equal(Math.round(c.medianGapDays!), 2);
  // 40 uploads across 78 days is about 15 a month, the same rhythm as a 2-day gap.
  assert.ok(Math.abs(c.videosPerMonth! - 40 / (78 / CADENCE.monthDays)) < 0.01, String(c.videosPerMonth));
});
