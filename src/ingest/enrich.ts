// Copied from unslop-channel@53cd10c (src/ingest/enrich.ts). Changes for Unbox are listed in NOTICE.
import { sampleVideos } from "../sample.ts";
import { isShortVideo } from "../shorts.ts";
import { cacheGet, cachePut } from "./cache.ts";
import type { ChannelSnapshot, Video } from "../types.ts";
import { Refused, type PageFetcher } from "./pages.ts";
import { framesInSheet, hashSheet, parseStoryboardSpec, pickLevel, sheetsToRead } from "./storyboard.ts";
import type { ImageFetcher } from "./thumbnails.ts";
import { fetchComments, fetchWatchPage, type WatchPage } from "./watch.ts";

export interface EnrichOptions {
  frames: boolean;
  comments: boolean;
  /** Storyboard sheets read per video, at most. */
  maxSheets: number;
  /** Keep frame hashes in this machine's cache and reuse them on the next run. */
  cache?: boolean;
  recentVideos: number;
  mostViewedVideos: number;
  /** Called after each video, for a progress line. */
  onProgress?: (done: number, total: number) => void;
  /** The run's clock, in ms. Tests set it. */
  now?: number;
}

/** Bump when the kept comments change shape, so that older entries are read again. */
const COMMENTS_CACHE_VERSION = 1;
const DAY_MS = 86_400_000;
/** Comments are reused only for videos older than this, and only for this long (#61). */
const COMMENTS_MIN_VIDEO_AGE_DAYS = 14;
const COMMENTS_CACHE_DAYS = 3;

interface CachedComments {
  version: number;
  readAt: string;
  comments: string[];
}

function cachedComments(id: string, publishedAt: string | undefined, now: number): string[] | undefined {
  const published = publishedAt ? Date.parse(publishedAt) : NaN;
  if (!(now - published > COMMENTS_MIN_VIDEO_AGE_DAYS * DAY_MS)) return undefined;
  try {
    const raw = cacheGet("comments", id);
    if (!raw) return undefined;
    const c = JSON.parse(raw) as CachedComments;
    const age = now - Date.parse(c.readAt);
    if (c.version !== COMMENTS_CACHE_VERSION || !(age >= 0 && age < COMMENTS_CACHE_DAYS * DAY_MS)) return undefined;
    if (!Array.isArray(c.comments) || !c.comments.every((t) => typeof t === "string")) return undefined;
    return c.comments;
  } catch {
    return undefined;
  }
}

/** Bump when the frame hashes change, so that frames cached by an older version are read again. */
const FRAME_CACHE_VERSION = 1;

interface CachedFrames {
  version: number;
  maxSheets: number;
  intervalSeconds: number;
  hashes: string[];
}

/** Frames this machine read earlier with the same hash format and the same sheet limit. A broken or older entry gives undefined. */
function cachedFrames(id: string, maxSheets: number): Video["frames"] | undefined {
  const text = cacheGet("frames", id);
  if (!text) return undefined;
  try {
    const c = JSON.parse(text) as Partial<CachedFrames>;
    if (c.version !== FRAME_CACHE_VERSION || c.maxSheets !== maxSheets || typeof c.intervalSeconds !== "number") return undefined;
    if (!Array.isArray(c.hashes) || !c.hashes.length || !c.hashes.every((h) => typeof h === "string")) return undefined;
    return { intervalSeconds: c.intervalSeconds, hashes: c.hashes };
  } catch {
    return undefined;
  }
}

interface TakenComments {
  comments?: string[];
  commentsOff?: true;
  fromCache: boolean;
}

/** The first comment page, or the cached list. Turned-off comments are read from the watch page and are not cached. */
async function takeComments(pages: PageFetcher, page: WatchPage, id: string, publishedAt: string | undefined, opts: { cache?: boolean; now: number }): Promise<TakenComments> {
  if (page.commentsOff) return { commentsOff: true, fromCache: false };
  const kept = opts.cache ? cachedComments(id, publishedAt, opts.now) : undefined;
  if (kept) return { comments: kept, fromCache: true };
  const comments = await fetchComments(pages, page);
  if (opts.cache && comments) cachePut("comments", id, JSON.stringify({ version: COMMENTS_CACHE_VERSION, readAt: new Date(opts.now).toISOString(), comments } satisfies CachedComments));
  return { ...(comments ? { comments } : {}), fromCache: false };
}

/** The frames of one video, and whether every sheet asked for was read in full (only a complete read is cached). */
async function readFrames(spec: string, images: ImageFetcher, maxSheets: number): Promise<{ frames?: Video["frames"]; complete: boolean }> {
  const level = pickLevel(parseStoryboardSpec(spec), maxSheets);
  if (!level) return { complete: false };
  const sheets = sheetsToRead(level, maxSheets);
  let complete = true;
  const parts = await Promise.all(
    sheets.map(async (n) => {
      const expected = framesInSheet(level, n);
      try {
        const bytes = await images(level.urlFor(n));
        const hashes = bytes ? await hashSheet(bytes, level, expected) : [];
        if (hashes.length !== expected) complete = false;
        return hashes;
      } catch {
        complete = false;
        return [];
      }
    }),
  );
  const hashes = parts.flat();
  return { frames: hashes.length ? { intervalSeconds: level.intervalSeconds, hashes } : undefined, complete };
}

/**
 * For the sampled videos only, read each public video page once and take from it what the
 * feed and the uploads list do not give: the exact date, the description, preview frames and
 * the first page of comments. Stops at the first refusal and says so in the snapshot notes.
 */
export async function enrichSample(snapshot: ChannelSnapshot, pages: PageFetcher, images: ImageFetcher | null, opts: EnrichOptions): Promise<ChannelSnapshot> {
  // A Short's watch page redirects to /shorts/, and the analysis is about long-form videos, so Shorts are not sampled.
  const { newest, mostViewed } = sampleVideos(snapshot.videos.filter((video) => !isShortVideo(video)), opts);
  const sample = [...newest, ...mostViewed];
  const byId = new Map(snapshot.videos.map((v) => [v.id, { ...v }]));
  const notes = [...(snapshot.notes ?? [])];
  let done = 0;
  let fromCache = 0;
  let commentsFromCache = 0;
  const now = opts.now ?? Date.now();
  for (const picked of sample) {
    const v = byId.get(picked.id)!;
    try {
      const page = await fetchWatchPage(pages, v.id);
      if (!page) {
        // An unreadable page still counts toward the progress line.
        opts.onProgress?.(++done, sample.length);
        continue;
      }
      v.publishedAt ??= page.publishedAt;
      v.description ??= page.description;
      v.durationSeconds ??= page.durationSeconds;
      v.category ??= page.category;
      // The page is read now; a listed title or view count may come from a cached upload history.
      if (page.title) v.title = page.title;
      if (page.views !== undefined) v.views = page.views;
      v.captions = !page.captionTracks.length ? "none" : page.captionTracks.every((t) => t.needsToken) ? "locked" : "open";
      if (opts.frames && images && page.storyboardSpec && !v.frames) {
        const cached = opts.cache ? cachedFrames(v.id, opts.maxSheets) : undefined;
        if (cached) {
          v.frames = cached;
          fromCache++;
        } else {
          const read = await readFrames(page.storyboardSpec, images, opts.maxSheets);
          v.frames = read.frames;
          if (opts.cache && read.complete && read.frames)
            cachePut("frames", v.id, JSON.stringify({ version: FRAME_CACHE_VERSION, maxSheets: opts.maxSheets, ...read.frames } satisfies CachedFrames));
        }
      }
      if (opts.comments && !v.comments) {
        // Turned-off comments come from the watch page, read every run, so they are never cached.
        const taken = await takeComments(pages, page, v.id, v.publishedAt, { cache: opts.cache, now });
        if (taken.commentsOff) v.commentsOff = true;
        else if (taken.comments) {
          v.comments = taken.comments;
          if (taken.fromCache) commentsFromCache++;
        }
      }
    } catch (err) {
      if (!(err instanceof Refused)) throw err;
      notes.push(`YouTube stopped answering after ${done} of ${sample.length} sampled videos (${err.message}) Nothing was retried. The checks ran on what had been read; run again later for the rest.`);
      break;
    }
    opts.onProgress?.(++done, sample.length);
  }
  if (fromCache) notes.push(`Preview frames of ${fromCache} ${fromCache === 1 ? "video" : "videos"} came from this machine's cache; run with --no-cache to read them again.`);
  if (commentsFromCache) notes.push(`Comments of ${commentsFromCache} ${commentsFromCache === 1 ? "video" : "videos"} came from this machine's cache (read within the last ${COMMENTS_CACHE_DAYS} days); run with --no-cache to read them again.`);
  return { ...snapshot, notes, videos: snapshot.videos.map((v) => byId.get(v.id)!) };
}

/**
 * The first comment page of each given video, in that order. Uses the same reader as a sampled read.
 * Does not copy the watch page's title, views or date back onto the snapshot. Stops at the first refusal.
 */
export async function readMeasuredComments(
  snapshot: ChannelSnapshot,
  pages: PageFetcher,
  videoIds: string[],
  opts: { cache?: boolean; now?: number; onProgress?: (message: string) => void } = {},
): Promise<ChannelSnapshot> {
  if (videoIds.length === 0) return snapshot;
  const byId = new Map(snapshot.videos.map((v) => [v.id, { ...v }]));
  const notes = [...(snapshot.notes ?? [])];
  const now = opts.now ?? Date.now();
  let done = 0;
  let commentsFromCache = 0;
  opts.onProgress?.(`Reading comments of ${videoIds.length} measured videos`);
  for (const id of videoIds) {
    const v = byId.get(id);
    if (!v || v.comments || v.commentsOff) {
      done += 1;
      opts.onProgress?.(`Read comments ${done} of ${videoIds.length}`);
      continue;
    }
    try {
      const page = await fetchWatchPage(pages, v.id);
      if (page) {
        const taken = await takeComments(pages, page, v.id, v.publishedAt, { cache: opts.cache, now });
        if (taken.commentsOff) v.commentsOff = true;
        else if (taken.comments) {
          v.comments = taken.comments;
          if (taken.fromCache) commentsFromCache++;
        }
      }
    } catch (err) {
      if (!(err instanceof Refused)) throw err;
      notes.push(`YouTube stopped answering after ${done} of ${videoIds.length} measured videos (${err.message}) Nothing was retried. The checks ran on what had been read; run again later for the rest.`);
      break;
    }
    done += 1;
    opts.onProgress?.(`Read comments ${done} of ${videoIds.length}`);
  }
  if (commentsFromCache) notes.push(`Comments of ${commentsFromCache} ${commentsFromCache === 1 ? "video" : "videos"} came from this machine's cache (read within the last ${COMMENTS_CACHE_DAYS} days).`);
  return { ...snapshot, notes, videos: snapshot.videos.map((v) => byId.get(v.id)!) };
}
