// Copied from unslop-channel@53cd10c (src/ingest/uploads.ts). Changes for Unbox are listed in NOTICE.
import { continuation, findAll, getPage, jsonAfter, pageConfig, Refused, tokensIn, type PageFetcher } from "./pages.ts";
import { UPLOAD_HISTORY_UNREAD } from "./upload-note.ts";
import { cacheGet, cachePut } from "./cache.ts";
import type { Video } from "../types.ts";

/**
 * A channel's whole upload history, read from its public "uploads" playlist: the list a viewer
 * sees under "Play all". It gives ids, titles, lengths and rounded view counts, newest first,
 * but no dates. Exact dates come from the feed (newest 15) and from each sampled video's page.
 */

type Obj = Record<string, unknown>;
const obj = (x: unknown): Obj => (x && typeof x === "object" ? (x as Obj) : {});
const text = (x: unknown): string | undefined => (typeof x === "string" ? x : undefined);

/** "1.4 thousand views", "190 views", "2.3M" or "No views" as a number. Rounded by YouTube, so only good for ranking. */
export function parseViewCount(label: string): number | undefined {
  const m = label.replace(/,/g, "").match(/^\s*(no|[\d.]+)\s*(thousand|million|billion|[kmb])?\b/i);
  if (!m) return undefined;
  if (m[1]!.toLowerCase() === "no") return 0;
  const unit = (m[2] ?? "").toLowerCase()[0];
  return Math.round(Number(m[1]) * (unit === "k" || unit === "t" ? 1e3 : unit === "m" ? 1e6 : unit === "b" ? 1e9 : 1));
}

/** "13:18" or "1:02:03" as seconds. */
export function parseClock(clock: string): number | undefined {
  if (!/^\d+(:\d{2}){1,2}$/.test(clock.trim())) return undefined;
  return clock.trim().split(":").reduce((s, p) => s * 60 + Number(p), 0);
}

export function parseUploads(json: unknown): Video[] {
  const out: Video[] = [];
  for (const raw of findAll(json, "lockupViewModel")) {
    const item = obj(raw);
    const id = text(item.contentId);
    const title = text(obj(obj(obj(item.metadata).lockupMetadataViewModel).title).content);
    if (!id || !/^[\w-]{11}$/.test(id) || title === undefined || (item.contentType !== undefined && item.contentType !== "LOCKUP_CONTENT_TYPE_VIDEO")) continue;
    const video: Video = { id, title };
    // The first page labels the count ("1.4 thousand views"); continuation pages give only short text ("1.4M views").
    const isViews = (l: string | undefined): l is string => l !== undefined && /\bviews?$/i.test(l);
    const viewsLabel =
      findAll(item.metadata, "accessibilityLabel").map(text).find(isViews) ??
      findAll(item.metadata, "metadataParts").flatMap((parts) => (Array.isArray(parts) ? parts : [])).map((p) => text(obj(obj(p).text).content)).find(isViews);
    const views = viewsLabel ? parseViewCount(viewsLabel) : undefined;
    if (views !== undefined) video.views = views;
    const clock = findAll(item.contentImage, "thumbnailBadgeViewModel").map((b) => text(obj(b).text)).map((t) => (t ? parseClock(t) : undefined)).find((s) => s !== undefined);
    if (clock !== undefined) video.durationSeconds = clock;
    out.push(video);
  }
  return out;
}

/** Read the uploads playlist, following "load more" until it ends or max videos are listed. */
export async function fetchUploads(fetcher: PageFetcher, channelId: string, max: number): Promise<Video[]> {
  return (await readPages(fetcher, channelId, max)).videos;
}

/** The note for an upload history cut short. It starts with the shared sentence, so the panel shows its banner. */
/** The list stopped at the video limit, not at the oldest upload. */
export function cappedNote(count: number): string {
  return `Upload history: only the newest ${count} uploads were read (the limit for one read); older uploads are left out.`;
}

export function partialNote(count: number, why: string): string {
  return `${UPLOAD_HISTORY_UNREAD} in full (${why}) Only the newest ${count} uploads were listed.`;
}

/**
 * Read pages newest first. With `known`, stop at the first page that holds a known video:
 * everything after it is already in the cache.
 */
async function readPages(fetcher: PageFetcher, channelId: string, max: number, known?: Set<string>): Promise<{ videos: Video[]; reachedEnd: boolean; hitKnown: boolean; refused?: string }> {
  const html = await getPage(fetcher, `https://www.youtube.com/playlist?list=UU${channelId.slice(2)}`);
  let data = jsonAfter(html, "var ytInitialData = ");
  const cfg = pageConfig(html);
  const seen = new Set<string>();
  const videos: Video[] = [];
  // A channel has at most a few thousand uploads; the page count is capped so a loop cannot run away.
  for (let page = 0; page < 60 && data; page++) {
    const fresh = parseUploads(data).filter((v) => !seen.has(v.id));
    for (const v of fresh) {
      seen.add(v.id);
      videos.push(v);
    }
    if (known && fresh.some((v) => known.has(v.id))) return { videos, reachedEnd: false, hitKnown: true };
    const token = tokensIn(data).pop();
    if (videos.length >= max) return { videos: videos.slice(0, max), reachedEnd: false, hitKnown: false };
    if (!token || !cfg || !fresh.length) break;
    try {
      data = await continuation(fetcher, cfg, "browse", token);
    } catch (err) {
      // A refused "load more" keeps the pages already read: their lengths still tell Shorts from long-form videos.
      if (!(err instanceof Refused)) throw err;
      return { videos: videos.slice(0, max), reachedEnd: false, hitKnown: false, refused: err.message };
    }
  }
  return { videos: videos.slice(0, max), reachedEnd: true, hitKnown: false };
}

// 2: lists kept by version 1 lack view counts after the first page (#66).
export const UPLOADS_CACHE_VERSION = 2;
const UPLOADS_CACHE_DAYS = 7;
const DAY_MS = 86_400_000;

interface CachedUploads {
  version: number;
  readAt: string;
  /** The video limit the list was read with, and whether the list ended before it. */
  max: number;
  reachedEnd: boolean;
  videos: Pick<Video, "id" | "title" | "durationSeconds" | "views">[];
}

function cachedUploads(channelId: string, max: number, now: number): CachedUploads | undefined {
  try {
    const raw = cacheGet("uploads", channelId);
    if (!raw) return undefined;
    const c = JSON.parse(raw) as CachedUploads;
    const age = now - Date.parse(c.readAt);
    if (c.version !== UPLOADS_CACHE_VERSION || !Array.isArray(c.videos) || !(age >= 0 && age < UPLOADS_CACHE_DAYS * DAY_MS)) return undefined;
    if (!c.reachedEnd && c.max !== max) return undefined;
    if (!c.videos.every((v) => v && typeof v.id === "string" && typeof v.title === "string")) return undefined;
    return c;
  } catch {
    return undefined;
  }
}

/**
 * The upload history, kept on this machine between runs (#42). The first page is always read;
 * paging stops at the first page that holds a video already kept. A kept list older than 7 days,
 * or one read with another video limit before it ended, is read again in full.
 */
export async function fetchUploadsCached(fetcher: PageFetcher, channelId: string, max: number, opts: { cache: boolean; now?: number }): Promise<{ videos: Video[]; note?: string; capped?: string }> {
  if (!opts.cache) {
    const read = await readPages(fetcher, channelId, max);
    if (read.refused) return { videos: read.videos, note: partialNote(read.videos.length, read.refused) };
    return read.reachedEnd ? { videos: read.videos } : { videos: read.videos, capped: cappedNote(read.videos.length) };
  }
  const now = opts.now ?? Date.now();
  const kept = cachedUploads(channelId, max, now);
  const read = await readPages(fetcher, channelId, max, kept ? new Set(kept.videos.map((v) => v.id)) : undefined);
  // A list cut short by a refusal is not kept, so the next run reads it again.
  if (read.refused) return { videos: read.videos, note: partialNote(read.videos.length, read.refused) };
  if (kept && read.hitKnown) {
    const ids = new Set(read.videos.map((v) => v.id));
    const keptIds = new Set(kept.videos.map((v) => v.id));
    // The whole merged list is kept, even past this run's limit, so a later run with a higher limit can use it.
    const all = [...read.videos, ...kept.videos.filter((v) => !ids.has(v.id)).map((v) => ({ ...v }))];
    const videos = all.slice(0, max);
    const fresh = read.videos.filter((v) => !keptIds.has(v.id)).length;
    cachePut("uploads", channelId, JSON.stringify({ ...kept, videos: all } satisfies CachedUploads));
    const days = Math.floor((now - Date.parse(kept.readAt)) / DAY_MS);
    const capped = !kept.reachedEnd || all.length > max ? { capped: cappedNote(videos.length) } : {};
    return { videos, ...capped, note: `Upload history: ${fresh} new video${fresh === 1 ? "" : "s"} read, the rest from this machine's cache (read ${days === 0 ? "today" : `${days} day${days === 1 ? "" : "s"} ago`}). Run with --no-cache to read it again.` };
  }
  cachePut("uploads", channelId, JSON.stringify({ version: UPLOADS_CACHE_VERSION, readAt: new Date(now).toISOString(), max, reachedEnd: read.reachedEnd, videos: read.videos } satisfies CachedUploads));
  return read.reachedEnd ? { videos: read.videos } : { videos: read.videos, capped: cappedNote(read.videos.length) };
}
