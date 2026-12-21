import { OUTPERFORMER, REPORT, THUMBNAILS, TITLE_FRAMES, USUAL_LEVEL } from "../config.ts";
import { median, ratioShown, uploadGapsDays } from "../stats.ts";
import type { ChannelTeardown } from "../teardown.ts";
import { fewVideoBullets, headline, type Headline } from "./headline.ts";
import { printedLine } from "./wording.ts";
import { unlock, type NotMeasuredCode } from "./unlock.ts";

/**
 * Decides every line, number and order of the report (spec: design/specs/2026-12-07-html-report.md).
 * Pure: computed parts in, a Report out. Renderers only lay it out; they never compute or reword a number.
 */

export interface Evidence {
  videoId: string;
  title: string;
  url: string;
  ratio?: number;
  outperformer?: boolean;
}

export interface ReportLine {
  id: string;
  text: string;
  /** "N of M" behind the line. */
  count?: [number, number];
  /** Shown after the count, for example "more common among top videos (provisional)". */
  note?: string;
  kind: "measured" | "judgment";
  evidence: Evidence[];
  /** Videos behind the count that are not listed (evidence is capped at REPORT.maxEvidence). */
  more?: number;
}

/** The cadence figure's already chosen numbers. The renderer does not compute the median again. */
export interface CadenceDetail {
  /** Median gap in days, already rounded the way the English sentence prints it. */
  gapDays: number;
  /** Gaps equal to that rounded gap. */
  sameGaps: number;
  /** How many gaps were counted. */
  gaps: number;
  /** UTC weekday 0 Sunday … 6 Saturday, when one day holds at least REPORT.weekdayShare of dated uploads. */
  weekday?: number;
}

export interface Figure {
  id: "cadence" | "usual-level" | "highest-ratio" | "transcripts-read";
  big: string;
  small: string;
  /** Rests on the usual level: carries the estimate note once, near the cards. */
  estimate: boolean;
  /** A computed card standing in for one that could not be measured. */
  standIn?: "uploads" | "length" | "top";
  /** Set on a measured cadence figure. English keys only. */
  cadence?: CadenceDetail;
  /** Set on a measured transcripts-read figure. The renderer does not count again. */
  transcripts?: { read: number; of: number };
}

export interface NextStep {
  text: string;
  command?: string;
}

export interface NotMeasuredLine {
  part: string;
  code: NotMeasuredCode;
  reason: string;
  unlock: string;
}

export interface TimelinePoint {
  id: string;
  title: string;
  views: number;
  /** 1-based, oldest first. */
  order: number;
  date?: string;
  usualLevel?: number;
  ratio?: number;
  outperformer: boolean;
}

export interface Report {
  channel: { id: string; title: string; handle?: string; url?: string };
  videos: number;
  readDate?: string;
  headline: Headline;
  lead: string[];
  figures: (Figure | { id: Figure["id"]; notMeasured: string })[];
  timeline: { axis: "date" | "order"; points: TimelinePoint[]; inflectionAt?: string; log: boolean };
  keep: ReportLine[];
  change: ReportLine[];
  next: NextStep[];
  /** One reference channel: its patterns may be its own style. */
  oneChannel: boolean;
  notMeasured: NotMeasuredLine[];
  /** Parts this version does not compute yet, listed once in the footer. */
  notInThisVersion: string[];
  /** "What we can already tell", when at least one of those facts exists. On every channel. */
  fewVideo?: { en: string; vi: string }[];
  teardown: ChannelTeardown;
}

/** Extra parts wired in as they land (title forms, thumbnails, R3). Each is optional. */
export interface ReportExtras {
  /** The channel's most used title frame. */
  frame?: { pattern: string; titles: string[]; of: number };
  /** Change lines from other parts (thumbnail family, R3). */
  change?: ReportLine[];
  /** Keep lines from R3. */
  keep?: ReportLine[];
  /**
   * Keep and change were passed from the transcript breakdown.
   * They are not capped, an empty keep list is not replaced with traits,
   * and the footer does not say that breakdown is missing.
   */
  transcriptBreakdown?: boolean;
  /** Commands that exist in this version, by key. */
  commands?: { diff?: boolean; video?: boolean; channels?: boolean; mine?: boolean };
  /**
   * Readable transcripts and how many videos were in that read.
   * A breakdown walk passes its own count. Without it, the snapshot count on the teardown is used.
   */
  transcriptsRead?: { read: number; of: number };
}

export const watchUrl = (id: string, seconds?: number) => `https://www.youtube.com/watch?v=${encodeURIComponent(id)}${seconds !== undefined ? `&t=${Math.floor(seconds)}s` : ""}`;

const DAY = 86_400_000;
const dateOf = (s: string | undefined) => (s === undefined || Number.isNaN(Date.parse(s)) ? undefined : Date.parse(s));
const twoSig = (x: number) => Number(x.toPrecision(2)).toLocaleString("en-US");

/** The first cadence band that matches the median gap, in days. Bands that do not match stay "Every N days". */
function cadenceWording(g: number): string {
  if (g <= REPORT.cadenceDailyMax) return "Daily";
  if (g <= REPORT.cadenceFewPerWeekMax) return "2–3 a week";
  if (g >= REPORT.cadenceWeeklyMin && g <= REPORT.cadenceWeeklyMax) return "Weekly";
  if (g >= REPORT.cadenceBiweeklyMin && g <= REPORT.cadenceBiweeklyMax) return "Every 2 weeks";
  if (g >= REPORT.cadenceMonthlyMin && g <= REPORT.cadenceMonthlyMax) return "Monthly";
  return `Every ${Math.round(g)} days`;
}

function cadence(t: ChannelTeardown): Figure | { id: "cadence"; notMeasured: string } {
  // longVideos is newest first; gaps are taken in upload order, oldest first.
  const inOrder = t.longVideos.map((v) => dateOf(v.publishedAt)).reverse();
  const dated = inOrder.filter((d): d is number => d !== undefined);
  if (dated.length < REPORT.minDatedForCadence) return { id: "cadence", notMeasured: `${dated.length} videos with an exact date, ${REPORT.minDatedForCadence} needed` };
  if (dated.length < REPORT.datedShareForCadence * inOrder.length)
    return { id: "cadence", notMeasured: `fewer than ${Math.round(REPORT.datedShareForCadence * 100)}% of long-form videos have an exact date (${dated.length} of ${inOrder.length})` };
  const gaps = uploadGapsDays(inOrder).map((x) => Math.round(x));
  const g = median(gaps)!;
  const gapDays = Math.round(g);
  const big = cadenceWording(g);
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const byDay = new Map<number, number>();
  for (const d of dated) byDay.set(new Date(d).getUTCDay(), (byDay.get(new Date(d).getUTCDay()) ?? 0) + 1);
  const [topDay, topCount] = [...byDay].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]!;
  const same = gaps.filter((x) => x === gapDays).length;
  const named = topCount >= dated.length * REPORT.weekdayShare;
  const dayPart = named ? `${days[topDay]}s, ` : "";
  const apart = gapDays === 1 ? "a day apart" : `${gapDays} days apart`;
  return { id: "cadence", big, small: `${dayPart}${same} of the last ${gaps.length} uploads came ${apart}`, estimate: false, cadence: { gapDays, sameGaps: same, gaps: gaps.length, ...(named ? { weekday: topDay } : {}) } };
}

/** At most REPORT.maxEvidence videos, and how many more there are. */
const capped = (e: Evidence[]) => ({ evidence: e.slice(0, REPORT.maxEvidence), ...(e.length > REPORT.maxEvidence ? { more: e.length - REPORT.maxEvidence } : {}) });

/**
 * A breakdown lead keeps the phrase and states that line's count once.
 * The count is not written back into the phrase when the sentence already has it.
 */
export function leadWithCount(text: string, count: [number, number] | undefined): string {
  const phrase = text.replace(/[.!?]$/, "");
  if (count === undefined) return phrase === text ? `${text}.` : text;
  const counted = `seen in ${count[0]} of ${count[1]}`;
  const already = new RegExp(`(?:seen )?in ${count[0]} of (?:the )?${count[1]}(?!\\d)|\\(${count[0]} of ${count[1]}\\)`).test(phrase);
  if (already) return /[.!?]$/.test(text) ? text : `${phrase}.`;
  return `${phrase}, ${counted}.`;
}

const TRANSCRIPTS_SMALL = "transcripts read for the breakdown";
const TRANSCRIPTS_MISSING = "transcripts read not measured";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function clockShort(s: number): string {
  const r = Math.round(s);
  const h = Math.floor(r / 3600);
  const m = Math.floor((r % 3600) / 60);
  const sec = String(r % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

function cadenceLead(big: string, iso: string): string {
  const [year, month] = iso.slice(0, 7).split("-");
  const since = `${MONTHS[Number(month) - 1] ?? month} ${year}`;
  if (big === "Daily") return `Posts almost every day (since ${since}).`;
  if (big === "2–3 a week") return `Posts a few times a week (since ${since}).`;
  if (big === "Weekly") return `Posts about once a week (since ${since}).`;
  if (big === "Every 2 weeks") return `Posts about every two weeks (since ${since}).`;
  if (big === "Monthly") return `Posts about once a month (since ${since}).`;
  return `Posts ${big.toLowerCase()} (since ${since}).`;
}

function uploadsStandIn(t: ChannelTeardown): Figure | undefined {
  if (t.cadence.videosPerMonth === undefined) return undefined;
  return { id: "cadence", big: ratioShown(t.cadence.videosPerMonth).toFixed(1), small: "uploads a month", estimate: false, standIn: "uploads" };
}

/** Length, then the most viewed video, when normal views are not measured. */
function standInFigures(t: ChannelTeardown): Figure[] {
  const cards: Figure[] = [];
  const seconds = t.medianDurationSeconds ?? t.length.distribution?.median;
  if (seconds !== undefined) cards.push({ id: "usual-level", big: clockShort(seconds), small: "typical length", estimate: false, standIn: "length" });
  const top = t.longVideos.filter((v) => typeof v.views === "number").sort((a, b) => b.views! - a.views! || a.id.localeCompare(b.id))[0];
  if (top && typeof top.views === "number") cards.push({ id: "highest-ratio", big: twoSig(top.views), small: `most viewed: ${top.title}`, estimate: false, standIn: "top" });
  return cards;
}

/** The fourth key figure. It copies a count. It does not decide which transcript is readable. */
function transcriptsFigure(counted: { read: number; of: number } | undefined): Figure | { id: "transcripts-read"; notMeasured: string } {
  if (!counted || counted.read < 1) return { id: "transcripts-read", notMeasured: TRANSCRIPTS_MISSING };
  return { id: "transcripts-read", big: `${counted.read} of ${counted.of}`, small: TRANSCRIPTS_SMALL, estimate: false, transcripts: counted };
}

/** The channel's most used title frame, as the report and the headline take it. */
function mostUsedFrame(t: ChannelTeardown): ReportExtras["frame"] {
  const tf = t.titleForms;
  const top = tf.measured ? tf.frames[0] : undefined;
  return top ? { pattern: top.pattern, titles: top.titles, of: tf.titles } : undefined;
}

export function buildReport(t: ChannelTeardown, extras: ReportExtras = {}): Report {
  const u = t.usualLevel;
  const titleOf = new Map(t.longVideos.map((v) => [v.id, v.title] as const));
  const ratioOf = new Map(u.videos.map((v) => [v.id, v] as const));
  const ev = (id: string): Evidence => {
    const r = ratioOf.get(id);
    return { videoId: id, title: titleOf.get(id) ?? id, url: watchUrl(id), ...(r ? { ratio: ratioShown(r.ratio), outperformer: r.outperformer } : {}) };
  };

  // Keep: breakdown or R3 lines when present; otherwise the traits more common among top videos.
  const reported = t.topVsRest.traits.filter((x) => x.reported).sort((a, b) => a.p - b.p || b.differencePoints - a.differencePoints || (a.id < b.id ? -1 : 1));
  const fromBreakdown = extras.transcriptBreakdown === true;
  const keep: ReportLine[] = fromBreakdown ? [...(extras.keep ?? [])] : (extras.keep ?? []).slice(0, REPORT.maxLines);
  if (keep.length === 0 && !fromBreakdown)
    for (const x of reported.slice(0, REPORT.maxLines))
      keep.push({ id: `trait:${x.id}`, text: x.label, count: x.top, note: `of top videos vs ${x.rest[0]} of ${x.rest[1]} others · more common among top videos`, kind: x.judgment ? "judgment" : "measured", ...capped(x.evidence.map(ev)) });

  // Change: breakdown or R3 lines, then the title frame when it is in at least 30% of titles.
  const change: ReportLine[] = [...(extras.change ?? [])];
  const passedChange = new Set(change.map((line) => line.id));
  const f = extras.frame ?? mostUsedFrame(t);
  if (!(fromBreakdown && passedChange.has("title-frame")) && f && f.titles.length >= TITLE_FRAMES.changeLineMinShare * f.of)
    change.push({ id: "frame", text: `Title frame "${f.pattern}"`, count: [f.titles.length, f.of], note: "titles", kind: "measured", ...capped(f.titles.map(ev)) });
  const th = t.thumbnails;
  const fam = th.measured ? th.families[0] : undefined;
  if (!(fromBreakdown && passedChange.has("thumbnail-family")) && fam && fam.videos.length >= THUMBNAILS.familyChangeShare * th.read)
    change.push({ id: "thumb-family", text: "Thumbnail family (same layout by perceptual hash)", count: [fam.videos.length, th.read], note: "thumbnails", kind: "measured", ...capped(fam.videos.map(ev)) });

  // Not measured, each with its code and unlock action.
  const notMeasured: NotMeasuredLine[] = [];
  const nm = (part: string, code: NotMeasuredCode, reason: string) => notMeasured.push({ part, code, reason, unlock: unlock(code, t) });
  if (!u.measured) nm("Views relative to the usual level", /no video has a known date/.test(u.notMeasured ?? "") ? "no-dates" : /no reference time/.test(u.notMeasured ?? "") ? "no-reference-time" : "channel-small", (u.notMeasured ?? "").replace(/^Not measured: /, ""));
  else if (u.excluded.tooRecentOrAgeUnknown) {
    const n = u.excluded.tooRecentOrAgeUnknown;
    const noun = n === 1 ? "video" : "videos";
    const verb = n === 1 ? "is" : "are";
    nm("Recent videos", "too-recent", `${n} ${noun} under ${USUAL_LEVEL.minAgeDays} days old or of unknown age ${verb} not compared yet`);
  }
  if (u.measured && !t.topVsRest.measured) nm("Top videos vs the rest", "few-top", (t.topVsRest.notMeasured ?? "").replace(/^Not measured: /, ""));
  if (t.titleForms.measured && t.titleForms.notMeasured) nm("Title traits that depend on language", "not-english", "titles are not in English, so questions, \"you\" and capitalized words are not measured");
  if (!t.topics.measured) nm("Topic groups", "channel-small", (t.topics.notMeasured ?? "").replace(/^Not measured: /, "").replace(/\.$/, ""));
  if (!t.thumbnails.measured) nm("Thumbnails", "few-thumbnails", t.thumbnails.notMeasured!);
  else if (!t.thumbnails.labelled) nm("What thumbnails show", "needs-agent", "the thumbnails were not labelled");
  if (t.length.notMeasured) nm("Length per period", "channel-small", t.length.notMeasured.replace(/^Not measured: /, ""));
  const cad = cadence(t);
  if ("notMeasured" in cad) nm("Cadence", "few-dated", cad.notMeasured);
  if (!t.inflection.found && /needed/.test(t.inflection.reason ?? "")) nm("Inflection point", "channel-small", t.inflection.reason!.replace(/\.$/, ""));
  nm("Labels and levels", "calibration", "The 3× breakout line may be tuned later");

  // Key figures. A card that cannot be computed is replaced by one that can.
  const figures: Report["figures"] = [];
  if (!("notMeasured" in cad)) figures.push(cad);
  else figures.push(uploadsStandIn(t) ?? cad);
  if (u.measured && u.videos.length) {
    const newest = t.longVideos.map((v) => ratioOf.get(v.id)).filter((x) => x !== undefined).slice(0, REPORT.usualLevelNewest);
    const level = median(newest.map((x) => x.usualLevel))!;
    const trend = t.inflection.found ? `, rose around upload ${t.inflection.position}` : "";
    figures.push({ id: "usual-level", big: `~${twoSig(level)}`, small: `normal views of the ${REPORT.usualLevelNewest} newest measured videos${trend}`, estimate: true });
    const top = u.videos[0]!;
    figures.push({ id: "highest-ratio", big: `${ratioShown(top.ratio).toFixed(1)}×`, small: `highest ratio: ${top.title}${top.outperformer ? " · breakout (3× normal views)" : ""}`, estimate: true });
  } else {
    for (const card of standInFigures(t)) figures.push(card);
  }
  figures.push(transcriptsFigure(extras.transcriptsRead ?? t.transcriptsRead));

  // Timeline, oldest first.
  const long = [...t.longVideos].reverse();
  const points: TimelinePoint[] = long
    .filter((v) => typeof v.views === "number")
    .map((v, i) => {
      const r = ratioOf.get(v.id);
      const d = dateOf(v.publishedAt);
      return { id: v.id, title: v.title, views: v.views!, order: i + 1, ...(d !== undefined ? { date: new Date(d).toISOString().slice(0, 10) } : {}), ...(r ? { usualLevel: r.usualLevel, ratio: ratioShown(r.ratio) } : {}), outperformer: r?.outperformer ?? false };
    });
  const axis = points.length && points.filter((p) => p.date).length >= REPORT.datedShareForAxis * points.length ? "date" : "order";
  const usualMedian = median(points.filter((p) => p.usualLevel !== undefined).map((p) => p.usualLevel!));
  const log = usualMedian !== undefined && Math.max(...points.map((p) => p.views)) > REPORT.logScaleRatio * usualMedian;

  // Do this next: only commands that exist in this version, in the spec's priority order.
  const next: NextStep[] = [];
  const fixable = notMeasured.find((x) => x.code === "no-dates" || x.code === "few-dated" || x.code === "too-recent" || x.code === "captions-locked");
  if (fixable) next.push({ text: fixable.unlock });
  const c = extras.commands ?? {};
  if (c.diff) next.push({ text: "Check your draft titles against this channel.", command: 'unbox diff --title "..."' });
  if (c.video && u.videos[0]) next.push({ text: "Tear down the video furthest above the usual level.", command: `unbox video ${u.videos[0].id}` });
  if (c.channels) next.push({ text: "Add 2–4 channels from your niche to see what the niche shares, not one channel.", command: "unbox @… @… @this-channel" });
  if (c.mine) next.push({ text: "Put your own channel next to this one.", command: "unbox @this-channel --mine @yourchannel" });

  const h = headline(t, { frame: f });
  const fewVideo = fewVideoBullets(t);
  const lead: string[] = [];
  if (!("notMeasured" in cad) && t.firstUpload) lead.push(cadenceLead(cad.big, t.firstUpload));
  if (fromBreakdown) {
    if (keep[0]) lead.push(leadWithCount(printedLine(keep[0].id, keep[0].text, "en", t, keep[0].note), keep[0].count));
    if (change[0]) lead.push(leadWithCount(printedLine(change[0].id, change[0].text, "en", t, change[0].note), change[0].count));
  } else {
    if (keep[0]) lead.push(`More common among top videos: ${printedLine(keep[0].id, keep[0].text, "en", t, keep[0].note)}, ${keep[0].count![0]} of ${keep[0].count![1]}.`);
    if (change[0]) lead.push(`A repeated pattern on this channel: ${printedLine(change[0].id, change[0].text, "en", t, change[0].note)}, ${change[0].count![0]} of ${change[0].count![1]}.`);
  }

  return {
    channel: t.channel,
    videos: t.videos,
    ...(t.readAt ? { readDate: t.readAt.slice(0, 10) } : {}),
    headline: h,
    ...(fewVideo.length ? { fewVideo } : {}),
    lead,
    figures,
    timeline: { axis, points, log, ...(t.inflection.found ? { inflectionAt: t.inflection.videoId! } : {}) },
    keep,
    change: fromBreakdown ? change : change.slice(0, REPORT.maxLines),
    next: next.slice(0, REPORT.maxLines),
    oneChannel: true,
    notMeasured,
    notInThisVersion: [
      ...(fromBreakdown ? [] : ["channel breakdown from transcripts (What drives views, Channel playbook)"]),
      // Video teardown, several channels side by side and your own channel are in the CLI and the extension since 0.6.0.
      "title check",
      "next video ideas",
    ],
    teardown: t,
  };
}

