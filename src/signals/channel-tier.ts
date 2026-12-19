import { BREAKDOWN_LINES, CHANNEL_TIER, SHORTS_MAX_SECONDS, USUAL_LEVEL } from "../config.ts";
import type { ChannelSnapshot } from "../types.ts";
import { eligibleVideos } from "./usual-level.ts";

/**
 * Confidence tier for a channel (issue #206).
 * Spec: design/specs/2026-12-19-small-channel-thresholds.md.
 * Snapshot and reference time in. No network, no clock, no model.
 */

export type ChannelTier = "none" | "ultra" | "early" | "small" | "established";

export interface ConfidenceBadge {
  en: string;
  vi: string;
}

/** Long-form videos the teardown counts: not a known Short. Unknown length stays in. */
export function longFormCount(snapshot: ChannelSnapshot): number {
  return snapshot.videos.filter((video) => !(video.durationSeconds !== undefined && video.durationSeconds <= SHORTS_MAX_SECONDS)).length;
}

/**
 * Tier from the long-form count and the eligible count.
 * Established needs at least 20 eligible videos. Without a reference time, a channel of 10 or more long-form videos stays small.
 */
export function channelTier(snapshot: ChannelSnapshot, now?: number): ChannelTier {
  const longForm = longFormCount(snapshot);
  if (longForm === 0) return "none";
  if (longForm <= CHANNEL_TIER.ultraMax) return "ultra";
  if (longForm <= CHANNEL_TIER.earlyMax) return "early";
  if (now === undefined) return "small";
  const eligible = eligibleVideos(snapshot, now).eligible.length;
  if (eligible >= USUAL_LEVEL.minEligible) return "established";
  return "small";
}

/** Badge for the report. Established channels and a channel with no long-form video have none. */
export function confidenceBadge(tier: ChannelTier, longForm: number): ConfidenceBadge | undefined {
  switch (tier) {
    case "none":
    case "established":
      return undefined;
    case "ultra":
    case "early": {
      const noun = longForm === 1 ? "video" : "videos";
      return { en: `Early signal (${longForm} ${noun})`, vi: `Tín hiệu sớm (${longForm} video)` };
    }
    case "small":
      return { en: `Small sample (${longForm} videos)`, vi: `Mẫu nhỏ (${longForm} video)` };
    default: {
      const never: never = tier;
      return never;
    }
  }
}

/** Transcript and visual-style floor. 1 to 9 long-form videos use 3. Larger channels keep 6. */
export function readableFloorFor(snapshot: ChannelSnapshot): number {
  const longForm = longFormCount(snapshot);
  if (longForm >= 1 && longForm <= CHANNEL_TIER.earlyMax) return CHANNEL_TIER.earlyReadableFloor;
  return BREAKDOWN_LINES.readableFloor;
}
