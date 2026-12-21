import { SHORTS_MAX_SECONDS } from "./config.ts";
import type { Video } from "./types.ts";

/**
 * A Short: a known length of SHORTS_MAX_SECONDS or less, or a video the public feed links as /shorts/
 * when no length was read. A video of unknown length that the feed does not mark stays long-form.
 */
export function isShortVideo(video: Pick<Video, "durationSeconds" | "short">): boolean {
  if (typeof video.durationSeconds === "number" && Number.isFinite(video.durationSeconds)) return video.durationSeconds <= SHORTS_MAX_SECONDS;
  return video.short === true;
}
