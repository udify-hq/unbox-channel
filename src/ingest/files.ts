// Copied from unslop-channel@53cd10c (src/ingest/files.ts). Changes for Unbox are listed in NOTICE.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { channelHandle } from "../channel-link.ts";
import type { ChannelSnapshot, TranscriptSegment } from "../types.ts";

/** Strip cue numbers, timestamps and tags from .srt / .vtt captions. */
export function captionsToText(raw: string): string {
  return raw
    .split(/\r?\n/)
    .filter((l) => !/^\s*\d+\s*$/.test(l) && !/-->/.test(l) && !/^(WEBVTT|NOTE|Kind:|Language:)/.test(l))
    .map((l) => l.replace(/<[^>]+>/g, "").trim())
    .filter(Boolean)
    .join(" ");
}

/** "01:02:03,500", "02:03.500" or "1:02:03.500" in seconds. */
function cueSeconds(stamp: string): number {
  const parts = stamp.replace(",", ".").split(":").map(Number);
  return Math.round(parts.reduce((total, n) => total * 60 + n, 0) * 1000) / 1000;
}

const CUE = /^\s*((?:\d+:)?\d+:\d\d[.,]\d+)\s*-->/;

/** Cues of .srt / .vtt captions, each with the second it starts at. */
export function captionsToSegments(raw: string): TranscriptSegment[] {
  const out: TranscriptSegment[] = [];
  let current: { startSeconds: number; lines: string[] } | undefined;
  const flush = () => {
    const text = current?.lines.join(" ").replace(/\s+/g, " ").trim();
    if (current && text) out.push({ startSeconds: current.startSeconds, text });
    current = undefined;
  };
  for (const line of raw.split(/\r?\n/)) {
    const cue = CUE.exec(line);
    if (cue) {
      flush();
      current = { startSeconds: cueSeconds(cue[1]!), lines: [] };
    } else if (!line.trim()) flush();
    else if (current) current.lines.push(line.replace(/<[^>]+>/g, "").trim());
  }
  flush();
  return out;
}

const isCaptionFile = (path: string) => [".srt", ".vtt"].includes(extname(path).toLowerCase());

export function readTextFile(path: string): string {
  const raw = readFileSync(path, "utf8");
  return isCaptionFile(path) ? captionsToText(raw) : raw;
}

const TEXT_EXT = new Set([".txt", ".md", ".srt", ".vtt"]);

/** Every text file in a folder, by file name without extension, with its path. */
function textFiles(dir: string): Map<string, string> {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) throw new Error(`Not a folder: ${dir}`);
  const out = new Map<string, string>();
  for (const name of readdirSync(dir).sort()) if (TEXT_EXT.has(extname(name).toLowerCase())) out.set(basename(name, extname(name)), join(dir, name));
  return out;
}

/** Map of file name (without extension) to text, for every text file in a folder. */
export function readTextDir(dir: string): Map<string, string> {
  return new Map([...textFiles(dir)].map(([id, path]) => [id, readTextFile(path)]));
}

export function loadSnapshot(path: string): ChannelSnapshot {
  let raw: string;
  try {
    raw = readFileSync(path, "utf8");
  } catch {
    throw new Error(`Could not read ${path}. Give a channel snapshot JSON file.`);
  }
  let data: Partial<ChannelSnapshot>;
  try {
    data = JSON.parse(raw) as Partial<ChannelSnapshot>;
  } catch {
    throw new Error(`${path} is not readable JSON. Give a channel snapshot JSON file.`);
  }
  if (!data.channel?.title || !Array.isArray(data.videos)) throw new Error(`${path} is not a channel snapshot: it needs "channel.title" and a "videos" array.`);
  for (const v of data.videos) if (!v.id || typeof v.title !== "string") throw new Error(`${path}: every video needs an "id" and a "title".`);
  const channel = { ...data.channel, id: data.channel.id ?? "local", title: data.channel.title };
  const handle = channelHandle(channel);
  return { channel: { ...channel, ...(handle ? { handle } : {}) }, source: data.source ?? "file", fetchedAt: data.fetchedAt, ...(Array.isArray(data.notes) ? { notes: data.notes.map(String) } : {}), videos: data.videos };
}

/**
 * Attach transcripts from a folder of files named <videoId>.txt (or .md, .srt, .vtt).
 * A user's file always wins over reading the video page. .srt and .vtt files also keep their cue start times.
 */
export function attachTranscripts(snapshot: ChannelSnapshot, dir: string): ChannelSnapshot {
  const files = textFiles(dir);
  return {
    ...snapshot,
    videos: snapshot.videos.map((v) => {
      const path = files.get(v.id);
      if (!path) return v;
      const segments = isCaptionFile(path) ? captionsToSegments(readFileSync(path, "utf8")) : [];
      return { ...v, transcript: readTextFile(path), ...(segments.length ? { transcriptSegments: segments } : {}), transcriptSource: "file" as const };
    }),
  };
}
