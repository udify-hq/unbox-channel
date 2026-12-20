import { VISUAL_STYLE } from "../config.ts";
import { frameCacheGet, frameCachePut } from "./frame-cache.ts";
import { Refused, type PageFetcher } from "./pages.ts";
import { framesInSheet, measureSheet, parseStoryboardSpec, type StoryboardLevel } from "./storyboard.ts";
import type { ImageFetcher } from "./thumbnails.ts";
import { fetchWatchPage } from "./watch.ts";

/**
 * Read public storyboard preview frames for the videos a command names.
 * A level is read in full only when its frames are at most 10 seconds apart and its sheets fit under the cap of 12.
 * A wider level is not sampled. A refusal stops the walk. Nothing is retried.
 * Sheet bytes stay in the frame cache. This module returns hashes and the thumbnail measures, not the picture.
 */

const IMAGE_GAP_MS = 500;

export type VisualBlock = "no-storyboard" | "spacing" | "refused" | "bot-check" | "age-gate" | "sign-in" | "unreadable-spec" | "sheet-unread";

export interface VisualReadRequest {
  id: string;
  storyboardSpec?: string;
  playability?: string;
  playabilityReason?: string;
  /** The watch page was already read. Do not fetch it again. */
  pageRead?: boolean;
}

export interface VisualFrameRead {
  index: number;
  brightness: number;
  contrast: number;
  textShare: number;
  nearBlack: boolean;
  hues: { name: string; share: number }[];
}

export interface VisualReadResult {
  id: string;
  blocked?: VisualBlock;
  intervalSeconds?: number;
  hashes?: string[];
  indexes?: number[];
  frames?: VisualFrameRead[];
}

export interface VisualRead {
  results: VisualReadResult[];
  refused: boolean;
  message?: string;
}

/** The sharpest level whose interval is at most 10 seconds and whose sheets fit under the cap. Sampling is not a level. */
export function pickFullLevel(levels: readonly StoryboardLevel[]): StoryboardLevel | undefined {
  const fits = levels.filter((level) => level.intervalSeconds > 0 && level.intervalSeconds <= VISUAL_STYLE.maxIntervalSeconds && level.sheets > 0 && level.sheets <= VISUAL_STYLE.maxSheets);
  fits.sort((a, b) => b.width - a.width || a.intervalSeconds - b.intervalSeconds || a.index - b.index);
  return fits[0];
}

function blockFor(levels: readonly StoryboardLevel[]): "no-storyboard" | "spacing" {
  return levels.some((level) => level.intervalSeconds > 0) ? "spacing" : "no-storyboard";
}

/** Why a watch page with no storyboard spec cannot be measured. */
export function blockForMissingSpec(playability: string | undefined, reason: string | undefined): VisualBlock {
  if (playability !== "LOGIN_REQUIRED") return "no-storyboard";
  if (reason !== undefined && /not a bot/i.test(reason)) return "bot-check";
  if (reason !== undefined && /confirm your age/i.test(reason)) return "age-gate";
  return "sign-in";
}

function paceImages(images: ImageFetcher): ImageFetcher {
  let queue: Promise<unknown> = Promise.resolve();
  let last = 0;
  return (url) => {
    const run = queue.then(async () => {
      const wait = last + IMAGE_GAP_MS - Date.now();
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      last = Date.now();
      return images(url);
    });
    queue = run.then(() => undefined, () => undefined);
    return run;
  };
}

async function sheetBytes(videoId: string, level: StoryboardLevel, sheet: number, images: ImageFetcher, now: number, cache: boolean): Promise<Uint8Array | null> {
  if (cache) {
    const cached = frameCacheGet(videoId, level.index, sheet, now);
    if (cached) return cached;
  }
  const url = level.urlFor(sheet);
  if (!/^https:\/\/i\d*\.ytimg\.com\//.test(url)) return null;
  let bytes: Uint8Array | null;
  try {
    bytes = await images(url);
  } catch (error) {
    if (error instanceof Refused) throw error;
    return null;
  }
  if (bytes && cache) frameCachePut(videoId, level.index, sheet, bytes, now);
  return bytes;
}

async function readOne(video: VisualReadRequest, pages: PageFetcher | undefined, images: ImageFetcher, now: number, cache: boolean): Promise<VisualReadResult> {
  let spec = video.storyboardSpec;
  let playability = video.playability;
  let playabilityReason = video.playabilityReason;
  if (!spec && !video.pageRead && pages) {
    try {
      const watch = await fetchWatchPage(pages, video.id);
      spec = watch?.storyboardSpec;
      playability = watch?.playability;
      playabilityReason = watch?.playabilityReason;
    } catch (error) {
      if (error instanceof Refused) throw error;
      // The page was not read. There is no spec to measure, and the request is not retried.
      return { id: video.id, blocked: "no-storyboard" };
    }
  }
  if (!spec) return { id: video.id, blocked: blockForMissingSpec(playability, playabilityReason) };
  const levels = parseStoryboardSpec(spec);
  if (levels.length === 0) return { id: video.id, blocked: "unreadable-spec" };
  const level = pickFullLevel(levels);
  if (!level) return { id: video.id, blocked: blockFor(levels) };
  const hashes: string[] = [];
  const indexes: number[] = [];
  const frames: VisualFrameRead[] = [];
  const perSheet = level.cols * level.rows;
  for (let sheet = 0; sheet < level.sheets; sheet++) {
    const bytes = await sheetBytes(video.id, level, sheet, images, now, cache);
    if (!bytes) continue;
    const measured = await measureSheet(bytes, level, framesInSheet(level, sheet));
    for (let cell = 0; cell < measured.length; cell++) {
      const frame = measured[cell]!;
      const story = sheet * perSheet + cell;
      hashes.push(frame.hash);
      indexes.push(story);
      frames.push({
        index: hashes.length - 1,
        brightness: frame.brightness,
        contrast: frame.contrast,
        textShare: frame.textShare,
        nearBlack: frame.nearBlack,
        hues: frame.hues,
      });
    }
  }
  if (hashes.length === 0) return { id: video.id, blocked: "sheet-unread" };
  return { id: video.id, intervalSeconds: level.intervalSeconds, hashes, indexes, frames };
}

/** Read the named videos in order. Stops at the first refusal and does not fetch the rest. */
export async function readVisualStoryboards(input: {
  videos: readonly VisualReadRequest[];
  pages?: PageFetcher;
  images: ImageFetcher;
  now: number;
  cache?: boolean;
  onProgress?: (done: number, total: number) => void;
}): Promise<VisualRead> {
  const cache = input.cache !== false;
  const images = paceImages(input.images);
  const total = input.videos.length;
  const results: VisualReadResult[] = [];
  let refused = false;
  let message: string | undefined;
  for (let i = 0; i < input.videos.length; i++) {
    const video = input.videos[i]!;
    if (refused) {
      results.push({ id: video.id, blocked: "refused" });
      input.onProgress?.(i + 1, total);
      continue;
    }
    try {
      results.push(await readOne(video, input.pages, images, input.now, cache));
    } catch (error) {
      if (!(error instanceof Refused)) throw error;
      refused = true;
      message = error.message;
      results.push({ id: video.id, blocked: "refused" });
    }
    input.onProgress?.(i + 1, total);
  }
  return { results, refused, ...(message !== undefined ? { message } : {}) };
}
