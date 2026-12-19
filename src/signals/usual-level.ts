import { CHANNEL_TIER, OUTPERFORMER, SHORTS_MAX_SECONDS, USUAL_LEVEL } from "../config.ts";
import { median, ratioShown } from "../stats.ts";
import type { ChannelSnapshot, Video } from "../types.ts";
import { channelTier } from "./channel-tier.ts";

/**
 * Views relative to the channel's usual level (PRD R1, section 7).
 * Spec: design/specs/2026-12-07-usual-level-ratio.md. Pure: snapshot and reference time in, numbers out.
 */

export interface RatioLine {
  id: string;
  title: string;
  views: number;
  usualLevel: number;
  ratio: number;
  /** How many videos the usual level was taken from (the same number on each side). */
  neighbours: number;
  /** Ratio of 3.0× or more as printed: "outperformer (provisional)" (design/specs/2026-12-07-outperformer-label.md). */
  outperformer: boolean;
  publishedAt?: string;
  /** Early or small tier, and the video is under 28 days old. */
  earlyViews?: boolean;
}

export interface UsualLevel {
  measured: boolean;
  measuredCount: number;
  eligible: number;
  /** Every video in the snapshot is in exactly one of these or in measuredCount. */
  excluded: {
    short: number;
    lengthUnknown: number;
    viewsUnknown: number;
    tooRecentOrAgeUnknown: number;
    channelBelowMinimum: number;
    tooCloseToEdge: number;
    usualLevelUnder100: number;
  };
  /** Why the channel is not measured, when it is not. */
  notMeasured?: string;
  /** Measured videos, by ratio descending, then id. */
  videos: RatioLine[];
  /** The label's threshold, whether it is still provisional, and how many measured videos carry it. */
  outperformer: { ratio: number; provisional: boolean; count: number };
}

const DAY_MS = 86_400_000;
const dateOf = (s: string | undefined) => (s === undefined ? undefined : Number.isNaN(Date.parse(s)) ? undefined : Date.parse(s));

const noneExcluded = (): UsualLevel["excluded"] => ({ short: 0, lengthUnknown: 0, viewsUnknown: 0, tooRecentOrAgeUnknown: 0, channelBelowMinimum: 0, tooCloseToEdge: 0, usualLevelUnder100: 0 });

const noLabel = () => ({ ratio: OUTPERFORMER.ratio, provisional: OUTPERFORMER.provisional, count: 0 });

/** The result when the part cannot be computed at all, for example with no reference time. */
export function notMeasuredUsualLevel(reason: string): UsualLevel {
  return { measured: false, measuredCount: 0, eligible: 0, excluded: noneExcluded(), notMeasured: reason, videos: [], outperformer: noLabel() };
}

/**
 * Eligible videos (long-form, views known, old enough), newest first, and the count left out per reason.
 * Shared with the inflection point so both parts use the same videos.
 */
export function eligibleVideos(snapshot: ChannelSnapshot, now: number, cfg: typeof USUAL_LEVEL = USUAL_LEVEL): { eligible: ChannelSnapshot["videos"]; excluded: UsualLevel["excluded"] } {
  const excluded = noneExcluded();
  const oldEnough = now - cfg.minAgeDays * DAY_MS;
  // Newest first. Once a video dated old enough is passed, every older video in upload order is old enough too.
  let olderThanCutoff = false;
  const eligible: (typeof snapshot.videos)[number][] = [];
  for (const v of snapshot.videos) {
    const date = dateOf(v.publishedAt);
    if (date !== undefined && date <= oldEnough) olderThanCutoff = true;
    const ageOk = date !== undefined ? date <= oldEnough : olderThanCutoff;
    if (v.durationSeconds !== undefined && v.durationSeconds <= SHORTS_MAX_SECONDS) excluded.short++;
    else if (v.durationSeconds === undefined) excluded.lengthUnknown++;
    else if (typeof v.views !== "number" || !Number.isFinite(v.views)) excluded.viewsUnknown++;
    else if (!ageOk) excluded.tooRecentOrAgeUnknown++;
    else eligible.push(v);
  }
  return { eligible, excluded };
}

/** Long-form videos with a public view count. Young and undated videos stay in. */
function comparedVideos(snapshot: ChannelSnapshot): { compared: Video[]; excluded: UsualLevel["excluded"] } {
  const excluded = noneExcluded();
  const compared: Video[] = [];
  for (const v of snapshot.videos) {
    if (v.durationSeconds !== undefined && v.durationSeconds <= SHORTS_MAX_SECONDS) excluded.short++;
    else if (v.durationSeconds === undefined) excluded.lengthUnknown++;
    else if (typeof v.views !== "number" || !Number.isFinite(v.views)) excluded.viewsUnknown++;
    else compared.push(v);
  }
  return { compared, excluded };
}

function earlyViews(video: Video, now: number): boolean {
  const date = dateOf(video.publishedAt);
  if (date === undefined) return false;
  return now - date < USUAL_LEVEL.minAgeDays * DAY_MS;
}

function ratioLine(video: Video, level: number, neighbours: number, now: number, tagEarly: boolean): RatioLine {
  const ratio = video.views! / level;
  return {
    id: video.id,
    title: video.title,
    views: video.views!,
    usualLevel: level,
    ratio,
    neighbours,
    outperformer: ratioShown(ratio) >= OUTPERFORMER.ratio,
    ...(video.publishedAt !== undefined ? { publishedAt: video.publishedAt } : {}),
    ...(tagEarly && earlyViews(video, now) ? { earlyViews: true } : {}),
  };
}

function finish(base: { measuredCount: number; eligible: number; videos: RatioLine[]; outperformer: UsualLevel["outperformer"] }, excluded: UsualLevel["excluded"], videos: RatioLine[]): UsualLevel {
  videos.sort((a, b) => b.ratio - a.ratio || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { ...base, measured: true, measuredCount: videos.length, excluded, videos, outperformer: { ...noLabel(), count: videos.filter((v) => v.outperformer).length } };
}

function medianUsualLevel(snapshot: ChannelSnapshot, now: number, tier: "ultra" | "early" | "small"): UsualLevel {
  const { compared, excluded } = comparedVideos(snapshot);
  const eligible = eligibleVideos(snapshot, now).eligible.length;
  const base = { measuredCount: 0, eligible, videos: [] as RatioLine[], outperformer: noLabel() };
  if (tier === "ultra") {
    excluded.channelBelowMinimum += compared.length;
    const n = compared.length;
    return { ...base, measured: false, excluded, notMeasured: `Not measured: ${n} long-form ${n === 1 ? "video" : "videos"}, so each video is listed on its own.` };
  }
  if (compared.length < CHANNEL_TIER.earlyMinCompared) {
    excluded.channelBelowMinimum += compared.length;
    return { ...base, measured: false, excluded, notMeasured: `Not measured: ${compared.length} long-form ${compared.length === 1 ? "video" : "videos"} with views, ${CHANNEL_TIER.earlyMinCompared} needed.` };
  }
  const videos: RatioLine[] = [];
  compared.forEach((v, i) => {
    let around: number[];
    if (tier === "small") {
      const k = Math.min(CHANNEL_TIER.smallWindow, i, compared.length - 1 - i);
      around = k >= CHANNEL_TIER.smallMinPerSide
        ? [...compared.slice(i - k, i), ...compared.slice(i + 1, i + 1 + k)].map((n) => n.views!)
        : compared.filter((_, j) => j !== i).map((n) => n.views!);
    } else {
      around = compared.filter((_, j) => j !== i).map((n) => n.views!);
    }
    const level = median(around)!;
    if (level < USUAL_LEVEL.minUsualLevel) return void excluded.usualLevelUnder100++;
    videos.push(ratioLine(v, level, around.length, now, true));
  });
  return finish(base, excluded, videos);
}

export function usualLevel(snapshot: ChannelSnapshot, now: number, cfg: typeof USUAL_LEVEL = USUAL_LEVEL): UsualLevel {
  const tier = channelTier(snapshot, now);
  if (tier === "ultra" || tier === "early" || tier === "small" || tier === "none") {
    if (tier === "none") {
      const { compared, excluded } = comparedVideos(snapshot);
      excluded.channelBelowMinimum += compared.length;
      return { measured: false, measuredCount: 0, eligible: 0, excluded, notMeasured: "Not measured: no long-form videos.", videos: [], outperformer: noLabel() };
    }
    return medianUsualLevel(snapshot, now, tier);
  }
  const { eligible, excluded } = eligibleVideos(snapshot, now, cfg);
  const base = { measuredCount: 0, eligible: eligible.length, videos: [] as RatioLine[], outperformer: noLabel() };
  if (!snapshot.videos.some((v) => dateOf(v.publishedAt) !== undefined)) {
    excluded.channelBelowMinimum += eligible.length;
    return { ...base, measured: false, excluded, notMeasured: `Not measured: no video has a known date, so videos under ${cfg.minAgeDays} days cannot be told apart. Set YOUTUBE_API_KEY to read exact dates.` };
  }
  if (eligible.length < cfg.minEligible) {
    excluded.channelBelowMinimum += eligible.length;
    return { ...base, measured: false, excluded, notMeasured: `Not measured: ${eligible.length} eligible ${eligible.length === 1 ? "long-form video" : "long-form videos"} older than ${cfg.minAgeDays} days, ${cfg.minEligible} needed.` };
  }
  const videos: RatioLine[] = [];
  eligible.forEach((v, i) => {
    const k = Math.min(cfg.window, i, eligible.length - 1 - i);
    if (k < cfg.minPerSide) return void excluded.tooCloseToEdge++;
    const around = [...eligible.slice(i - k, i), ...eligible.slice(i + 1, i + 1 + k)].map((n) => n.views!);
    const level = median(around)!;
    if (level < cfg.minUsualLevel) return void excluded.usualLevelUnder100++;
    videos.push({ id: v.id, title: v.title, views: v.views!, usualLevel: level, ratio: v.views! / level, neighbours: around.length, outperformer: ratioShown(v.views! / level) >= OUTPERFORMER.ratio, ...(v.publishedAt !== undefined ? { publishedAt: v.publishedAt } : {}) });
  });
  videos.sort((a, b) => b.ratio - a.ratio || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { ...base, measured: true, measuredCount: videos.length, excluded, videos, outperformer: { ...noLabel(), count: videos.filter((v) => v.outperformer).length } };
}
