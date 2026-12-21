import { FEW_VIDEO, OUTPERFORMER, REPORT, TITLE_FRAMES } from "../config.ts";
import { median, ratioShown } from "../stats.ts";
import type { ChannelTeardown } from "../teardown.ts";
import { lineLabel, WEEKDAYS_EN, WEEKDAYS_VI } from "./wording.ts";

/**
 * The headline: one sentence chosen by code from fixed templates, the first whose condition holds
 * (spec: design/specs/2026-12-07-html-report.md, section 1, and design/specs/2026-12-17-few-video-headlines.md).
 * Templates fill in only numbers, counts and code-made phrases, never agent text.
 * Printed sentences do not add "provisional". The stored flag stays on the config.
 */

export type TemplateId = "H1" | "H2" | "H3" | "H4" | "H5" | "H6" | "H7" | "H8";

/** Facts in "What we can already tell". The H8 headline uses them only when the usual level was not measured. */
export interface FewVideoFacts {
  gapDays?: number;
  perMonth?: number;
  weekday?: { day: number; seen: number; of: number };
  top?: { title: string; views: number; median: number; times: number; others: number };
  minutes?: number;
  titleStyle?: { id: string; label: string; seen: number; of: number };
  frame?: { pattern: string; n: number; of: number };
}

export interface Headline {
  template: TemplateId;
  text: string;
  /** Rests on a view comparison: the estimate sentence is printed under it. */
  estimate: boolean;
  /** Set when the headline is the few-video takeaway, so the Vietnamese line uses the same facts. */
  few?: FewVideoFacts;
}

/** One decimal, or a whole number when the tenth is 0. The same rounding as other ratios. */
export function timesShown(n: number): string {
  const rounded = ratioShown(n);
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

const countShown = (n: number) => (Number.isInteger(n) ? n.toLocaleString("en-US") : n.toLocaleString("en-US", { maximumFractionDigits: 1, minimumFractionDigits: 1 }));

/** "1 day", "7 days". A gap of 0 is worded separately, as "under 1 day". */
const noun = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Every template, so tests can run them all with every phrase. */
export const TEMPLATES = {
  H1: (n: number, m: number, phrase: string) => `${n} of ${noun(m, "channel", "channels")} ${n === 1 ? "shares" : "share"} this: ${phrase}`,
  H2: (rise: string, where: string) => `This channel's usual level rose about ${rise}× around ${where} and stayed there`,
  H3: (a: number, b: number, phrase: string, c: number, d: number) => `${a} of the ${noun(b, "video", "videos")} furthest above this channel's usual level ${phrase}, vs ${c} of ${noun(d, "other", "others")}`,
  H4: (phrase: string, n: number, m: number) => `${phrase}, seen in ${n} of ${noun(m, "video", "videos")}`,
  H5: (n: number, m: number, pattern: string) => `${n} of ${noun(m, "title", "titles")} ${n === 1 ? "shares" : "share"} one title frame: "${pattern}"`,
  H6: (m: number, k: number) => {
    const group = noun(m, "video", "videos");
    const they = m === 1 ? "It shares" : "They share";
    if (k === 0 && m === 1) return `The 1 video did not get ${OUTPERFORMER.ratio}× this channel's normal views. It shares no title trait we can see yet.`;
    if (k === 0) return `None of the ${group} got ${OUTPERFORMER.ratio}× this channel's normal views. ${they} no title trait we can see yet.`;
    return `${k} of ${group} got ${OUTPERFORMER.ratio}× or more this channel's normal views. ${they} no title trait we can see yet.`;
  },
  H7: (hasFacts: boolean) => (hasFacts ? "Not enough long-form videos to compare views yet. Here's what we can already tell." : "Not enough long-form videos to compare views yet."),
} as const;

/** The same templates in Vietnamese. The printed sentence does not add "provisional". */
export const TEMPLATES_VI = {
  H1: (n: number, m: number, phrase: string) => `${n} trên ${m} kênh có điểm chung này: ${phrase}`,
  H2: (rise: string, where: string) => `Mức thường ngày của kênh này tăng khoảng ${rise}× quanh ${where} và giữ ở mức đó`,
  H3: (a: number, b: number, phrase: string, c: number, d: number) => `Trong ${b} video đứng xa nhất so với mức thường ngày của kênh, ${a} video ${phrase}, so với ${c} trên ${d} video còn lại`,
  H4: (phrase: string, n: number, m: number) => `${phrase}, thấy ở ${n} trên ${m} video đã đọc`,
  H5: (n: number, m: number, pattern: string) => `${n} trên ${m} tiêu đề dùng cùng một khung tiêu đề: "${pattern}"`,
  H6: (m: number, k: number) => {
    if (m === 1 && k === 0) return `Video này không có lượt xem gấp ${OUTPERFORMER.ratio} lần mức thường của kênh. Chưa thấy điểm chung ở tiêu đề.`;
    if (m === 1) return `Video này có lượt xem gấp ${OUTPERFORMER.ratio} lần trở lên so với mức thường của kênh. Chưa thấy điểm chung ở tiêu đề.`;
    if (k === 0) return `Không video nào trong ${m} video có lượt xem gấp ${OUTPERFORMER.ratio} lần mức thường của kênh. Chưa thấy điểm chung ở tiêu đề.`;
    return `${k} trên ${m} video có lượt xem gấp ${OUTPERFORMER.ratio} lần trở lên so với mức thường của kênh. Chưa thấy điểm chung ở tiêu đề.`;
  },
  H7: (hasFacts: boolean) => (hasFacts ? "Kênh còn ít video để so lượt xem. Đây là những gì đã thấy được." : "Kênh còn ít video để so lượt xem."),
} as const;

/** The reported trait the headline uses for H3: lowest p, then the largest difference. */
export function reportedTrait(t: ChannelTeardown) {
  return t.topVsRest.traits.filter((x) => x.reported).sort((a, b) => a.p - b.p || b.differencePoints - a.differencePoints || (a.id < b.id ? -1 : 1))[0];
}

/** True when the usual level was not measured, which is below FEW_VIDEO.minEligible eligible videos. */
export function fewVideoMode(t: ChannelTeardown): boolean {
  return !t.usualLevel.measured && t.usualLevel.eligible < FEW_VIDEO.minEligible;
}

/**
 * The most-viewed long-form video against the median views of the others.
 * Needs two videos with a public view count. This is not a usual-level ratio.
 */
export function topVersusMedian(videos: { id: string; title: string; views?: number }[]): FewVideoFacts["top"] {
  const rows = videos.filter((v): v is { id: string; title: string; views: number } => typeof v.views === "number" && Number.isFinite(v.views));
  if (rows.length < 2) return undefined;
  const sorted = [...rows].sort((a, b) => b.views - a.views || (a.id < b.id ? -1 : 1));
  const top = sorted[0]!;
  const rest = median(sorted.slice(1).map((v) => v.views));
  if (rest === undefined || rest <= 0) return undefined;
  return { title: top.title, views: top.views, median: rest, times: top.views / rest, others: sorted.length - 1 };
}

/** Facts for the section on every channel. Undefined when nothing can be said. */
function tellFacts(t: ChannelTeardown): FewVideoFacts | undefined {
  const facts: FewVideoFacts = {};
  if (t.cadence.measured && t.cadence.medianGapDays !== undefined) {
    facts.gapDays = Math.round(t.cadence.medianGapDays);
    if (t.cadence.videosPerMonth !== undefined) facts.perMonth = t.cadence.videosPerMonth;
    const busiest = [...(t.cadence.weekdays ?? [])].sort((a, b) => b.seen - a.seen || a.day - b.day)[0];
    if (busiest && busiest.of > 0 && busiest.seen >= busiest.of * REPORT.weekdayShare) facts.weekday = { day: busiest.day, seen: busiest.seen, of: busiest.of };
  }
  const top = topVersusMedian(t.longVideos);
  if (top) facts.top = top;
  if (t.medianDurationSeconds !== undefined) facts.minutes = Math.max(1, Math.round(t.medianDurationSeconds / 60));
  // The most common title trait, and only when it repeats across a share of the titles that a title frame also needs.
  const trait = t.titleForms.traits
    .filter((x) => x.seen > 0 && x.seen >= TITLE_FRAMES.minShare * t.titleForms.titles)
    .sort((a, b) => b.seen - a.seen || a.id.localeCompare(b.id))[0];
  if (trait && t.titleForms.titles > 0) facts.titleStyle = { id: trait.id, label: trait.label, seen: trait.seen, of: t.titleForms.titles };
  const frame = t.titleForms.frames[0];
  if (frame && t.titleForms.titles > 0) facts.frame = { pattern: frame.pattern, n: frame.titles.length, of: t.titleForms.titles };
  return facts.gapDays !== undefined || facts.top || facts.minutes !== undefined || facts.titleStyle || facts.frame ? facts : undefined;
}

/** Facts for the small-channel headline. Undefined when the usual level was measured, or when nothing can be said. */
export function fewVideoFacts(t: ChannelTeardown): FewVideoFacts | undefined {
  if (!fewVideoMode(t)) return undefined;
  return tellFacts(t);
}

function gapEn(days: number): string {
  return days <= 0 ? "under 1 day" : noun(days, "day", "days");
}

function uploadsEn(perMonth: number): string {
  const shown = timesShown(perMonth);
  return shown === "1" ? "about 1 upload a month" : `about ${shown} uploads a month`;
}

export function rhythmEn(facts: FewVideoFacts): string {
  const rate = facts.perMonth !== undefined ? `, ${uploadsEn(facts.perMonth)}` : "";
  const day = facts.weekday ? ` ${WEEKDAYS_EN[facts.weekday.day]} is the busiest day (${facts.weekday.seen} of ${facts.weekday.of}).` : "";
  return `The median gap between uploads is ${gapEn(facts.gapDays ?? 0)}${rate}.${day}`;
}

function gapVi(days: number): string {
  if (days <= 0) return "Các lần đăng cách nhau chưa đầy 1 ngày";
  if (days === 1) return "Các lần đăng cách nhau 1 ngày";
  return `Các lần đăng cách nhau ${days} ngày`;
}

export function rhythmVi(facts: FewVideoFacts): string {
  const rate = facts.perMonth !== undefined ? `, khoảng ${timesShown(facts.perMonth)} lần đăng một tháng` : "";
  const day = facts.weekday ? ` ${WEEKDAYS_VI[facts.weekday.day]} là ngày đăng nhiều nhất (${facts.weekday.seen} trên ${facts.weekday.of}).` : "";
  return `${gapVi(facts.gapDays ?? 0)}${rate}.${day}`;
}

function otherVideosEn(others: number): string {
  return others === 1 ? "the other video" : "the others";
}

export function topVersusEn(top: NonNullable<FewVideoFacts["top"]>, withTitle: boolean): string {
  const times = timesShown(top.times);
  const who = otherVideosEn(top.others);
  if (!withTitle) return `The most viewed video has ${times}× the median views of ${who}.`;
  const views = `${countShown(top.views)} ${top.views === 1 ? "view" : "views"}`;
  return `The most viewed video, "${top.title}", has ${times}× the median views of ${who} (${views}, median of ${who} ${countShown(top.median)}).`;
}

export function topVersusVi(top: NonNullable<FewVideoFacts["top"]>, withTitle: boolean): string {
  const times = timesShown(top.times);
  const views = countShown(top.views);
  const mid = countShown(top.median);
  if (top.others === 1) {
    return withTitle
      ? `Video được xem nhiều nhất, "${top.title}", có lượt xem gấp ${times} lần video còn lại (${views} lượt xem, video còn lại ${mid}).`
      : `Video được xem nhiều nhất có lượt xem gấp ${times} lần video còn lại.`;
  }
  return withTitle
    ? `Video được xem nhiều nhất, "${top.title}", có lượt xem gấp ${times} lần mức giữa của các video còn lại (${views} lượt xem, mức giữa ${mid}).`
    : `Video được xem nhiều nhất có lượt xem gấp ${times} lần mức giữa của các video còn lại.`;
}

/** Three to five plain-language bullets for the Markdown summary. Numbers come from the teardown. */
export function summaryBullets(t: ChannelTeardown): string[] {
  const rows = fewVideoBullets(t).map((row) => row.en);
  const head = headline(t).text;
  const out = [head, ...rows.filter((row) => row !== head && !head.includes(row))];
  if (out.length < 3 && t.videos > 0) out.push(`${t.videos} long-form videos are in this read.`);
  if (out.length < 3) out.push("This summary uses only the counts already measured on this channel.");
  return out.slice(0, 5);
}

/** Bullets for "What we can already tell". Empty when nothing can be said. Shown on every channel. */
/** What each "What we can already tell" bullet is about, so the HTML report can print each fact once. */
export type FewVideoTopic = "cadence" | "top" | "title-style" | "frame" | "length";

export function fewVideoBulletsWithTopic(t: ChannelTeardown): { topic: FewVideoTopic; en: string; vi: string }[] {
  const facts = tellFacts(t);
  if (!facts) return [];
  const rows: { topic: FewVideoTopic; en: string; vi: string }[] = [];
  if (facts.gapDays !== undefined) rows.push({ topic: "cadence", en: rhythmEn(facts), vi: rhythmVi(facts) });
  if (facts.top) rows.push({ topic: "top", en: topVersusEn(facts.top, true), vi: topVersusVi(facts.top, true) });
  if (facts.titleStyle) {
    const s = facts.titleStyle;
    rows.push({
      topic: "title-style",
      en: `Title style: ${s.label}, in ${s.seen} of ${noun(s.of, "title", "titles")}.`,
      vi: `Kiểu tiêu đề "${lineLabel(s.id)}" có ở ${s.seen} trên ${s.of} tiêu đề.`,
    });
  }
  if (facts.frame) {
    const f = facts.frame;
    rows.push({
      topic: "frame",
      en: `Title frame "${f.pattern}", in ${f.n} of ${noun(f.of, "title", "titles")}.`,
      vi: `Khung tiêu đề "${f.pattern}" có ở ${f.n} trên ${f.of} tiêu đề.`,
    });
  }
  if (facts.minutes !== undefined) rows.push({ topic: "length", en: `Typical length is ${noun(facts.minutes, "minute", "minutes")}.`, vi: `Độ dài thường gặp là ${facts.minutes} phút.` });
  return rows;
}

export function fewVideoBullets(t: ChannelTeardown): { en: string; vi: string }[] {
  return fewVideoBulletsWithTopic(t).map(({ en, vi }) => ({ en, vi }));
}

function findingHeadline(facts: FewVideoFacts): Headline | undefined {
  const bits: string[] = [];
  if (facts.gapDays !== undefined) bits.push(rhythmEn(facts));
  if (facts.top) bits.push(topVersusEn(facts.top, false));
  if (!bits.length) return undefined;
  return { template: "H8", text: bits.join(" "), estimate: facts.top !== undefined, few: facts };
}

export function headline(t: ChannelTeardown, extras: { frame?: { pattern: string; titles: string[]; of: number } } = {}): Headline {
  const inf = t.inflection;
  if (inf.found) {
    const where = `upload ${inf.position} of ${inf.of}${inf.date ? ` (${inf.date})` : ""}`;
    return { template: "H2", text: TEMPLATES.H2(inf.rise!.toFixed(1), where), estimate: true };
  }
  const x = reportedTrait(t);
  if (x) return { template: "H3", text: TEMPLATES.H3(x.top[0], x.top[1], x.phrase, x.rest[0], x.rest[1]), estimate: true };
  const f = extras.frame;
  if (f && f.titles.length >= TITLE_FRAMES.changeLineMinShare * f.of) return { template: "H5", text: TEMPLATES.H5(f.titles.length, f.of, f.pattern), estimate: false };
  if (t.usualLevel.measured) return { template: "H6", text: TEMPLATES.H6(t.videos, t.usualLevel.outperformer.count), estimate: true };
  const facts = fewVideoFacts(t);
  const finding = facts ? findingHeadline(facts) : undefined;
  if (finding) return finding;
  return { template: "H7", text: TEMPLATES.H7(facts !== undefined), estimate: false, ...(facts ? { few: facts } : {}) };
}
