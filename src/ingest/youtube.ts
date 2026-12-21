// Copied from unslop-channel@53cd10c (src/ingest/youtube.ts). Changes for Unbox are listed in NOTICE.
import type { ChannelSnapshot, Video } from "../types.ts";
import { CATEGORY_NAMES } from "../categories.ts";
import { enrichSample } from "./enrich.ts";
import { paced, Refused, type PageFetcher } from "./pages.ts";
import { attachThumbnailHashes, defaultImageFetcher, type ImageFetcher } from "./thumbnails.ts";
import { FEED_UNREAD, UPLOAD_HISTORY_UNREAD } from "./upload-note.ts";
import { fetchUploadsCached } from "./uploads.ts";

/**
 * Two ways to list a public channel's videos:
 *  - no key: the public Atom feed (newest ~15, with exact dates) plus the public uploads
 *    playlist page (the whole history, without dates)
 *  - YOUTUBE_API_KEY set: the official YouTube Data API v3 (whole channel)
 * Then, for the sampled videos only, the public video page is read for the exact date,
 * preview frames and the first page of comments (see enrich.ts), and every video's public
 * thumbnail is read from YouTube's image host (i.ytimg.com). Pictures are reduced to 64-bit
 * hashes in memory. Nothing is sent anywhere else. The key is read from the environment only.
 */

export type Fetcher = PageFetcher;

const CHANNEL_ID = /UC[\w-]{22}/;

export interface ChannelRef {
  id?: string;
  handle?: string;
  /** A video of the channel, when the user pasted a video link. */
  videoId?: string;
  /** A legacy /c/name or /user/name channel page. */
  pageUrl?: string;
}

/**
 * Accepts whatever a person is likely to paste: a channel ID, an @handle
 * (with or without the @), a channel URL in any of its forms, or a link to
 * one of the channel's videos.
 */
export function parseChannelRef(input: string): ChannelRef {
  const s = input.trim();
  const inPath = s.match(/\/channel\/(UC[\w-]{22})/);
  if (inPath) return { id: inPath[1] };
  if (/^UC[\w-]{22}$/.test(s)) return { id: s };
  const video = s.match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/live\/|\/embed\/)([\w-]{11})(?![\w-])/);
  if (video) return { videoId: video[1] };
  const handle = s.match(/(?:youtube\.com\/|^)@([\w.-]+)/i);
  if (handle) return { handle: handle[1] };
  const legacy = s.match(/youtube\.com\/(c|user)\/([^/?#\s]+)/i);
  if (legacy) return { pageUrl: `https://www.youtube.com/${legacy[1]!.toLowerCase()}/${legacy[2]}` };
  if (/^[\w.-]{3,30}$/.test(s)) return { handle: s };
  throw new Error(`Cannot read "${input}" as a channel. Paste a channel ID (UC...), an @handle, a channel URL or a link to one of its videos.`);
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
export function decodeXml(s: string): string {
  return s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e: string) => {
    if (e[0] === "#") return String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENTITIES[e] ?? m;
  });
}

function tag(xml: string, name: string): string | undefined {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`));
  return m ? decodeXml(m[1]!.trim()) : undefined;
}

export function parseFeed(xml: string): ChannelSnapshot {
  const head = xml.split("<entry>")[0] ?? "";
  const id = tag(head, "yt:channelId") ?? head.match(CHANNEL_ID)?.[0];
  if (!id) throw new Error("This does not look like a YouTube channel feed.");
  const channelId = id.startsWith("UC") ? id : `UC${id}`;
  const videos: Video[] = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map((m) => {
    const e = m[1]!;
    const views = e.match(/<media:statistics[^>]*views="(\d+)"/);
    // The feed links a Short as youtube.com/shorts/<id>; it gives no length.
    const short = /<link[^>]*href="https:\/\/(?:www\.)?youtube\.com\/shorts\//.test(e);
    return {
      ...(short ? { short: true } : {}),
      id: tag(e, "yt:videoId") ?? "",
      title: tag(e, "title") ?? "",
      publishedAt: tag(e, "published"),
      description: tag(e, "media:description") ?? "",
      views: views ? Number(views[1]) : undefined,
    };
  });
  return {
    channel: { id: channelId, title: tag(head, "title") ?? "YouTube channel", url: `https://www.youtube.com/channel/${channelId}` },
    source: "rss",
    videos,
  };
}

function notFound(ref: ChannelRef): string {
  if (ref.videoId) return `No YouTube video found with the ID "${ref.videoId}". Check the link, or pass the channel's @handle or channel ID (UC...).`;
  if (ref.handle) return `No YouTube channel found for @${ref.handle}. Check the spelling: handles have no spaces and often no hyphens (for example @MyChannel, not @my-channel). Open youtube.com/@${ref.handle} in a browser to confirm, or pass the channel ID (UC...) or a link to one of its videos.`;
  return `No YouTube channel found at ${ref.pageUrl}. Check the link, or pass the @handle, the channel ID (UC...) or a link to one of its videos.`;
}

function handleFromHtml(html: string): string | undefined {
  const found = html.match(/"canonicalBaseUrl":"\/@([\w.-]+)"/)
    ?? html.match(/"vanityChannelUrl":"https?:\/\/(?:www\.)?youtube\.com\/@([\w.-]+)"/i)
    ?? html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/@([\w.-]+)"/i);
  const handle = found?.[1];
  return handle && /^[\w.-]{3,30}$/.test(handle) ? handle : undefined;
}

/** A handle counts only when the nearest channel id beside it is this channel. */
function handleForChannel(html: string, channelId: string): string | undefined {
  const marks = [...html.matchAll(/"canonicalBaseUrl":"\/@([\w.-]+)"|"vanityChannelUrl":"https?:\/\/(?:www\.)?youtube\.com\/@([\w.-]+)"/gi)];
  for (const mark of marks) {
    const handle = mark[1] ?? mark[2];
    if (!handle || !/^[\w.-]{3,30}$/.test(handle) || mark.index === undefined) continue;
    const from = Math.max(0, mark.index - 400);
    const slice = html.slice(from, mark.index + mark[0].length + 400);
    const ids = [...slice.matchAll(/UC[\w-]{22}/g)];
    if (ids.length === 0) continue;
    let nearest = ids[0]!;
    let best = Math.abs((nearest.index ?? 0) + from - mark.index);
    for (const id of ids) {
      const distance = Math.abs((id.index ?? 0) + from - mark.index);
      if (distance < best) {
        nearest = id;
        best = distance;
      }
    }
    if (nearest[0] === channelId) return handle;
  }
  return undefined;
}

function handleFromCustomUrl(customUrl: string | undefined): string | undefined {
  const raw = customUrl?.trim();
  if (!raw?.startsWith("@")) return undefined;
  const handle = raw.slice(1);
  return /^[\w.-]{3,30}$/.test(handle) ? handle : undefined;
}

function withHandle(snapshot: ChannelSnapshot, handle: string | undefined): ChannelSnapshot {
  if (!handle) return snapshot;
  return { ...snapshot, channel: { ...snapshot.channel, handle, url: `https://www.youtube.com/@${handle}` } };
}

/** Without a key, find the channel ID by reading one public YouTube page (the channel page, or a video page). */
export async function resolveFromPage(ref: ChannelRef, fetcher: Fetcher): Promise<string> {
  return (await resolveChannelPage(ref, fetcher)).id;
}

async function resolveChannelPage(ref: ChannelRef, fetcher: Fetcher): Promise<{ id: string; handle?: string }> {
  const url = ref.videoId ? `https://www.youtube.com/watch?v=${ref.videoId}` : (ref.pageUrl ?? `https://www.youtube.com/@${encodeURIComponent(ref.handle!)}`);
  const res = await fetcher(url);
  if (res.status === 404) throw new Error(notFound(ref));
  if (!res.ok) throw new Error(`Looking up ${url} failed with HTTP ${res.status}.`);
  const html = await res.text();
  const owner = ref.videoId ? html.match(/"videoDetails"\s*:\s*\{([\s\S]*?)\}/)?.[1]?.match(/"channelId":"(UC[\w-]{22})"/) : undefined;
  const m = ref.videoId
    ? (owner ?? html.match(/"channelId":"(UC[\w-]{22})"/) ?? html.match(/itemprop="channelId" content="(UC[\w-]{22})"/))
    : (html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/) ?? html.match(/"(?:channelId|externalId)":"(UC[\w-]{22})"/));
  if (!m) throw new Error(`Could not find the channel ID from ${url}. Pass the channel ID (UC...) instead, or set YOUTUBE_API_KEY.`);
  // A watch page also names other channels. Keep a handle only when it sits beside this channel id.
  // A channel page may also use its own canonical @handle link.
  const handle = ref.handle ?? handleForChannel(html, m[1]!) ?? (ref.videoId ? undefined : handleFromHtml(html));
  return handle ? { id: m[1]!, handle } : { id: m[1]! };
}

/** The public feed answered with an error status. The channel itself was found. */
export class FeedUnavailable extends Error {
  readonly channelId: string;
  readonly handle: string | undefined;
  constructor(message: string, channelId: string, handle: string | undefined) {
    super(message);
    this.name = "FeedUnavailable";
    this.channelId = channelId;
    this.handle = handle;
  }
}

export async function fetchFromFeed(ref: ChannelRef, fetcher: Fetcher): Promise<ChannelSnapshot> {
  // A channel ID needs no lookup: the feed is read directly.
  const resolved = ref.id ? { id: ref.id, ...(ref.handle ? { handle: ref.handle } : {}) } : await resolveChannelPage(ref, fetcher);
  const res = await fetcher(`https://www.youtube.com/feeds/videos.xml?channel_id=${resolved.id}`);
  if (!res.ok) throw new FeedUnavailable(`Reading the public channel feed failed with HTTP ${res.status}.`, resolved.id, resolved.handle);
  return withHandle(parseFeed(await res.text()), resolved.handle);
}

function metadataField(html: string, field: "title" | "description"): string | undefined {
  const block = html.match(/"channelMetadataRenderer":\{([\s\S]*?)\}/)?.[1];
  const raw = block?.match(new RegExp(`"${field}":"((?:[^"\\\\]|\\\\.)*)"`))?.[1];
  if (raw === undefined) return undefined;
  try {
    return JSON.parse(`"${raw}"`) as string;
  } catch {
    return undefined;
  }
}

/**
 * The channel without its feed: id, title and description from the public channel page.
 * The videos come from the uploads playlist, which fetchChannel reads next.
 */
async function channelFromPage(failed: FeedUnavailable, fetcher: Fetcher): Promise<ChannelSnapshot> {
  const url = `https://www.youtube.com/channel/${failed.channelId}`;
  const res = await fetcher(url);
  if (!res.ok) throw failed;
  const html = await res.text();
  const title = metadataField(html, "title");
  const about = metadataField(html, "description");
  const snapshot: ChannelSnapshot = {
    channel: { id: failed.channelId, title: title ?? "YouTube channel", url, ...(about ? { about } : {}) },
    source: "public-pages",
    videos: [],
    notes: [FEED_UNREAD],
  };
  return withHandle(snapshot, failed.handle ?? handleForChannel(html, failed.channelId) ?? handleFromHtml(html));
}

export function parseIsoDuration(d: string): number | undefined {
  const m = d.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return undefined;
  return Number(m[1] ?? 0) * 86400 + Number(m[2] ?? 0) * 3600 + Number(m[3] ?? 0) * 60 + Number(m[4] ?? 0);
}

interface ApiList<T> {
  items?: T[];
  nextPageToken?: string;
  error?: { message?: string };
}

export async function fetchFromApi(ref: ChannelRef, key: string, maxVideos: number, fetcher: Fetcher): Promise<ChannelSnapshot> {
  const api = async <T>(path: string, params: Record<string, string>): Promise<ApiList<T>> => {
    const q = new URLSearchParams({ ...params, key });
    const res = await fetcher(`https://www.googleapis.com/youtube/v3/${path}?${q}`);
    const body = JSON.parse(await res.text()) as ApiList<T>;
    if (!res.ok) throw new Error(`YouTube Data API ${path} failed (HTTP ${res.status}): ${body.error?.message ?? "unknown error"}`);
    return body;
  };
  type Ch = { id: string; snippet: { title: string; description?: string; customUrl?: string }; contentDetails: { relatedPlaylists: { uploads: string } } };
  let lookup: Record<string, string>;
  if (ref.id) lookup = { id: ref.id };
  else if (ref.handle) lookup = { forHandle: `@${ref.handle}` };
  else if (ref.videoId) {
    const v = (await api<{ snippet: { channelId: string } }>("videos", { part: "snippet", id: ref.videoId })).items?.[0];
    if (!v) throw new Error(`Video ${ref.videoId} was not found.`);
    lookup = { id: v.snippet.channelId };
  } else lookup = { forUsername: ref.pageUrl!.split("/").pop()! };
  const ch = (await api<Ch>("channels", { part: "snippet,contentDetails", ...lookup })).items?.[0];
  if (!ch) throw new Error(notFound(ref));

  const ids: string[] = [];
  let pageToken: string | undefined;
  do {
    const page = await api<{ contentDetails: { videoId: string } }>("playlistItems", {
      part: "contentDetails",
      playlistId: ch.contentDetails.relatedPlaylists.uploads,
      maxResults: "50",
      ...(pageToken ? { pageToken } : {}),
    });
    for (const it of page.items ?? []) ids.push(it.contentDetails.videoId);
    pageToken = page.nextPageToken;
  } while (pageToken && ids.length < maxVideos);

  type V = { id: string; snippet: { title: string; description?: string; publishedAt?: string; categoryId?: string }; contentDetails?: { duration?: string }; statistics?: { viewCount?: string } };
  const videos: Video[] = [];
  const wanted = ids.slice(0, maxVideos);
  for (let i = 0; i < wanted.length; i += 50) {
    const page = await api<V>("videos", { part: "snippet,contentDetails,statistics", id: wanted.slice(i, i + 50).join(","), maxResults: "50" });
    for (const v of page.items ?? [])
      videos.push({
        id: v.id,
        title: v.snippet.title,
        description: v.snippet.description ?? "",
        ...(v.snippet.categoryId && CATEGORY_NAMES[v.snippet.categoryId] ? { category: CATEGORY_NAMES[v.snippet.categoryId] } : {}),
        publishedAt: v.snippet.publishedAt,
        durationSeconds: v.contentDetails?.duration ? parseIsoDuration(v.contentDetails.duration) : undefined,
        views: v.statistics?.viewCount ? Number(v.statistics.viewCount) : undefined,
      });
  }
  return withHandle(
    {
      channel: { id: ch.id, title: ch.snippet.title, url: `https://www.youtube.com/channel/${ch.id}`, about: ch.snippet.description ?? "" },
      source: "youtube-data-api",
      videos,
    },
    handleFromCustomUrl(ch.snippet.customUrl) ?? ref.handle,
  );
}

export interface FetchOptions {
  apiKey?: string;
  maxVideos?: number;
  fetcher?: Fetcher;
  imageFetcher?: ImageFetcher | null;
  /** Read the whole upload history from the public uploads playlist page (no-key mode). Default true. */
  history?: boolean;
  /** Read preview frames of the sampled videos. Default true. */
  frames?: boolean;
  /** Read the first page of public comments of the sampled videos. Default true. */
  comments?: boolean;
  maxSheetsPerVideo?: number;
  /** Reuse the upload history, preview frames and older videos' comments cached on this machine and keep new ones. Default true, false with a stand-in page fetcher. */
  cache?: boolean;
  recentVideos?: number;
  mostViewedVideos?: number;
  onProgress?: (message: string) => void;
  /** The run's clock, in ms. Tests set it. */
  now?: number;
  /** When this returns false, the next page is not requested. */
  isCurrent?: () => boolean;
}

/** The creator cancelled, or a newer run replaced this one. Not a YouTube refusal. */
export class RunStopped extends Error {
  constructor() {
    super("stopped");
    this.name = "RunStopped";
  }
}

/** Skip the next page once the run is no longer the one the creator wants. */
export function stopWhenStale(fetcher: Fetcher, isCurrent: (() => boolean) | undefined): Fetcher {
  if (!isCurrent) return fetcher;
  return async (url, init) => {
    if (!isCurrent()) throw new RunStopped();
    return fetcher(url, init);
  };
}

/** The feed's videos keep their exact dates; the uploads list adds the older videos and the lengths. */
export function mergeUploads(feed: ChannelSnapshot, uploads: Video[]): ChannelSnapshot {
  const listed = new Map(uploads.map((v) => [v.id, v]));
  const inFeed = new Set(feed.videos.map((v) => v.id));
  const newest = feed.videos.map((v) => ({ ...v, durationSeconds: v.durationSeconds ?? listed.get(v.id)?.durationSeconds }));
  return { ...feed, source: "public-pages", videos: [...newest, ...uploads.filter((v) => !inFeed.has(v.id))] };
}

export { UPLOAD_HISTORY_UNREAD } from "./upload-note.ts";

/** True when this snapshot fell back to the public feed because the uploads list failed. */
export function uploadHistoryWasPartial(snapshot: { notes?: readonly string[] }): boolean {
  return (snapshot.notes ?? []).some((note) => note.includes(UPLOAD_HISTORY_UNREAD));
}

/** Plain requests to public pages, spaced out, with nothing that identifies the user. */
export function defaultPages(): Fetcher {
  return paced((url, init) => fetch(url, { ...init, headers: { "user-agent": "unbox-channel", "accept-language": "en-US,en;q=0.9", ...(init?.headers ?? {}) }, signal: AbortSignal.timeout(30_000) }));
}

export async function fetchChannel(input: string, opts: FetchOptions = {}): Promise<ChannelSnapshot> {
  const ref = parseChannelRef(input);
  const standIn = opts.fetcher !== undefined;
  const fetcher: Fetcher = stopWhenStale(opts.fetcher ?? defaultPages(), opts.isCurrent);
  // With a stand-in page fetcher (tests, adapters) the extra reads are opt-in, so that an old stub is never asked for pages it does not know.
  const wants = (flag: boolean | undefined) => flag ?? !standIn;
  let snapshot: ChannelSnapshot;
  let feedFailed: FeedUnavailable | undefined;
  if (opts.apiKey) snapshot = await fetchFromApi(ref, opts.apiKey, opts.maxVideos ?? 50, fetcher);
  else {
    try {
      snapshot = await fetchFromFeed(ref, fetcher);
    } catch (err) {
      // Without the feed, the uploads playlist is the only list of videos, so it is read even when history was left unset.
      if (!(err instanceof FeedUnavailable) || opts.history === false) throw err;
      feedFailed = err;
      opts.onProgress?.("Reading the channel page");
      snapshot = await channelFromPage(err, fetcher);
    }
  }
  if (feedFailed) {
    try {
      opts.onProgress?.("Reading the upload history");
      const history = await fetchUploadsCached(fetcher, snapshot.channel.id, opts.maxVideos ?? 2000, { cache: wants(opts.cache) });
      if (history.videos.length === 0) throw feedFailed;
      const added = [history.capped, history.note].filter((line): line is string => line !== undefined);
      snapshot = { ...snapshot, videos: history.videos, ...(added.length ? { notes: [...(snapshot.notes ?? []), ...added] } : {}) };
    } catch (err) {
      // The sentence names the feed, the first thing that failed, then why the public pages did not help.
      if (err instanceof RunStopped || err === feedFailed) throw err;
      const why = err instanceof Error ? err.message.split("\n")[0] : String(err);
      throw new Error(`${feedFailed.message} ${why}`);
    }
  } else if (!opts.apiKey && wants(opts.history)) {
    try {
      opts.onProgress?.("Reading the upload history");
      const history = await fetchUploadsCached(fetcher, snapshot.channel.id, opts.maxVideos ?? 2000, { cache: wants(opts.cache) });
      snapshot = mergeUploads(snapshot, history.videos);
      const added = [history.capped, history.note].filter((line): line is string => line !== undefined);
      if (added.length) snapshot = { ...snapshot, notes: [...(snapshot.notes ?? []), ...added] };
    } catch (err) {
      if (!(err instanceof Refused)) throw err;
      snapshot = { ...snapshot, notes: [...(snapshot.notes ?? []), `${UPLOAD_HISTORY_UNREAD} (${err.message}) Only the newest videos from the public feed were checked.`] };
    }
  }
  // With a stand-in page fetcher thumbnails are only read through a stand-in image fetcher. Pass null to skip them.
  const imageFetcher = opts.imageFetcher === undefined ? (standIn ? null : defaultImageFetcher) : opts.imageFetcher;
  if (wants(opts.frames) || wants(opts.comments))
    snapshot = await enrichSample(snapshot, fetcher, imageFetcher, {
      frames: wants(opts.frames),
      comments: wants(opts.comments),
      maxSheets: opts.maxSheetsPerVideo ?? 12,
      cache: wants(opts.cache),
      ...(opts.now !== undefined ? { now: opts.now } : {}),
      recentVideos: opts.recentVideos ?? 20,
      mostViewedVideos: opts.mostViewedVideos ?? 10,
      onProgress: (done, total) => opts.onProgress?.(`Read video ${done} of ${total}`),
    });
  if (imageFetcher) opts.onProgress?.("Reading thumbnails");
  const withThumbnails = imageFetcher ? await attachThumbnailHashes(snapshot, imageFetcher, { cache: wants(opts.cache), ...(opts.now !== undefined ? { now: opts.now } : {}) }) : snapshot;
  return { ...withThumbnails, fetchedAt: new Date().toISOString() };
}
