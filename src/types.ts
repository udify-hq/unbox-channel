// Video and ChannelSnapshot copied from unslop-channel@53cd10c (src/types.ts). Unslop's report types are not copied.

/**
 * One line of a transcript and the second of the video it starts at.
 * startSeconds is null when the source gave the line but its time could not be read: not measured, never guessed.
 */
export interface TranscriptSegment {
  startSeconds: number | null;
  text: string;
}

export interface Video {
  id: string;
  title: string;
  publishedAt?: string;
  description?: string;
  durationSeconds?: number;
  /** The public feed links the video as a Short (/shorts/). Set only when no length was read. */
  short?: boolean;
  views?: number;
  /** Narration text, supplied by the channel owner or an adapter. */
  transcript?: string;
  /**
   * The transcript line by line with start times, when the source has them (captions, the transcript panel,
   * a user's .srt or .vtt file). A transcript read from YouTube is kept in this machine's cache for 7 days, never elsewhere.
   */
  transcriptSegments?: TranscriptSegment[];
  /** Where the transcript came from: the user's file, this machine's cache, a public caption track, or the video page read in a browser. */
  transcriptSource?: "file" | "cache" | "captions" | "browser";
  /** Why there is no transcript, when one was looked for. */
  transcriptStatus?: "no-captions" | "could-not-fetch";
  /** Whether YouTube lists captions for the video: none, open to a plain request, or served only to a browser. */
  captions?: "none" | "open" | "locked";
  /** 64-bit perceptual hash of the thumbnail, as 16 hex characters. Filled in when a channel is fetched. */
  thumbnailHash?: string;
  /**
   * Numbers measured from the thumbnail on this machine (src/signals/thumbnail-measure.ts). The picture itself stays
   * only in the local cache, for 7 days; no report, JSON or share card holds it.
   */
  thumbnail?: { hash: string; brightness: number; contrast: number; hues: { name: string; share: number }[]; textShare: number; largestShare: number };
  /**
   * Small preview frames of the video, in time order, each reduced to a 64-bit perceptual hash.
   * A frame that is one flat colour (a fade, a black card) is kept as "" so that the timing stays right.
   */
  frames?: { intervalSeconds: number; hashes: string[] };
  /** The YouTube category the creator picked for the video, by name, for example "Education". */
  category?: string;
  /** Text of public viewer comments, most relevant first. No author names are kept. */
  comments?: string[];
  /** The video page says comments are turned off for this video. */
  commentsOff?: boolean;
}

export interface ChannelSnapshot {
  channel: { id: string; title: string; url?: string; about?: string; handle?: string };
  /** Where the data came from: "public-pages", "rss" (feed only), "youtube-data-api", or "file". */
  source: string;
  fetchedAt?: string;
  /** What the reader could not get, in plain words. Shown under the report's limits. */
  notes?: string[];
  videos: Video[];
}
