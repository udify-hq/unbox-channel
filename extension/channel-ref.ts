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

/** The typed field, split the way the CLI already receives separate arguments. A comma is not a split. */
export function panelChannelRefs(text: string): string[] {
  return text.trim().split(/\s+/).filter((part) => part.length > 0);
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
