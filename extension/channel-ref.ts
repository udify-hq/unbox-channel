/**
 * The channel a YouTube page supplies. Search, home and Shorts do not.
 * A bare video id is not a handle: a watch link or a youtu.be link is returned whole,
 * so the CLI's parser reads it as a video.
 */
import { parseChannelRef } from "../src/ingest/youtube.ts";

const PAGE_HOSTS = new Set(["www.youtube.com", "youtu.be"]);

export function isYouTubePageUrl(url: string): boolean {
  try {
    return PAGE_HOSTS.has(new URL(url).hostname);
  } catch {
    return false;
  }
}

/** Shown when the typed field is a channel name with spaces, not a link or an @handle. */
export const PASTE_CHANNEL_HINT =
  "Paste a YouTube channel link or an @handle, for example @ChannelName or youtube.com/@ChannelName.";

/**
 * A piece the panel can treat as one channel: a UC id, an @handle, or a YouTube URL.
 * A bare word is not enough here. "Fictional" and "Harbour" would otherwise look like two handles.
 */
function isActualChannelRef(part: string): boolean {
  if (/^UC[\w-]{22}$/.test(part)) return true;
  if (/^@[\w.-]+$/.test(part)) return true;
  if (!/youtube\.com|youtu\.be/i.test(part)) return false;
  try {
    parseChannelRef(part);
    return true;
  } catch {
    return false;
  }
}

/**
 * The typed field. Two or more channel URLs, @handles or channel ids stay separate refs.
 * A display name with spaces stays one piece, so the panel does not call it a second channel.
 * A comma is not a split.
 */
export function panelChannelRefs(text: string): string[] {
  const trimmed = text.trim();
  if (trimmed === "") return [];
  const parts = trimmed.split(/\s+/).filter((part) => part.length > 0);
  if (parts.length < 2) return parts;
  if (parts.every(isActualChannelRef)) return parts;
  return [trimmed];
}

/** The panel sentence for a spaced display name. Two real refs are left for the run to refuse. */
export function panelInputError(text: string): string | undefined {
  const refs = panelChannelRefs(text);
  if (refs.length !== 1) return undefined;
  const one = refs[0]!;
  if (!/\s/.test(one)) return undefined;
  try {
    parseChannelRef(one);
    return undefined;
  } catch {
    return PASTE_CHANNEL_HINT;
  }
}

export function extractChannelRef(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (!isYouTubePageUrl(url)) return null;
    const path = parsed.pathname;
    if (path.startsWith("/shorts") || path.startsWith("/results") || path === "/" || path === "") return null;

    let candidate: string | null = null;
    if (path.startsWith("/channel/")) {
      candidate = path.substring("/channel/".length).split("/")[0] ?? null;
    } else if (path.startsWith("/@")) {
      const handle = path.substring(2).split("/")[0];
      candidate = handle ? `@${handle}` : null;
    } else if (path.startsWith("/c/")) {
      candidate = `https://www.youtube.com/c/${path.substring("/c/".length).split("/")[0] ?? ""}`;
    } else if (path.startsWith("/user/")) {
      candidate = `https://www.youtube.com/user/${path.substring("/user/".length).split("/")[0] ?? ""}`;
    } else if (path === "/watch" && parsed.searchParams.has("v")) {
      candidate = parsed.toString();
    } else if (parsed.hostname === "youtu.be" && path.length > 1) {
      candidate = parsed.toString();
    }

    if (!candidate) return null;
    try {
      parseChannelRef(candidate);
      return candidate;
    } catch {
      return null;
    }
  } catch {
    return null;
  }
}

/** The video id of a watch page or a youtu.be link on YouTube, or null. */
export function extractVideoId(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (!isYouTubePageUrl(url)) return null;
    const id = parsed.hostname === "youtu.be" ? parsed.pathname.slice(1).split("/")[0] : parsed.pathname === "/watch" ? parsed.searchParams.get("v") : null;
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}
