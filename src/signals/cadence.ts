import { CADENCE, LENGTH, REPORT, SHORTS_MAX_SECONDS } from "../config.ts";
import { unlock } from "../report/unlock.ts";
import { median, ratioShown, uploadGapsDays } from "../stats.ts";
import type { ChannelSnapshot } from "../types.ts";
import { isShortVideo } from "../shorts.ts";

/**
 * Upload cadence and first upload (PRD R1). Spec: design/specs/2026-12-08-upload-cadence.md.
 * Pure: one snapshot and a snapshot time in, numbers out. No network, no clock, no model.
 * The HTML cadence figure is a different list and is not computed here.
 */

export interface CadenceWeekday {
  /** 0 Sunday through 6 Saturday, UTC. */
  day: number;
  seen: number;
  of: number;
}

export interface CadenceQuarter {
  label: string;
  dated: number;
  spanDays?: number;
  videosPerMonth?: number;
  medianGapDays?: number;
  gaps?: number;
  weekdays?: CadenceWeekday[];
}

export interface Cadence {
  measured: boolean;
  dated: number;
  longForm: number;
  needed: number;
  notMeasured?: string;
  firstUpload?: { videoId: string; title: string; date: string };
  firstUploadNotMeasured?: string;
  olderLeftOut: { shorts: number; unknownLength: number };
  channelAgeDays?: number;
  channelAgeNotMeasured?: string;
  spanDays?: number;
  /** Long-form uploads from the first dated one to the latest dated one, dated or not. The monthly rate counts these. */
  inSpan?: number;
  videosPerMonth?: number;
  medianGapDays?: number;
  gaps?: number;
  weekdays?: CadenceWeekday[];
  quarters?: CadenceQuarter[];
}

const DAY_MS = 86_400_000;
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

interface LineVideo {
  id: string;
  title: string;
  durationSeconds?: number;
  publishedAt?: string;
}

interface TaggedGap {
  days: number;
  start: number;
  end: number;
}

const dateOf = (s: string | undefined): number | undefined => {
  if (s === undefined) return undefined;
  const t = Date.parse(s);
  return Number.isNaN(t) ? undefined : t;
};

const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const dayName = (day: number) => DAY_NAMES[day] ?? String(day);
const isShort = (v: { durationSeconds?: number; short?: boolean }) => isShortVideo(v);
const isKnownLong = (v: { durationSeconds?: number }) => v.durationSeconds !== undefined && v.durationSeconds > SHORTS_MAX_SECONDS;

const quarterLabel = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getUTCFullYear()} Q${Math.floor(d.getUTCMonth() / 3) + 1}`;
};

/** The same split as uploadGapsDays, keeping the two dated endpoints so a quarter can claim its own gaps. */
function taggedGaps(dates: (number | undefined)[]): TaggedGap[] {
  const gaps: TaggedGap[] = [];
  let last: number | undefined;
  dates.forEach((d, i) => {
    if (d === undefined) return;
    if (last !== undefined) {
      const span = i - last;
      const start = dates[last]!;
      for (let k = 0; k < span; k++) gaps.push({ days: (d - start) / span / DAY_MS, start, end: d });
    }
    last = i;
  });
  return gaps;
}

function weekdaysOf(times: number[]): CadenceWeekday[] {
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const t of times) counts[new Date(t).getUTCDay()]! += 1;
  return counts.flatMap((seen, day) => (seen > 0 ? [{ day, seen, of: times.length }] : []));
}

function spanDaysOf(times: number[]): number {
  return (Math.max(...times) - Math.min(...times)) / DAY_MS;
}

/** Dated videos over the span in months of CADENCE.monthDays. Absent when the span is under a month. */
function rateOf(count: number, spanDays: number): number | undefined {
  return spanDays >= CADENCE.monthDays ? count / (spanDays / CADENCE.monthDays) : undefined;
}

const evidenceList = (titles: string[]) => titles.slice(0, REPORT.maxEvidence).join("; ") + (titles.length > REPORT.maxEvidence ? ` and ${titles.length - REPORT.maxEvidence} more` : "");

function spanShown(spanDays: number): string {
  const shown = ratioShown(spanDays);
  if (spanDays < CADENCE.monthDays && shown >= CADENCE.monthDays) return `under ${CADENCE.monthDays}`;
  return shown.toFixed(1);
}

function olderLine(shorts: number, unknown: number): string | undefined {
  if (shorts === 0 && unknown === 0) return undefined;
  const parts: string[] = [];
  if (shorts > 0) parts.push(`${shorts} ${shorts === 1 ? "Short" : "Shorts"}`);
  if (unknown > 0) parts.push(`${unknown} ${unknown === 1 ? "video" : "videos"} of unknown length`);
  const verb = shorts + unknown === 1 ? "is" : "are";
  return `${parts.join(" and ")} ${verb} older and ${verb} not the first long-form upload.`;
}

function snapshotTimeOf(snapshot: ChannelSnapshot, now: number | undefined): number | undefined {
  if (now !== undefined) return now;
  if (snapshot.fetchedAt === undefined) return undefined;
  const parsed = Date.parse(snapshot.fetchedAt);
  return Number.isNaN(parsed) ? undefined : parsed;
}

export function cadencePart(snapshot: ChannelSnapshot, now?: number): Cadence {
  const snapshotTime = snapshotTimeOf(snapshot, now);
  const history = [...snapshot.videos].reverse();
  const knownLong = history.filter(isKnownLong);
  const firstLongAt = history.findIndex(isKnownLong);
  const older = firstLongAt === -1 ? [] : history.slice(0, firstLongAt);
  const olderLeftOut = {
    shorts: older.filter(isShort).length,
    unknownLength: older.filter((v) => v.durationSeconds === undefined).length,
  };
  const datedVideos = knownLong.filter((v) => dateOf(v.publishedAt) !== undefined);
  const datedTimes = datedVideos.map((v) => dateOf(v.publishedAt)!);
  const needed = REPORT.minDatedForCadence;
  const measured = datedVideos.length >= needed;
  const oldest = knownLong[0];

  let firstUpload: Cadence["firstUpload"];
  let firstUploadNotMeasured: string | undefined;
  if (!oldest) firstUploadNotMeasured = "Not measured: no long-form videos.";
  else if (dateOf(oldest.publishedAt) === undefined) firstUploadNotMeasured = `Not measured: the oldest long-form video has no exact date (${datedVideos.length} of ${knownLong.length} long-form videos have one).`;
  else firstUpload = { videoId: oldest.id, title: oldest.title, date: ymd(dateOf(oldest.publishedAt)!) };

  let channelAgeDays: number | undefined;
  let channelAgeNotMeasured: string | undefined;
  if (firstUpload && oldest) {
    const firstTs = dateOf(oldest.publishedAt)!;
    if (snapshotTime === undefined) channelAgeNotMeasured = "Not measured: no snapshot time, so the channel age has no end.";
    else if (snapshotTime < firstTs) channelAgeNotMeasured = "Not measured: the snapshot time is before the first long-form upload.";
    else channelAgeDays = (snapshotTime - firstTs) / DAY_MS;
  }

  const notMeasured = measured ? undefined : datedVideos.length === 0 ? `Not measured: no long-form video has an exact date. ${unlock("no-dates")}` : `Not measured: ${datedVideos.length} videos with an exact date, ${needed} needed. ${unlock("few-dated")}`;

  const base: Cadence = {
    measured,
    dated: datedVideos.length,
    longForm: knownLong.length,
    needed,
    ...(notMeasured ? { notMeasured } : {}),
    ...(firstUpload ? { firstUpload } : {}),
    ...(firstUploadNotMeasured ? { firstUploadNotMeasured } : {}),
    olderLeftOut,
    ...(channelAgeDays !== undefined ? { channelAgeDays } : {}),
    ...(channelAgeNotMeasured ? { channelAgeNotMeasured } : {}),
  };
  if (!measured || !oldest) return base;

  const gapDates = knownLong.map((v) => dateOf(v.publishedAt));
  const gapSeries = uploadGapsDays(gapDates);
  const gapMedian = median(gapSeries);
  const spanDays = spanDaysOf(datedTimes);
  // Every long-form upload between the first and last dated one counts, dated or not, the same videos the gaps are spread over.
  const datedAt = gapDates.flatMap((d, i) => (d === undefined ? [] : [i]));
  const inSpan = datedAt.length ? datedAt[datedAt.length - 1]! - datedAt[0]! + 1 : 0;
  const videosPerMonth = rateOf(inSpan, spanDays);
  const tagged = taggedGaps(gapDates);
  const byQuarter = new Map<string, number[]>();
  for (const t of datedTimes) {
    const label = quarterLabel(t);
    byQuarter.set(label, [...(byQuarter.get(label) ?? []), t]);
  }
  const quarters: CadenceQuarter[] = [...byQuarter.keys()].sort().map((label) => {
    const times = byQuarter.get(label)!;
    if (times.length < LENGTH.minPerPeriod) return { label, dated: times.length };
    const spanDays = spanDaysOf(times);
    const rate = rateOf(times.length, spanDays);
    const inside = tagged.filter((g) => quarterLabel(g.start) === label && quarterLabel(g.end) === label);
    const qMedian = median(inside.map((g) => g.days));
    return {
      label,
      dated: times.length,
      spanDays,
      ...(rate !== undefined ? { videosPerMonth: rate } : {}),
      ...(qMedian !== undefined ? { medianGapDays: qMedian } : {}),
      gaps: inside.length,
      weekdays: weekdaysOf(times),
    };
  });

  return {
    ...base,
    spanDays,
    inSpan,
    ...(videosPerMonth !== undefined ? { videosPerMonth } : {}),
    ...(gapMedian !== undefined ? { medianGapDays: gapMedian, gaps: gapSeries.length } : {}),
    weekdays: weekdaysOf(datedTimes),
    quarters,
  };
}

/** Markdown for the cadence section. `videosNewestFirst` is the teardown's long-form list, newest first. */
export function cadenceLines(part: Cadence, videosNewestFirst: readonly LineVideo[]): string[] {
  const lines = ["## Upload cadence", "", "Counts of public upload dates. Correlation, not cause.", ""];
  lines.push(part.firstUpload ? `First upload: ${part.firstUpload.date}, "${part.firstUpload.title}".` : `First upload: ${part.firstUploadNotMeasured}`);
  const older = olderLine(part.olderLeftOut.shorts, part.olderLeftOut.unknownLength);
  if (older) lines.push(older);
  if (part.channelAgeDays !== undefined && part.firstUpload) {
    const video = videosNewestFirst.find((v) => v.id === part.firstUpload?.videoId);
    const firstTs = dateOf(video?.publishedAt) ?? Date.parse(`${part.firstUpload.date}T00:00:00.000Z`);
    const snapshotTs = Math.round(firstTs + part.channelAgeDays * DAY_MS);
    lines.push(`Channel age: ${Math.round(part.channelAgeDays)} days, from the first long-form upload ${part.firstUpload.date} to the snapshot time ${ymd(snapshotTs)}.`);
  } else if (part.channelAgeNotMeasured) lines.push(`Channel age: ${part.channelAgeNotMeasured}`);
  else lines.push("Channel age: not measured, for the same reason.");

  lines.push("");
  if (!part.measured || part.spanDays === undefined || part.medianGapDays === undefined || part.gaps === undefined) {
    lines.push(part.notMeasured ?? "");
    return lines;
  }

  const known = [...videosNewestFirst].reverse().filter(isKnownLong);
  const dated = known.filter((v) => dateOf(v.publishedAt) !== undefined);
  const times = dated.map((v) => dateOf(v.publishedAt)!);
  const counted = part.inSpan ?? part.dated;
  const undated = counted - part.dated;
  const ofThem = undated > 0 ? `, ${part.dated} of them with an exact date` : "";
  const kind = undated > 0 ? "long-form videos" : "dated long-form videos";
  if (part.videosPerMonth === undefined) lines.push(`Videos per month: ${counted} ${kind}${ofThem} across ${spanShown(part.spanDays)} days. The span is under ${CADENCE.monthDays} days, so this is not a monthly rate.`);
  else lines.push(`Videos per month: ${ratioShown(part.videosPerMonth).toFixed(1)} (${counted} ${kind}${ofThem} across ${spanShown(part.spanDays)} days, from the first dated long-form upload ${ymd(Math.min(...times))} to the latest ${ymd(Math.max(...times))}).`);
  const roundedGap = Math.round(part.medianGapDays);
  lines.push(`Median gap: ${roundedGap} ${roundedGap === 1 ? "day" : "days"}, median of ${part.gaps} ${part.gaps === 1 ? "gap" : "gaps"}, from ${part.dated} videos with an exact date of ${part.longForm} long-form videos.`);
  (part.weekdays ?? []).forEach((w, i) => {
    const titles = dated.filter((v) => new Date(dateOf(v.publishedAt)!).getUTCDay() === w.day).map((v) => v.title);
    const body = `${dayName(w.day)}, seen in ${w.seen} of ${w.of} videos. Evidence: ${evidenceList(titles)}.`;
    lines.push(i === 0 ? `Day of week, UTC: ${body}` : body);
  });

  lines.push("", `Per quarter (calendar quarters, UTC). A quarter with fewer than ${LENGTH.minPerPeriod} dated long-form videos shows n/a.`, "", "| Quarter | Dated videos | Videos per month | Median gap | Day of week |", "|---|---|---|---|---|");
  for (const q of part.quarters ?? []) {
    const quiet = q.dated < LENGTH.minPerPeriod;
    const rate = quiet ? "n/a" : q.videosPerMonth !== undefined ? ratioShown(q.videosPerMonth).toFixed(1) : `${q.dated} videos across ${spanShown(q.spanDays ?? 0)} days`;
    const gap = quiet || q.medianGapDays === undefined ? "n/a" : `${Math.round(q.medianGapDays)} ${Math.round(q.medianGapDays) === 1 ? "day" : "days"}`;
    const days = quiet ? "n/a" : (q.weekdays ?? []).map((w) => `${dayName(w.day)}, seen in ${w.seen} of ${w.of} videos`).join("; ");
    lines.push(`| ${q.label} | ${q.dated} | ${rate} | ${gap} | ${days} |`);
  }
  return lines;
}
