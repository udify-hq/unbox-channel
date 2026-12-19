import { LENGTH, SHORTS_MAX_SECONDS, TOP_VS_REST } from "../config.ts";
import { median, quantile } from "../stats.ts";
import type { ChannelSnapshot } from "../types.ts";
import type { Trait } from "./traits.ts";
import type { UsualLevel } from "./usual-level.ts";

/**
 * Length of long-form videos (PRD R1). Spec: design/specs/2026-12-07-top-vs-rest-and-length.md, Part 2.
 * Pure: snapshot and usual level in, numbers out.
 */

export interface LengthPart {
  /** Long-form videos with a known length. */
  videos: number;
  distribution?: { shortest: number; q25: number; median: number; q75: number; longest: number };
  /** "quarters" when at least 80% of the videos have a date, else blocks of 10 by upload order. */
  periodKind?: "quarters" | "blocks";
  periods: { label: string; videos: number; medianSeconds?: number }[];
  topVsRest?: { topMedianSeconds?: number; restMedianSeconds?: number; top: number; rest: number };
  notMeasured?: string;
}

const isLong = (d: number | undefined): d is number => d !== undefined && d > SHORTS_MAX_SECONDS;
const dateOf = (s: string | undefined) => (s === undefined || Number.isNaN(Date.parse(s)) ? undefined : Date.parse(s));

export function lengthPart(snapshot: ChannelSnapshot, usual: UsualLevel, cfg: typeof LENGTH = LENGTH, compare: { minTop: number; minRest: number } = TOP_VS_REST): LengthPart {
  // Snapshot order is newest first; periods read oldest first.
  const long = snapshot.videos.filter((v) => isLong(v.durationSeconds)).reverse();
  const secs = long.map((v) => v.durationSeconds!);
  const out: LengthPart = { videos: long.length, periods: [] };
  if (long.length) {
    out.distribution = { shortest: Math.min(...secs), q25: quantile(secs, 0.25)!, median: median(secs)!, q75: quantile(secs, 0.75)!, longest: Math.max(...secs) };
  }
  if (long.length < cfg.minVideos) {
    out.notMeasured = `Not measured: ${long.length} ${long.length === 1 ? "long-form video" : "long-form videos"} with a known length, ${cfg.minVideos} needed for periods and top vs rest.`;
    return out;
  }
  const dated = long.filter((v) => dateOf(v.publishedAt) !== undefined);
  const groups = new Map<string, number[]>();
  if (dated.length >= cfg.datedShareForQuarters * long.length) {
    out.periodKind = "quarters";
    const keyed = dated.map((v) => {
      const d = new Date(dateOf(v.publishedAt)!);
      return { key: `${d.getUTCFullYear()} Q${Math.floor(d.getUTCMonth() / 3) + 1}`, s: v.durationSeconds! };
    });
    keyed.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    for (const { key, s } of keyed) groups.set(key, [...(groups.get(key) ?? []), s]);
  } else {
    out.periodKind = "blocks";
    for (let i = 0; i < long.length; i += cfg.blockSize) {
      const end = Math.min(i + cfg.blockSize, long.length);
      groups.set(`videos ${i + 1}–${end}${i === 0 ? " (oldest)" : ""}`, secs.slice(i, end));
    }
  }
  out.periods = [...groups].map(([label, xs]) => ({ label, videos: xs.length, ...(xs.length >= cfg.minPerPeriod ? { medianSeconds: median(xs)! } : {}) }));
  if (usual.measured) {
    const byId = new Map(long.map((v) => [v.id, v.durationSeconds!] as const));
    const pick = (top: boolean) => usual.videos.filter((v) => v.outperformer === top && byId.has(v.id)).map((v) => byId.get(v.id)!);
    const [t, r] = [pick(true), pick(false)];
    // Below the comparison's minimum the medians are not shown (spec: "the whole comparison" is Not measured).
    if (t.length >= compare.minTop && r.length >= compare.minRest) out.topVsRest = { top: t.length, rest: r.length, ...(t.length ? { topMedianSeconds: median(t)! } : {}), ...(r.length ? { restMedianSeconds: median(r)! } : {}) };
  }
  return out;
}

/** Length traits for the top-vs-rest comparison, relative to the channel's own lengths. */
export function lengthTraits(part: LengthPart): Trait[] {
  const d = part.distribution;
  if (!d || part.notMeasured) return [];
  return [
    { id: "length-above-median", label: "Longer than the channel's median length", phrase: "are longer than the channel's median length", has: (v) => (isLong(v.durationSeconds) ? v.durationSeconds > d.median : undefined) },
    { id: "length-below-q25", label: "Shorter than the channel's 25th percentile length", phrase: "are shorter than most of the channel's videos", has: (v) => (isLong(v.durationSeconds) ? v.durationSeconds < d.q25 : undefined) },
  ];
}
