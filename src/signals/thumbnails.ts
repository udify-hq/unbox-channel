import { REPORT, SHORTS_MAX_SECONDS, THUMBNAILS } from "../config.ts";
import { hashDistance, isHash } from "../phash.ts";
import { median, quantile } from "../stats.ts";
import type { ChannelSnapshot, Video } from "../types.ts";
import type { Trait } from "./traits.ts";

/**
 * Thumbnail families and traits for the top-vs-rest comparison (PRD R11, R3).
 * Spec: design/specs/2026-12-07-thumbnail-patterns.md. Pure: the numbers measured per thumbnail
 * (src/signals/thumbnail-measure.ts, kept on each video) in, families and traits out. Never sees a picture.
 */

/** What an agent may say a thumbnail shows. The command line refuses a labels file with any other label. */
export const THUMBNAIL_LABELS = ["face", "product-or-object", "before-after-split", "map", "arrow-or-circle", "text-only", "other"] as const;
export type ThumbnailLabel = (typeof THUMBNAIL_LABELS)[number];
/** Agent labels by video id, read from `--thumbnail-labels <file.json>`. */
export type ThumbnailLabels = Record<string, ThumbnailLabel[]>;

export interface ThumbnailFamily {
  id: string;
  /** Video ids, in snapshot order. */
  videos: string[];
}

export interface ThumbnailPart {
  measured: boolean;
  notMeasured?: string;
  /** Long-form videos with a measured thumbnail. */
  read: number;
  /** Long-form videos looked at. */
  of: number;
  /** Families of at least THUMBNAILS.familyMinSize, largest first. */
  families: ThumbnailFamily[];
  /** Thumbnails with large text (estimated). */
  largeText: number;
  /** Whether agent labels were given. */
  labelled: boolean;
  /** Trait ids sent to the comparison. */
  traits: string[];
}

/** A measurement as written by the reader; anything else (a hand-edited snapshot file) counts as not measured. */
const valid = (t: Video["thumbnail"]): boolean =>
  !!t && isHash(t.hash) && [t.brightness, t.contrast, t.textShare, t.largestShare].every((x) => typeof x === "number" && Number.isFinite(x)) && Array.isArray(t.hues) && t.hues.every((h) => typeof h?.name === "string");

const long = (s: ChannelSnapshot) => s.videos.filter((v) => v.durationSeconds === undefined || v.durationSeconds > SHORTS_MAX_SECONDS);

/** Connected groups of "hashes at most familyMaxDistance apart" (single linkage), in snapshot order. */
function families(videos: Video[]): ThumbnailFamily[] {
  const n = videos.length;
  const parent = videos.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)));
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++)
      if (hashDistance(videos[i]!.thumbnail!.hash, videos[j]!.thumbnail!.hash) <= THUMBNAILS.familyMaxDistance) {
        const a = find(i), b = find(j);
        if (a !== b) parent[Math.max(a, b)] = Math.min(a, b);
      }
  const groups = new Map<number, string[]>();
  for (let i = 0; i < n; i++) groups.set(find(i), [...(groups.get(find(i)) ?? []), videos[i]!.id]);
  return [...groups.values()]
    .filter((g) => g.length >= THUMBNAILS.familyMinSize)
    .sort((a, b) => b.length - a.length || a[0]!.localeCompare(b[0]!))
    .map((videos, k) => ({ id: String(k + 1), videos }));
}

export interface ThumbnailResult {
  part: ThumbnailPart;
  traits: Trait[];
}

export function thumbnailPart(snapshot: ChannelSnapshot, labels?: ThumbnailLabels): ThumbnailResult {
  const all = long(snapshot).map((v) => (v.thumbnail && !valid(v.thumbnail) ? { ...v, thumbnail: undefined } : v));
  const ok = new Set(all.filter((v) => v.thumbnail).map((v) => v.id));
  const measured = all.filter((v) => ok.has(v.id));
  const base = { read: measured.length, of: all.length, families: [] as ThumbnailFamily[], largeText: 0, labelled: labels !== undefined && Object.keys(labels).length > 0, traits: [] as string[] };
  if (measured.length < THUMBNAILS.minMeasured)
    return { part: { ...base, measured: false, notMeasured: `${measured.length} thumbnails could be read, ${THUMBNAILS.minMeasured} needed` }, traits: [] };

  const fams = families(measured);
  const m = (v: Video) => (ok.has(v.id) ? v.thumbnail : undefined);
  const bright = median(measured.map((v) => v.thumbnail!.brightness))!;
  const contrastCut = quantile(measured.map((v) => v.thumbnail!.contrast), THUMBNAILS.contrastQuantile)!;
  const traits: Trait[] = [
    { id: "thumb-bright", label: "Thumbnail brighter than the channel's usual", phrase: "have a thumbnail brighter than the channel's usual", has: (v) => (m(v) ? m(v)!.brightness > bright + THUMBNAILS.brightnessMargin : undefined) },
    { id: "thumb-dark", label: "Thumbnail darker than the channel's usual", phrase: "have a thumbnail darker than the channel's usual", has: (v) => (m(v) ? m(v)!.brightness < bright - THUMBNAILS.brightnessMargin : undefined) },
    { id: "thumb-contrast", label: "Thumbnail with high contrast for this channel", phrase: "have a thumbnail with high contrast for this channel", has: (v) => (m(v) ? m(v)!.contrast > contrastCut : undefined) },
  ];
  const hueCount = new Map<string, number>();
  for (const v of measured) for (const h of v.thumbnail!.hues) hueCount.set(h.name, (hueCount.get(h.name) ?? 0) + 1);
  for (const [name] of [...hueCount].filter(([, c]) => c >= THUMBNAILS.hueMinCount).sort((a, b) => (a[0] < b[0] ? -1 : 1)))
    traits.push({ id: `thumb-hue:${name}`, label: `Thumbnail mostly ${name}`, phrase: `have a thumbnail that is mostly ${name}`, has: (v) => (m(v) ? m(v)!.hues.some((h) => h.name === name) : undefined) });
  traits.push(
    { id: "thumb-text", label: "Large text on the thumbnail (estimated)", phrase: "use large text on the thumbnail (estimated)", has: (v) => (m(v) ? m(v)!.textShare >= THUMBNAILS.textLarge : undefined) },
    { id: "thumb-big-shape", label: "One big shape on the thumbnail", phrase: "have one big shape on the thumbnail", has: (v) => (m(v) ? m(v)!.largestShare >= THUMBNAILS.bigShape : undefined) },
  );
  for (const f of fams) {
    const ids = new Set(f.videos);
    traits.push({ id: `thumb-family:${f.id}`, label: `Thumbnail in family ${f.id} (same layout by perceptual hash)`, phrase: `have a thumbnail in family ${f.id} (same layout by perceptual hash)`, has: (v) => (m(v) ? ids.has(v.id) : undefined) });
  }
  if (labels && Object.keys(labels).length) {
    const seen = new Set(Object.values(labels).flat().filter((l) => (THUMBNAIL_LABELS as readonly string[]).includes(l)));
    for (const l of THUMBNAIL_LABELS.filter((x) => seen.has(x)))
      traits.push({ id: `thumb-label:${l}`, label: `Thumbnail shows: ${l}`, phrase: `have a thumbnail that shows: ${l}`, judgment: true, has: (v) => (labels[v.id] ? labels[v.id]!.includes(l) : undefined) });
  }
  const largeText = measured.filter((v) => v.thumbnail!.textShare >= THUMBNAILS.textLarge).length;
  return { part: { ...base, measured: true, families: fams, largeText, traits: traits.map((t) => t.id) }, traits };
}

/** Markdown lines for the Thumbnails section. Evidence is titles only, never a picture. */
export function thumbnailLines(p: ThumbnailPart, titleOf: (id: string) => string): string[] {
  if (!p.measured) return [`Not measured: ${p.notMeasured}.`];
  const largest = p.families[0];
  const out = [`Thumbnails measured: ${p.read} of ${p.of}. Largest family: ${largest ? `${largest.videos.length} of ${p.read} thumbnails` : "none"}. Large text (estimated): ${p.largeText} of ${p.read}.`];
  for (const f of p.families) out.push(`- Family ${f.id} (same layout by perceptual hash): ${f.videos.length} of ${p.read}. Evidence: ${f.videos.slice(0, REPORT.maxEvidence).map(titleOf).join("; ")}${f.videos.length > REPORT.maxEvidence ? ` and ${f.videos.length - REPORT.maxEvidence} more` : ""}`);
  if (!p.labelled) out.push("", "What the thumbnails show was not labelled.");
  out.push("", `${p.traits.length} thumbnail measures were compared between top videos and the rest.`);
  return out;
}
