/**
 * The channel's profile picture for the panel's channel card. One public channel page, read once per run.
 * Only the picture address is kept. A watch link, a refused page or a page with no picture gives none,
 * and the card shows the channel name alone.
 */
import { parseChannelRef } from "../src/ingest/youtube.ts";
import type { PageFetcher } from "../src/ingest/pages.ts";

const AVATAR_HOSTS = new Set(["yt3.googleusercontent.com", "yt3.ggpht.com"]);

/** The public channel page for an @handle, a UC id, or a channel link. A video link gives none. */
export function channelPageFor(ref: string): string | undefined {
  try {
    const parsed = parseChannelRef(ref.trim());
    if (parsed.videoId) return undefined;
    if (parsed.id) return `https://www.youtube.com/channel/${parsed.id}`;
    if (parsed.handle) return `https://www.youtube.com/@${encodeURIComponent(parsed.handle)}`;
    return parsed.pageUrl;
  } catch {
    return undefined;
  }
}

/** The og:image of a channel page, at 88 px, when it is a YouTube profile picture. */
export function avatarFromHtml(html: string): string | undefined {
  const raw = /<meta property="og:image" content="([^"]+)"/.exec(html)?.[1];
  if (!raw) return undefined;
  try {
    const url = new URL(raw.replace(/&amp;/g, "&"));
    if (url.protocol !== "https:" || !AVATAR_HOSTS.has(url.hostname)) return undefined;
    url.pathname = url.pathname.replace(/=s\d+(-[^/]*)?$/, "=s88-c-k-c0x00ffffff-no-rj");
    return url.toString();
  } catch {
    return undefined;
  }
}

/** Reads one channel page for its picture. Any failure gives undefined; the run itself never waits on it. */
export async function readChannelAvatar(ref: string, fetcher: PageFetcher): Promise<string | undefined> {
  const page = channelPageFor(ref);
  if (!page) return undefined;
  try {
    const res = await fetcher(page);
    if (!res.ok) return undefined;
    return avatarFromHtml(await res.text());
  } catch {
    return undefined;
  }
}
