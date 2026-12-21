import { readFileSync } from "node:fs";
import { compareChannels, renderChannelsMarkdown } from "./channels.ts";
import { CHANNELS } from "./config.ts";
import { readMeasuredComments } from "./ingest/enrich.ts";
import { loadSnapshot } from "./ingest/files.ts";
import type { PageFetcher } from "./ingest/pages.ts";
import { defaultPages, fetchChannel, type FetchOptions } from "./ingest/youtube.ts";
import { insightCommentVideoIds } from "./signals/viewer-insights.ts";
import { THUMBNAIL_LABELS, type ThumbnailLabels } from "./signals/thumbnails.ts";
import { rememberChannelRun } from "./signals/snapshot-diff.ts";
import { renderMarkdown, teardownChannel, type ChannelTeardown } from "./teardown.ts";
import type { ChannelSnapshot } from "./types.ts";

/** One channel's teardown and the Markdown the HTML report is built from. */
export type SavedChannel = { teardown: ChannelTeardown; markdown: string };

export type ChannelRunInput = {
  files: string[];
  refs: string[];
  top: string | undefined;
  lang: string | undefined;
  thumbnailLabelsPath: string | undefined;
  /** Already-parsed labels, as the MCP tool receives them. Skips the labels file. */
  thumbnailLabelsRaw?: unknown;
  commentThemeNamesPath?: string;
  /** Already-parsed names, as the MCP tool receives them. Skips the names file. */
  commentThemeNamesRaw?: unknown;
  /** Stand-in page reader for the comment walk. A file snapshot never calls it. */
  fetcher?: PageFetcher;
  /** How a live channel is read. The extension passes its own page reader, key and progress; the CLI leaves it out. */
  read?: FetchOptions;
  /** Read the comments of each channel's measured videos for viewer insights. Default true. The extension compare turns it off: one comment read per video is slow and can trip YouTube's bot check. */
  measuredComments?: boolean;
  json: boolean;
};

export type ChannelRun = { status: 2; stderr: string } | { status: 0; stdout: string; lang: "en" | "vi"; items: SavedChannel[] };

const labelsError = (subject: string) =>
  `${subject} is not a thumbnail labels file: give {"<video id>": ["face", ...]} with labels from ${THUMBNAIL_LABELS.join(", ")}.`;

/** A labels map: video id to a list of labels from the fixed list. Returns an error message when it is not one. */
export function thumbnailLabelsOrError(raw: unknown, subject: string): ThumbnailLabels | string {
  const bad = labelsError(subject);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return bad;
  const out: ThumbnailLabels = {};
  for (const [id, labels] of Object.entries(raw)) {
    if (!Array.isArray(labels) || !labels.every((label) => (THUMBNAIL_LABELS as readonly unknown[]).includes(label))) return bad;
    out[id] = labels as ThumbnailLabels[string];
  }
  return out;
}

const namesError = (subject: string) => `${subject} is not a comment theme names file: give {"<keyword>": "<name>"}.`;

/** A names map: keyword to a name. Returns an error message when it is not one. The command does not write a name. */
export function commentThemeNamesOrError(raw: unknown, subject: string): Record<string, string> | string {
  const bad = namesError(subject);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return bad;
  const out: Record<string, string> = Object.create(null);
  for (const [keyword, name] of Object.entries(raw)) {
    if (typeof name !== "string") return bad;
    out[keyword] = name;
  }
  return out;
}

/** A labels file: video id to a list of labels from the fixed list. Returns an error message when it is not one. */
function readLabels(file: string): ThumbnailLabels | string {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return labelsError(file);
  }
  return thumbnailLabelsOrError(raw, file);
}

function readNames(file: string): Record<string, string> | string {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return namesError(file);
  }
  return commentThemeNamesOrError(raw, file);
}

/** The first channel id that appears twice, after every input has been resolved. */
function repeatedChannel(snapshots: ChannelSnapshot[]): string | undefined {
  const seen = new Set<string>();
  for (const snapshot of snapshots) {
    if (seen.has(snapshot.channel.id)) return snapshot.channel.id;
    seen.add(snapshot.channel.id);
  }
  return undefined;
}

/** The reference time for the 28-day rule: when the snapshot was read, or now for a file without one. */
function referenceNow(snapshot: ChannelSnapshot): number {
  const fetched = snapshot.fetchedAt !== undefined ? Date.parse(snapshot.fetchedAt) : Number.NaN;
  return Number.isNaN(fetched) ? Date.now() : fetched;
}

function teardownOf(snapshot: ChannelSnapshot, top: number | undefined, thumbnailLabels: ThumbnailLabels | undefined, commentThemeNames: Record<string, string> | undefined): ChannelTeardown {
  return teardownChannel(snapshot, {
    now: referenceNow(snapshot),
    ...(top !== undefined ? { top } : {}),
    ...(thumbnailLabels ? { thumbnailLabels } : {}),
    ...(commentThemeNames ? { commentThemeNames } : {}),
  });
}

/** After a live snapshot is fetched, read comments for every long-form video. A file snapshot is not passed here. */
async function withMeasuredComments(snapshots: ChannelSnapshot[], fetcher: PageFetcher | undefined, onProgress: (message: string) => void): Promise<ChannelSnapshot[]> {
  const reader = fetcher ?? defaultPages();
  const out: ChannelSnapshot[] = [];
  for (const snapshot of snapshots) {
    const now = referenceNow(snapshot);
    const ids = insightCommentVideoIds(snapshot);
    out.push(
      ids.length === 0
        ? snapshot
        : await readMeasuredComments(snapshot, reader, ids, {
            cache: true,
            now,
            onProgress,
          }),
    );
  }
  return out;
}

/**
 * The `channel` command up to its text. The caller writes the HTML report; this function does not.
 * A thrown error is a failed read (exit 1 on the CLI), not a usage error.
 */
export async function runChannelCommand(input: ChannelRunInput): Promise<ChannelRun> {
  if (input.lang !== undefined && input.lang !== "en" && input.lang !== "vi") {
    return { status: 2, stderr: `--lang must be en or vi, got "${input.lang}".\n` };
  }
  const lang = input.lang === "vi" ? "vi" : "en";
  if (input.files.length > 0 && input.refs.length > 0) {
    return { status: 2, stderr: "Give channels as arguments, or as --from files, not both.\n" };
  }
  if (input.files.length === 0 && input.refs.length === 0) {
    return { status: 2, stderr: "Give channels as arguments, or as --from files.\n" };
  }
  if (input.files.length + input.refs.length > CHANNELS.maxPerRun) {
    return { status: 2, stderr: `Up to ${CHANNELS.maxPerRun} channels per run.\n` };
  }
  let top: number | undefined;
  if (input.top !== undefined) {
    top = Number(input.top);
    if (!/^\d+$/.test(input.top) || !Number.isSafeInteger(top) || top < 1) {
      return { status: 2, stderr: `--top needs a whole number of 1 or more, got "${input.top}".\n` };
    }
  }
  let thumbnailLabels: ThumbnailLabels | undefined;
  if (input.thumbnailLabelsRaw !== undefined) {
    const parsed = thumbnailLabelsOrError(input.thumbnailLabelsRaw, "thumbnailLabels");
    if (typeof parsed === "string") return { status: 2, stderr: `${parsed}\n` };
    thumbnailLabels = parsed;
  } else if (input.thumbnailLabelsPath !== undefined) {
    const parsed = readLabels(input.thumbnailLabelsPath);
    if (typeof parsed === "string") return { status: 2, stderr: `${parsed}\n` };
    thumbnailLabels = parsed;
  }
  let commentThemeNames: Record<string, string> | undefined;
  if (input.commentThemeNamesRaw !== undefined) {
    const parsed = commentThemeNamesOrError(input.commentThemeNamesRaw, "commentThemeNames");
    if (typeof parsed === "string") return { status: 2, stderr: `${parsed}\n` };
    commentThemeNames = parsed;
  } else if (input.commentThemeNamesPath !== undefined) {
    const parsed = readNames(input.commentThemeNamesPath);
    if (typeof parsed === "string") return { status: 2, stderr: `${parsed}\n` };
    commentThemeNames = parsed;
  }
  const snapshots: ChannelSnapshot[] = [];
  for (const file of input.files) {
    try {
      snapshots.push(loadSnapshot(file));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return { status: 2, stderr: message.endsWith("\n") ? message : `${message}\n` };
    }
  }
  for (const [index, ref] of input.refs.entries()) {
    // The extension shows each channel as it starts, so a long read does not look stuck.
    if (input.read?.onProgress && input.refs.length > 1) input.read.onProgress(`Reading channel ${index + 1} of ${input.refs.length}: ${ref}`);
    snapshots.push(
      await fetchChannel(
        ref,
        input.read ?? {
          ...(process.env.YOUTUBE_API_KEY ? { apiKey: process.env.YOUTUBE_API_KEY } : {}),
          frames: false,
          comments: false,
          onProgress: (message) => process.stderr.write(`${message}\n`),
        },
      ),
    );
  }
  const duplicate = repeatedChannel(snapshots);
  if (duplicate) {
    return { status: 2, stderr: `The same channel was given more than once (${duplicate}). Give each channel once.\n` };
  }
  // The extension has no process.stderr: its progress goes to the reader's own callback.
  const progress = input.read ? (input.read.onProgress ?? (() => {})) : (message: string) => void process.stderr.write(`${message}\n`);
  const read = input.refs.length > 0 && input.measuredComments !== false ? await withMeasuredComments(snapshots, input.fetcher, progress) : snapshots;
  const teardowns = read.map((snapshot) => rememberChannelRun(teardownOf(snapshot, top, thumbnailLabels, commentThemeNames)));
  const items = teardowns.map((teardown) => ({ teardown, markdown: renderMarkdown(teardown) }));
  const first = items[0];
  if (items.length === 1 && first) {
    const stdout = input.json ? JSON.stringify(first.teardown, null, 2) + "\n" : first.markdown;
    return { status: 0, stdout, lang, items };
  }
  const side = compareChannels(teardowns);
  const stdout = input.json ? JSON.stringify(side, null, 2) + "\n" : renderChannelsMarkdown(side);
  return { status: 0, stdout, lang, items };
}
