import { BREAKDOWN, SHORTS_MAX_SECONDS } from "../config.ts";
import { parseChannelRef } from "../ingest/youtube.ts";
import type { ChannelSnapshot, Video } from "../types.ts";

/**
 * Choosing the videos for a channel breakdown (spec: design/specs/2026-12-08-channel-breakdown-selection.md).
 * Snapshot and reference time in, the two groups out. No network, no clock, no model, no cache.
 * `now` is the reference time in milliseconds. Without it, the snapshot's fetchedAt is used when that parses.
 */

export interface BreakdownVideo {
  videoId: string;
  title: string;
  views?: number;
  publishedAt?: string;
  durationSeconds?: number;
}

export type BreakdownPlace = "most-viewed" | "newest" | "added";

export interface BreakdownAppended {
  video: BreakdownVideo;
  place: BreakdownPlace;
}

export interface BreakdownSelection {
  mostViewed: BreakdownVideo[];
  newest: BreakdownVideo[];
  order: string[];
  longForm: number;
  dated: number;
  leftOut: { shorts: number; unknownLength: number };
  referenceTime?: string;
  windowNotMeasured?: string;
  windowNote?: string;
  shortfall?: string;
  /** Videos from --add and --more, after the two groups. Absent when there are none. */
  appended?: BreakdownAppended[];
}

export type BreakdownFlags = { drop?: readonly number[]; add?: readonly string[]; more?: number };

export type BreakdownAdjustment = { ok: true; selection: BreakdownSelection } | { ok: false; error: string };

const WINDOW_MS = BREAKDOWN.windowDays * BREAKDOWN.dayMs;
const VIDEO_ID = /^[\w-]{11}$/;

const exactDate = (value: string | undefined): number | undefined => {
  if (value === undefined) return undefined;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? undefined : parsed;
};

const lengthOf = (video: Video): number | undefined =>
  typeof video.durationSeconds === "number" && Number.isFinite(video.durationSeconds) ? video.durationSeconds : undefined;

const isShort = (video: Video): boolean => {
  const length = lengthOf(video);
  return length !== undefined && length <= SHORTS_MAX_SECONDS;
};

const isLong = (video: Video): boolean => {
  const length = lengthOf(video);
  return length !== undefined && length > SHORTS_MAX_SECONDS;
};

const withViews = (video: Video): video is Video & { views: number } => typeof video.views === "number" && Number.isFinite(video.views);

const byViews = (a: Video & { views: number }, b: Video & { views: number }): number => b.views - a.views || a.id.localeCompare(b.id);

const inWindow = (published: number, end: number): boolean => published >= end - WINDOW_MS && published <= end;

function referenceMs(snapshot: ChannelSnapshot, now?: number): number | undefined {
  if (now !== undefined) return Number.isFinite(now) ? now : undefined;
  if (snapshot.fetchedAt === undefined) return undefined;
  const parsed = Date.parse(snapshot.fetchedAt);
  return Number.isNaN(parsed) ? undefined : parsed;
}

function videoRow(video: Video): BreakdownVideo {
  const published = exactDate(video.publishedAt);
  const length = lengthOf(video);
  return {
    videoId: video.id,
    title: video.title,
    ...(withViews(video) ? { views: video.views } : {}),
    ...(published !== undefined && video.publishedAt !== undefined ? { publishedAt: video.publishedAt } : {}),
    ...(length !== undefined ? { durationSeconds: length } : {}),
  };
}

/** Every long-form video in the window with a numeric view count, highest views first, then video id. */
function mostViewedRanking(snapshot: ChannelSnapshot, now?: number): (Video & { views: number })[] {
  const end = referenceMs(snapshot, now);
  if (end === undefined) return [];
  const ranked: (Video & { views: number })[] = [];
  for (const video of snapshot.videos) {
    if (!isLong(video) || !withViews(video)) continue;
    const published = exactDate(video.publishedAt);
    if (published === undefined || !inWindow(published, end)) continue;
    ranked.push(video);
  }
  ranked.sort(byViews);
  return ranked;
}

/** Long-form videos in snapshot order. A missing date does not move a video. */
function newestRanking(snapshot: ChannelSnapshot): Video[] {
  return snapshot.videos.filter(isLong);
}

function counts(snapshot: ChannelSnapshot): { shorts: number; unknownLength: number; longForm: number; dated: number } {
  let shorts = 0;
  let unknownLength = 0;
  let longForm = 0;
  let dated = 0;
  for (const video of snapshot.videos) {
    if (isShort(video)) shorts += 1;
    else if (isLong(video)) {
      longForm += 1;
      if (exactDate(video.publishedAt) !== undefined) dated += 1;
    } else unknownLength += 1;
  }
  return { shorts, unknownLength, longForm, dated };
}

/** An id or a watch URL, or an English error. A handle or a channel URL is an error. */
export function resolveAdded(raw: string): { ok: true; id: string } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (VIDEO_ID.test(trimmed)) return { ok: true, id: trimmed };
  try {
    const ref = parseChannelRef(trimmed);
    if (ref.videoId !== undefined && ref.id === undefined && ref.handle === undefined && ref.pageUrl === undefined) return { ok: true, id: ref.videoId };
    return { ok: false, error: `"${raw}" is a channel, not a video. Give an 11-character video id or a watch URL.\n` };
  } catch {
    return { ok: false, error: `Cannot read "${raw}" as a video. Give an 11-character video id or a watch URL.\n` };
  }
}

/** Why this --add cannot be used, before the "already in the list" check. Undefined when the video is a long-form video on the snapshot. */
export function rejectionForAdd(snapshot: ChannelSnapshot, raw: string): string | undefined {
  const resolved = resolveAdded(raw);
  if (!resolved.ok) return resolved.error;
  const found = snapshot.videos.find((video) => video.id === resolved.id);
  if (!found) return `${resolved.id} is not on this channel's snapshot.\n`;
  if (isShort(found)) return `${resolved.id} is a Short (${SHORTS_MAX_SECONDS} seconds or less), so it was not added.\n`;
  if (!isLong(found)) return `${resolved.id} has no known length, so it was not added.\n`;
  return undefined;
}

/**
 * Undated long-form videos with a numeric view count, most viewed first.
 * Empty when the snapshot came from the YouTube Data API, when there is no reference time,
 * or when the window already holds the most-viewed count. Unknown lengths are not included.
 */
export function breakdownCandidates(snapshot: ChannelSnapshot, now?: number): string[] {
  if (snapshot.source === "youtube-data-api") return [];
  const end = referenceMs(snapshot, now);
  if (end === undefined) return [];
  const filled = snapshot.videos.filter((video) => {
    if (!isLong(video)) return false;
    const published = exactDate(video.publishedAt);
    return published !== undefined && inWindow(published, end);
  }).length;
  if (filled >= BREAKDOWN.mostViewed) return [];
  return snapshot.videos
    .filter((video): video is Video & { views: number } => isLong(video) && withViews(video) && exactDate(video.publishedAt) === undefined)
    .sort(byViews)
    .map((video) => video.id);
}

/** Copy a date, and a length that was missing, from a page onto one video. Does not overwrite an exact date or a known length. */
export function applyPageFacts(snapshot: ChannelSnapshot, id: string, facts: { publishedAt?: string; durationSeconds?: number }): ChannelSnapshot {
  let changed = false;
  const videos = snapshot.videos.map((video) => {
    if (video.id !== id) return video;
    const next: Video = { ...video };
    let wrote = false;
    if (exactDate(next.publishedAt) === undefined && facts.publishedAt !== undefined && exactDate(facts.publishedAt) !== undefined) {
      next.publishedAt = facts.publishedAt;
      wrote = true;
    }
    if (lengthOf(next) === undefined && facts.durationSeconds !== undefined && Number.isFinite(facts.durationSeconds)) {
      next.durationSeconds = facts.durationSeconds;
      wrote = true;
    }
    if (!wrote) return video;
    changed = true;
    return next;
  });
  return changed ? { ...snapshot, videos } : snapshot;
}

export function selectBreakdown(snapshot: ChannelSnapshot, now?: number): BreakdownSelection {
  const { shorts, unknownLength, longForm, dated } = counts(snapshot);
  const end = referenceMs(snapshot, now);
  let windowNotMeasured: string | undefined;
  let windowNote: string | undefined;
  let mostViewed: Video[] = [];
  if (longForm === 0) windowNotMeasured = "Not measured: no long-form videos.";
  else if (end === undefined) windowNotMeasured = "Not measured: no reference time, so the last 12 months has no end.";
  else if (dated === 0) {
    windowNotMeasured = `Not measured: 0 of ${longForm} long-form videos have an exact date, so the most viewed of the last 12 months were not selected.`;
  } else {
    mostViewed = mostViewedRanking(snapshot, now).slice(0, BREAKDOWN.mostViewed);
    if (mostViewed.length < BREAKDOWN.mostViewed) {
      windowNote = `Most viewed in the last 12 months: ${mostViewed.length}, from ${dated} long-form videos with an exact date of ${longForm}. Videos with no exact date, and videos outside the window, were not added.`;
    }
  }
  const taken = new Set(mostViewed.map((video) => video.id));
  const newest: Video[] = [];
  for (const video of newestRanking(snapshot)) {
    if (newest.length >= BREAKDOWN.newest) break;
    if (taken.has(video.id)) continue;
    newest.push(video);
  }
  const order = [...mostViewed, ...newest].map((video) => video.id);
  const shortfall = longForm < 10 ? `Fewer than 10 long-form videos: ${longForm} on the channel, ${order.length} in this list.` : undefined;
  return {
    mostViewed: mostViewed.map(videoRow),
    newest: newest.map(videoRow),
    order,
    longForm,
    dated,
    leftOut: { shorts, unknownLength },
    ...(end !== undefined ? { referenceTime: new Date(end).toISOString() } : {}),
    ...(windowNotMeasured !== undefined ? { windowNotMeasured } : {}),
    ...(windowNote !== undefined ? { windowNote } : {}),
    ...(shortfall !== undefined ? { shortfall } : {}),
  };
}

function listed(selection: BreakdownSelection, mostViewed: BreakdownVideo[], newest: BreakdownVideo[], appended: BreakdownAppended[]): BreakdownSelection {
  const order = [...mostViewed.map((row) => row.videoId), ...newest.map((row) => row.videoId), ...appended.map((item) => item.video.videoId)];
  const shortfall = selection.longForm < 10 ? `Fewer than 10 long-form videos: ${selection.longForm} on the channel, ${order.length} in this list.` : undefined;
  return {
    mostViewed,
    newest,
    order,
    longForm: selection.longForm,
    dated: selection.dated,
    leftOut: selection.leftOut,
    ...(selection.referenceTime !== undefined ? { referenceTime: selection.referenceTime } : {}),
    ...(selection.windowNotMeasured !== undefined ? { windowNotMeasured: selection.windowNotMeasured } : {}),
    ...(selection.windowNote !== undefined ? { windowNote: selection.windowNote } : {}),
    ...(shortfall !== undefined ? { shortfall } : {}),
    ...(appended.length > 0 ? { appended } : {}),
  };
}

/** Drops, then adds, then --more. A bad flag returns an English error and does not change the selection. */
export function adjustBreakdown(selection: BreakdownSelection, snapshot: ChannelSnapshot, flags: BreakdownFlags, now?: number): BreakdownAdjustment {
  if (flags.more !== undefined && (!Number.isSafeInteger(flags.more) || flags.more < 1)) {
    return { ok: false, error: "--more needs a whole number of 1 or more, for example --more 10.\n" };
  }
  const drops = flags.drop ?? [];
  const seen = new Set<number>();
  for (const position of drops) {
    if (!Number.isSafeInteger(position) || position < 1) return { ok: false, error: `--drop needs a whole number of 1 or more, got "${position}".\n` };
    if (seen.has(position)) return { ok: false, error: `Position ${position} was named more than once.\n` };
    seen.add(position);
    if (position > selection.order.length) return { ok: false, error: `No video at position ${position}. The list has ${selection.order.length}.\n` };
  }
  const dropIds = new Set(drops.map((position) => selection.order[position - 1]!));
  const current = new Set(selection.order.filter((id) => !dropIds.has(id)));
  const appended: BreakdownAppended[] = [];
  for (const raw of flags.add ?? []) {
    const rejection = rejectionForAdd(snapshot, raw);
    if (rejection !== undefined) return { ok: false, error: rejection };
    const resolved = resolveAdded(raw);
    if (!resolved.ok) return resolved;
    if (current.has(resolved.id)) return { ok: false, error: `${resolved.id} is already in the list.\n` };
    const found = snapshot.videos.find((video) => video.id === resolved.id);
    if (!found) return { ok: false, error: `${resolved.id} is not on this channel's snapshot.\n` };
    current.add(resolved.id);
    appended.push({ video: videoRow(found), place: "added" });
  }
  if (flags.more !== undefined) {
    const more = flags.more;
    const original = new Set(selection.order);
    let taken = 0;
    const consider = (ranking: readonly Video[], place: BreakdownPlace) => {
      for (const video of ranking) {
        if (taken >= more) return;
        if (original.has(video.id) || current.has(video.id)) continue;
        current.add(video.id);
        appended.push({ video: videoRow(video), place });
        taken += 1;
      }
    };
    consider(mostViewedRanking(snapshot, now), "most-viewed");
    consider(newestRanking(snapshot), "newest");
  }
  return {
    ok: true,
    selection: listed(
      selection,
      selection.mostViewed.filter((row) => !dropIds.has(row.videoId)),
      selection.newest.filter((row) => !dropIds.has(row.videoId)),
      appended,
    ),
  };
}

const SOURCES =
  "Transcripts are read in this order, and only after this list is printed: a file you provide, this machine's cache from the last 7 days, a public caption track, then the transcript panel in Chrome.";

function appendedHeading(place: BreakdownPlace): string {
  switch (place) {
    case "most-viewed":
      return "## Next most viewed in the last 12 months";
    case "newest":
      return "## Next newest";
    case "added":
      return "## Added";
    default: {
      const never: never = place;
      return never;
    }
  }
}

function placeLabel(place: BreakdownPlace): string {
  switch (place) {
    case "most-viewed":
      return "most viewed in the last 12 months";
    case "newest":
      return "newest";
    case "added":
      return "added";
    default: {
      const never: never = place;
      return never;
    }
  }
}

function viewsText(views: number | undefined): string {
  return views === undefined ? "n/a" : `${views.toLocaleString("en-US")} views`;
}

function dateText(publishedAt: string | undefined): string {
  if (publishedAt === undefined) return "n/a";
  const parsed = Date.parse(publishedAt);
  return Number.isNaN(parsed) ? "n/a" : new Date(parsed).toISOString().slice(0, 10);
}

function rowLine(position: number, video: BreakdownVideo, place: BreakdownPlace): string {
  return `${position}. ${dateText(video.publishedAt)} · ${viewsText(video.views)} · "${video.title.replace(/\s+/g, " ")}" · ${video.videoId} · ${placeLabel(place)}`;
}

function selectedIds(selection: BreakdownSelection): string[] {
  return [...selection.mostViewed, ...selection.newest, ...(selection.appended ?? []).map((item) => item.video)].map((video) => video.videoId);
}

function sameIds(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((id, index) => id === right[index]);
}

/** Markdown for the breakdown list. This function does not read. */
export function renderBreakdown(selection: BreakdownSelection, listed?: { mostViewed: readonly string[]; newest: readonly string[] }): string {
  const lines = ["Selected for a breakdown. No claim about why a video was watched.", "", "Livestreams and premieres are not told apart. A long-form one can be selected.", ""];
  if (selection.windowNotMeasured !== undefined) lines.push(selection.windowNotMeasured);
  else if (selection.mostViewed.length === 0 && selection.windowNote !== undefined) lines.push(selection.windowNote);
  else lines.push("Most viewed in the last 12 months, by public view count, then the newest.");
  lines.push("");
  if (selection.shortfall !== undefined) lines.push(selection.shortfall, "");
  if (selection.leftOut.shorts > 0) {
    const count = selection.leftOut.shorts;
    lines.push(`Left out: ${count} ${count === 1 ? "Short" : "Shorts"}.`);
  }
  if (selection.leftOut.unknownLength > 0) {
    const count = selection.leftOut.unknownLength;
    lines.push(`Left out: ${count} ${count === 1 ? "video" : "videos"} with no known length.`);
  }
  if (selection.leftOut.shorts > 0 || selection.leftOut.unknownLength > 0) lines.push("");
  const ids = selectedIds(selection);
  const alreadyListed =
    listed !== undefined &&
    (selection.appended?.length ?? 0) === 0 &&
    sameIds(
      selection.mostViewed.map((video) => video.videoId),
      listed.mostViewed,
    ) &&
    sameIds(
      selection.newest.map((video) => video.videoId),
      listed.newest,
    );
  if (alreadyListed) {
    lines.push("The breakdown reads the videos already listed above. Positions for --drop:", "");
    ids.forEach((id, index) => lines.push(`${index + 1}. ${id}`));
    lines.push("", SOURCES);
    return lines.join("\n") + "\n";
  }
  let position = 1;
  const section = (heading: string, rows: readonly BreakdownVideo[], place: BreakdownPlace) => {
    lines.push(heading, "");
    for (const row of rows) {
      lines.push(rowLine(position, row, place));
      position += 1;
    }
    if (rows.length > 0) lines.push("");
  };
  section("## Most viewed in the last 12 months", selection.mostViewed, "most-viewed");
  section("## Newest", selection.newest, "newest");
  let previous: BreakdownPlace | undefined;
  for (const item of selection.appended ?? []) {
    if (item.place !== previous) lines.push(appendedHeading(item.place), "");
    lines.push(rowLine(position, item.video, item.place));
    position += 1;
    previous = item.place;
  }
  if ((selection.appended?.length ?? 0) > 0) lines.push("");
  lines.push(SOURCES);
  return lines.join("\n") + "\n";
}
