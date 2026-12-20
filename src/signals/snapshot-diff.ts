import { SNAPSHOT_DIFF } from "../config.ts";
import { cacheGet, cachePut } from "../ingest/cache.ts";
import { median } from "../stats.ts";
import type { ChannelTeardown } from "../teardown.ts";

/**
 * Compact local snapshot and the diff against the previous run (issue #218).
 * The teardown stays pure. This module reads and writes the local cache only.
 */

export interface CompactVideo {
  id: string;
  title: string;
  views?: number;
  publishedAt?: string;
}

export interface CompactSnapshot {
  version: 1;
  savedAt: string;
  medianViews?: number;
  videos: CompactVideo[];
  outperformerIds: string[];
  titleTraits: string[];
  titleFrames: string[];
  topics: string[];
}

export interface WhatChanged {
  previousSavedAt: string;
  previousDate: string;
  unchanged: boolean;
  newVideos: { title: string; views?: number }[];
  newVideosMore: number;
  rising: { title: string; previousViews: number; views: number; gain: number; newBreakout: boolean }[];
  median?: { previous: number; current: number; percent: number };
  emerged: string[];
  dropped: string[];
}

const KIND = "snapshots";

const count = (n: number) => n.toLocaleString("en-US");

function patternsOf(teardown: ChannelTeardown): Pick<CompactSnapshot, "titleTraits" | "titleFrames" | "topics"> {
  return {
    titleTraits: teardown.titleForms.measured ? teardown.titleForms.traits.map((trait) => trait.label) : [],
    titleFrames: teardown.titleForms.measured ? teardown.titleForms.frames.map((frame) => frame.pattern) : [],
    topics: teardown.topics.measured ? teardown.topics.groups.map((group) => group.keywords.join(" · ")) : [],
  };
}

/** The compact snapshot for one teardown. */
export function compactSnapshot(teardown: ChannelTeardown, savedAt: string): CompactSnapshot {
  const views = teardown.longVideos.map((video) => video.views).filter((value): value is number => typeof value === "number");
  const medianViews = median(views);
  return {
    version: 1,
    savedAt,
    ...(medianViews !== undefined ? { medianViews } : {}),
    videos: teardown.longVideos.map((video) => ({
      id: video.id,
      title: video.title,
      ...(video.views !== undefined ? { views: video.views } : {}),
      ...(video.publishedAt !== undefined ? { publishedAt: video.publishedAt } : {}),
    })),
    outperformerIds: teardown.usualLevel.videos.filter((video) => video.outperformer).map((video) => video.id),
    ...patternsOf(teardown),
  };
}

function readPrevious(channelId: string): CompactSnapshot | undefined {
  const text = cacheGet(KIND, channelId);
  if (text === undefined) return undefined;
  try {
    const parsed = JSON.parse(text) as CompactSnapshot;
    if (parsed?.version !== 1 || !Array.isArray(parsed.videos) || typeof parsed.savedAt !== "string") return undefined;
    return parsed;
  } catch {
    return undefined;
  }
}

function patternList(snapshot: CompactSnapshot): string[] {
  return [
    ...snapshot.titleTraits.map((label) => `Title trait: ${label}`),
    ...snapshot.titleFrames.map((pattern) => `Title frame: ${pattern}`),
    ...snapshot.topics.map((topic) => `Topic: ${topic}`),
  ];
}

/** Compare two compact snapshots. A missing measure adds no line of that kind. */
export function diffSnapshots(previous: CompactSnapshot, current: CompactSnapshot): WhatChanged {
  const previousIds = new Set(previous.videos.map((video) => video.id));
  const previousById = new Map(previous.videos.map((video) => [video.id, video]));
  const previousBreakouts = new Set(previous.outperformerIds);
  const currentBreakouts = new Set(current.outperformerIds);
  const fresh = current.videos
    .filter((video) => !previousIds.has(video.id))
    .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "") || a.id.localeCompare(b.id));
  const rising = current.videos
    .flatMap((video) => {
      const before = previousById.get(video.id);
      if (!before || typeof before.views !== "number" || typeof video.views !== "number") return [];
      const gain = video.views - before.views;
      if (gain <= 0) return [];
      return [{
        title: video.title,
        previousViews: before.views,
        views: video.views,
        gain,
        newBreakout: currentBreakouts.has(video.id) && !previousBreakouts.has(video.id),
      }];
    })
    .sort((a, b) => b.gain - a.gain || a.title.localeCompare(b.title))
    .slice(0, SNAPSHOT_DIFF.maxRising);
  const median =
    typeof previous.medianViews === "number" &&
    typeof current.medianViews === "number" &&
    previous.medianViews > 0 &&
    previous.medianViews !== current.medianViews
      ? {
          previous: previous.medianViews,
          current: current.medianViews,
          percent: Math.round(((current.medianViews - previous.medianViews) / previous.medianViews) * 1000) / 10,
        }
      : undefined;
  const beforePatterns = new Set(patternList(previous));
  const nowPatterns = new Set(patternList(current));
  const emerged = [...nowPatterns].filter((pattern) => !beforePatterns.has(pattern)).sort();
  const dropped = [...beforePatterns].filter((pattern) => !nowPatterns.has(pattern)).sort();
  const newVideos = fresh.slice(0, SNAPSHOT_DIFF.maxNewVideos).map((video) => ({
    title: video.title,
    ...(video.views !== undefined ? { views: video.views } : {}),
  }));
  const unchanged = newVideos.length === 0 && rising.length === 0 && median === undefined && emerged.length === 0 && dropped.length === 0;
  return {
    previousSavedAt: previous.savedAt,
    previousDate: previous.savedAt.slice(0, 10),
    unchanged,
    newVideos,
    newVideosMore: Math.max(0, fresh.length - newVideos.length),
    rising,
    ...(median ? { median } : {}),
    emerged,
    dropped,
  };
}

/**
 * Read the previous local snapshot, attach the diff when one exists, then save this run.
 * A missing or unreadable previous snapshot leaves the teardown unchanged.
 */
export function rememberChannelRun(teardown: ChannelTeardown, savedAt = new Date().toISOString()): ChannelTeardown {
  const current = compactSnapshot(teardown, savedAt);
  const previous = readPrevious(teardown.channel.id);
  cachePut(KIND, teardown.channel.id, JSON.stringify(current));
  if (!previous) return teardown;
  return { ...teardown, whatChanged: diffSnapshots(previous, current) };
}

function shiftWord(percent: number, lang: "en" | "vi"): string {
  if (percent > 0) return lang === "vi" ? "tăng" : "up";
  return lang === "vi" ? "giảm" : "down";
}

/** Markdown for the change section. Empty when this run has no previous snapshot. */
export function whatChangedMarkdown(change: WhatChanged | undefined): string[] {
  if (!change) return [];
  const lines = [`## What changed since ${change.previousDate}`, "", "Correlation, not cause.", ""];
  if (change.unchanged) {
    lines.push(`No changes since ${change.previousDate}.`, "");
    return lines;
  }
  if (change.newVideos.length > 0) {
    lines.push("New videos:", "");
    for (const video of change.newVideos) {
      lines.push(`- ${video.title}${video.views !== undefined ? `, ${count(video.views)} views` : ""}`);
    }
    if (change.newVideosMore > 0) lines.push(`- and ${change.newVideosMore} more`);
    lines.push("");
  }
  if (change.rising.length > 0) {
    lines.push("Largest view gains:", "");
    for (const video of change.rising) {
      const breakout = video.newBreakout ? " New breakout." : "";
      lines.push(`- ${video.title}, ${count(video.previousViews)} to ${count(video.views)} views (up ${count(video.gain)}).${breakout}`);
    }
    lines.push("");
  }
  if (change.median) {
    const word = shiftWord(change.median.percent, "en");
    lines.push(
      `Median views: ${count(change.median.previous)} to ${count(change.median.current)}, ${word} ${Math.abs(change.median.percent).toFixed(1)}%.`,
      "",
    );
  }
  if (change.emerged.length > 0) {
    lines.push("Newly listed patterns:", "");
    for (const pattern of change.emerged) lines.push(`- ${pattern}`);
    lines.push("");
  }
  if (change.dropped.length > 0) {
    lines.push("No longer listed:", "");
    for (const pattern of change.dropped) lines.push(`- ${pattern}`);
    lines.push("");
  }
  return lines;
}

function esc(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** HTML section. Empty when this run has no previous snapshot. */
export function renderWhatChangedHtml(change: WhatChanged | undefined, lang: "en" | "vi"): string {
  if (!change) return "";
  const vi = lang === "vi";
  const heading = vi ? `Thay đổi từ lần chạy ${change.previousDate}` : `What changed since ${change.previousDate}`;
  if (change.unchanged) {
    const quiet = vi ? `Không có thay đổi từ lần chạy ${change.previousDate}.` : `No changes since ${change.previousDate}.`;
    return `<details class="changed" open><summary><h2>${esc(heading)}</h2></summary><p>${esc(quiet)}</p></details>`;
  }
  const items: string[] = [];
  if (change.newVideos.length > 0) {
    items.push(`<li>${vi ? "Video mới" : "New videos"}<ul>${change.newVideos
      .map((video) => `<li>${esc(video.title)}${video.views !== undefined ? `, ${count(video.views)} ${vi ? "lượt xem" : "views"}` : ""}</li>`)
      .join("")}${change.newVideosMore > 0 ? `<li>${vi ? `và ${change.newVideosMore} video nữa` : `and ${change.newVideosMore} more`}</li>` : ""}</ul></li>`);
  }
  if (change.rising.length > 0) {
    items.push(`<li>${vi ? "Video tăng lượt xem nhiều nhất" : "Largest view gains"}<ul>${change.rising
      .map((video) => {
        const breakout = video.newBreakout ? (vi ? " Video mới nổi bật." : " New breakout.") : "";
        return `<li>${esc(video.title)}, ${count(video.previousViews)} ${vi ? "lên" : "to"} ${count(video.views)} ${vi ? "lượt xem" : "views"} (${vi ? "tăng" : "up"} ${count(video.gain)}).${breakout}</li>`;
      })
      .join("")}</ul></li>`);
  }
  if (change.median) {
    const word = shiftWord(change.median.percent, lang);
    items.push(
      `<li>${vi ? "Lượt xem đứng giữa" : "Median views"}: ${count(change.median.previous)} ${vi ? "thành" : "to"} ${count(change.median.current)}, ${word} ${Math.abs(change.median.percent).toFixed(1)}%.</li>`,
    );
  }
  if (change.emerged.length > 0) {
    items.push(`<li>${vi ? "Mẫu mới xuất hiện" : "Newly listed patterns"}<ul>${change.emerged.map((pattern) => `<li>${esc(pattern)}</li>`).join("")}</ul></li>`);
  }
  if (change.dropped.length > 0) {
    items.push(`<li>${vi ? "Mẫu không còn" : "No longer listed"}<ul>${change.dropped.map((pattern) => `<li>${esc(pattern)}</li>`).join("")}</ul></li>`);
  }
  const note = vi ? "Đây là tương quan, không phải nguyên nhân." : "Correlation, not cause.";
  return `<details class="changed" open><summary><h2>${esc(heading)}</h2></summary><p>${esc(note)}</p><ul>${items.join("")}</ul></details>`;
}
