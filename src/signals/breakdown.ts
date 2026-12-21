/**
 * Keep, change, and what not to copy for one channel.
 * Spec: design/specs/2026-12-08-breakdown-keep-change.md.
 * Snapshot, selection, and the caller's per-video input in. No network, no clock, no model, no cache.
 * A Keep line marked as the hook carries the transcript sentence that contains the hook.
 * A catchphrase line prints the 5-word match that identifies the repeated line.
 * That match is not a line to reuse, and it is not a longer transcript excerpt.
 */

import { BREAKDOWN_LINES, CHANNEL_TIER, SHORTS_MAX_SECONDS, THUMBNAILS, TITLE_FRAMES, TOP_VS_REST, VIDEO_TEARDOWN } from "../config.ts";
import { channelTier, readableFloorFor } from "./channel-tier.ts";
import { cleanTranscriptSegments, cleanTranscriptText, isUsableSegments, isUsableTranscriptText } from "../ingest/transcripts.ts";
import { clock } from "../teardown.ts";
import { sentences, STOPWORDS, words } from "../text.ts";
import type { ChannelSnapshot, TranscriptSegment } from "../types.ts";
import { selectQuotes, type SelectedQuote } from "./quotes.ts";
import type { BreakdownSelection, BreakdownVideo } from "./breakdown-selection.ts";
import type { HookComparison } from "./hook-comparison.ts";
import type { NextVideoIdeas } from "./next-video-ideas.ts";
import type { NextVideoBlueprint } from "./next-video-blueprint.ts";
import type { ChannelBlueprint } from "./channel-blueprint.ts";
import { thumbnailPart } from "./thumbnails.ts";
import { splitMainPart } from "./title-text.ts";
import { printedLine } from "../report/wording.ts";
import { titleAddressesViewer, titleForms, titleTraitLabel, titleTraits, type TitleFormsResult } from "./title-forms.ts";
import { topVsRest } from "./top-vs-rest.ts";
import { usualLevel } from "./usual-level.ts";

/** The PRD's sequence length. Not a calibrated threshold. */
const WINDOW = 5;
/** "Repeated" for a catchphrase or a signature label: more than one video. */
const MIN_REPEAT = 2;
/** How many distinct catchphrase lines What not to copy prints. Not a calibrated threshold. */
export const CATCHPHRASE_SHOWN = 8;

/** English note when more distinct repeated phrases were found than the list shows. */
export function catchphraseMoreNote(leftOut: number): string {
  return leftOut === 1 ? "and 1 more repeated phrase." : `and ${leftOut} more repeated phrases.`;
}

/** Same note in Vietnamese. The noun does not change with the count. */
export function catchphraseMoreNoteVi(leftOut: number): string {
  return `và ${leftOut} cụm lặp khác.`;
}

const BASIS = "A shared system is the part worth learning when most of the content differs, when each video has its own focus, or when there is an angle of its own. This compares a pattern with published examples.";
const TREND = "Not measured: a trend shared by many channels. This breakdown is one channel.";
const NAME_HANDLE = "Channel name and handle are not compared in this read.";
const SIGNATURE_NOTE = "Characters, mascots, art style, logo and palette were not labelled.";

const GENERIC = ["Generic or Repetitive Content"] as const;
const PREMISE_SECTIONS = ["Generic or Repetitive Content", "Unsatisfying or Off-putting Content"] as const;
const IMPERSONATION = ["Impersonation (Community Guidelines)"] as const;
const REUSED = ["Reused content"] as const;

export type BreakdownStatus = "no captions" | "could not fetch" | "unreadable" | "no narration";

export type BreakdownVideoInput =
  | { videoId: string; segments: TranscriptSegment[] }
  | { videoId: string; text: string }
  | { videoId: string; status: BreakdownStatus };

export interface BreakdownKeepFlag {
  name: string;
  text: string;
  kind: "measured" | "judgment";
  values: Readonly<Record<string, boolean>>;
  /** Caller mark. The keep count ignores it. When set, the Keep line carries the hook sentence. */
  hook?: true;
}

export interface BreakdownLabels {
  beatOrder?: Readonly<Record<string, string>>;
  premise?: Readonly<Record<string, string>>;
  readsOut?: Readonly<Record<string, boolean>>;
  signature?: Readonly<Record<string, string>>;
  layout?: Readonly<Record<string, string>>;
}

export interface BreakdownInput {
  videos: readonly BreakdownVideoInput[];
  labels?: BreakdownLabels;
  keepFlags?: readonly BreakdownKeepFlag[];
}

export type BreakdownKind = "measured" | "judgment" | "measured+judgment";
export type BreakdownOfWhat = "readable videos" | "selected videos" | "titles" | "thumbnails" | "videos";
export type BreakdownPart = "keep" | "change" | "not-to-copy";
export type RecurrenceLevel = "high" | "medium" | "low";
export type EvidenceLevel = "official example" | "creators' reports";

export interface BreakdownEvidence {
  videoId: string;
  title: string;
  startSeconds?: number;
}

export interface BreakdownPolicy {
  sections: string[];
  evidenceLevel: EvidenceLevel;
}

export interface BreakdownLine {
  id: string;
  part: BreakdownPart;
  text: string;
  seen: number;
  of: number;
  ofWhat: BreakdownOfWhat;
  kind: BreakdownKind;
  evidence: BreakdownEvidence[];
  quotes: SelectedQuote[];
  recurrence?: RecurrenceLevel;
  provisional?: true;
  policy?: BreakdownPolicy;
}

export interface BreakdownVideoResult {
  videoId: string;
  title: string;
  readable: boolean;
  status?: BreakdownStatus;
}

export interface BreakdownResult {
  channelId: string;
  /** Channel name for a later title check. The id stays the key. */
  channelTitle?: string;
  /** @handle without the leading @, when the snapshot has one. */
  channelHandle?: string;
  order: string[];
  selected: number;
  readable: number;
  transcriptsNotMeasured?: string;
  videos: BreakdownVideoResult[];
  patternsTried: number;
  patternsShown: number;
  keep: BreakdownLine[];
  change: BreakdownLine[];
  notToCopy: BreakdownLine[];
  /** Distinct catchphrases found after overlap collapse, minus the lines shown. Absent when none were left out. */
  catchphrasesLeftOut?: number;
  notMeasured: string[];
  /** Every long-form title title-forms counts, in snapshot order. */
  longFormTitles: { videoId: string; title: string }[];
  /** Reported title traits only. Present, and possibly empty, when top vs rest was measured. */
  titleTraitsMoreCommon?: { id: string; label: string; top: [number, number]; rest: [number, number]; pattern?: string }[];
  /** Set when those traits were not measured. The title check does not print this reason. */
  titleTraitsNotMeasured?: string;
  /** Filled by the breakdown command after the keep and change lines. This function leaves it unset. */
  nextVideoIdeas?: NextVideoIdeas;
  /** Top vs bottom opening hooks. Filled by the breakdown command. The rest of each transcript is not stored. */
  hookComparison?: HookComparison;
  /** Per-idea draft titles and production prompts. Filled by the breakdown command. */
  nextVideoBlueprint?: NextVideoBlueprint;
  /** Channel-wide launch plan. Filled by the breakdown command. */
  channelBlueprint?: ChannelBlueprint;
}

interface ReadRow {
  videoId: string;
  title: string;
  readable: boolean;
  status?: BreakdownStatus;
  segments?: TranscriptSegment[];
  text?: string;
}

interface TokenAt {
  token: string;
  start: number | null;
}

interface LabelGroup {
  key: string;
  display: string;
  ids: string[];
}

interface FlagGroup {
  name: string;
  text: string;
  kind: "measured" | "judgment";
  values: Map<string, boolean>;
  dropped: boolean;
  hook: boolean;
}

interface Hit {
  videoId: string;
  title: string;
  start?: number;
}

interface Phrase {
  key: string;
  hits: Hit[];
}

function stripEnds(token: string): string {
  return token.replace(/^[^\p{L}\p{N}]+/u, "").replace(/[^\p{L}\p{N}]+$/u, "");
}

/** Whitespace, lowercase, punctuation stripped from the ends. Stopwords stay. Order stays. No stemming. */
function breakdownTokens(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split(/\s+/)) {
    if (raw === "") continue;
    const token = stripEnds(raw.toLowerCase());
    if (token !== "") out.push(token);
  }
  return out;
}

/**
 * Unrounded N/M against a config cut. The percent comes from the cut, so a change in
 * `BREAKDOWN_LINES` is the comparison. The ratio itself is not rounded: 64/100 stays below 0.65
 * and 79/100 stays below 0.80.
 */
function meets(seen: number, of: number, cut: number): boolean {
  if (of <= 0 || !Number.isFinite(cut)) return false;
  const points = Math.round(cut * 100);
  return seen * 100 >= of * points;
}

function levelOf(seen: number, of: number): RecurrenceLevel | undefined {
  if (meets(seen, of, BREAKDOWN_LINES.recurrenceHigh)) return "high";
  if (meets(seen, of, BREAKDOWN_LINES.recurrenceMedium)) return "medium";
  if (meets(seen, of, BREAKDOWN_LINES.recurrenceLow)) return "low";
  return undefined;
}

function recurrenceMark(_level: RecurrenceLevel): string {
  return "";
}

function policy(sections: readonly string[], evidenceLevel: EvidenceLevel): BreakdownPolicy {
  return { sections: [...sections], evidenceLevel };
}

function asLine(fields: Omit<BreakdownLine, "quotes">, quotes: SelectedQuote[] = []): BreakdownLine {
  return { ...fields, quotes };
}

function titleMap(snapshot: ChannelSnapshot, selection: BreakdownSelection): Map<string, string> {
  const titles = new Map<string, string>();
  for (const video of snapshot.videos) titles.set(video.id, video.title);
  const rows = [...selection.mostViewed, ...selection.newest, ...(selection.appended ?? []).map((item) => item.video)];
  for (const row of rows) if (!titles.has(row.videoId)) titles.set(row.videoId, row.title);
  return titles;
}

function readRow(id: string, title: string, entry: BreakdownVideoInput | undefined): ReadRow {
  if (!entry) return { videoId: id, title, readable: false, status: "could not fetch" };
  if ("status" in entry) return { videoId: id, title, readable: false, status: entry.status };
  if ("segments" in entry) {
    const segments = cleanTranscriptSegments(entry.segments);
    if (isUsableSegments(segments)) return { videoId: id, title, readable: true, segments };
    return { videoId: id, title, readable: false, status: "no narration" };
  }
  const text = cleanTranscriptText(entry.text);
  if (isUsableTranscriptText(text)) return { videoId: id, title, readable: true, text };
  return { videoId: id, title, readable: false, status: "no narration" };
}

function tokenStream(row: ReadRow): TokenAt[] {
  if (row.segments) {
    const out: TokenAt[] = [];
    for (const segment of row.segments) {
      for (const token of breakdownTokens(segment.text)) out.push({ token, start: segment.startSeconds });
    }
    return out;
  }
  return breakdownTokens(row.text ?? "").map((token) => ({ token, start: null }));
}

function windowsOf(row: ReadRow): Set<string> {
  const windows = new Set<string>();
  const stream = tokenStream(row);
  for (let index = 0; index + WINDOW <= stream.length; index++) windows.add(stream.slice(index, index + WINDOW).map((item) => item.token).join(" "));
  return windows;
}

function containsWindow(value: string, windows: ReadonlySet<string>): boolean {
  if (windows.size === 0) return false;
  const tokens = breakdownTokens(value);
  for (let index = 0; index + WINDOW <= tokens.length; index++) {
    if (windows.has(tokens.slice(index, index + WINDOW).join(" "))) return true;
  }
  return false;
}

function evidenceOf(ids: readonly string[], titles: ReadonlyMap<string, string>, starts?: ReadonlyMap<string, number>): BreakdownEvidence[] {
  return ids.map((videoId) => {
    const item: BreakdownEvidence = { videoId, title: titles.get(videoId) ?? "" };
    const startSeconds = starts?.get(videoId);
    if (startSeconds !== undefined) item.startSeconds = startSeconds;
    return item;
  });
}

function keepLine(id: string, text: string, seen: number, of: number, ofWhat: BreakdownOfWhat, kind: BreakdownKind, evidence: BreakdownEvidence[], level: RecurrenceLevel, quotes: SelectedQuote[] = []): BreakdownLine {
  return asLine({
    id,
    part: "keep",
    text,
    seen,
    of,
    ofWhat,
    kind,
    evidence,
    recurrence: level,
    ...(BREAKDOWN_LINES.provisional ? { provisional: true as const } : {}),
  }, quotes);
}

function rowTranscript(row: ReadRow): string {
  if (row.segments) return row.segments.map((segment) => segment.text).join(" ");
  return row.text ?? "";
}

/** The hook is the text of segments that start inside the first 30 seconds, the same window the video teardown uses. */
function hookQuotes(row: ReadRow): SelectedQuote[] {
  if (!row.readable || !row.segments) return [];
  const inHook = row.segments.filter((segment) => typeof segment.startSeconds === "number" && Number.isFinite(segment.startSeconds) && segment.startSeconds < VIDEO_TEARDOWN.hookSeconds);
  if (inHook.length === 0) return [];
  const text = inHook.map((segment) => segment.text).join(" ");
  const start = inHook[0]?.startSeconds;
  if (typeof start !== "number" || words(text).length < 1) return [];
  return selectQuotes({
    videoId: row.videoId,
    transcript: rowTranscript(row),
    sections: [],
    candidates: [{ role: "hook", text, startSeconds: start }],
  });
}

function reportedLine(id: string, part: "change" | "not-to-copy", text: string, seen: number, of: number, ofWhat: BreakdownOfWhat, kind: BreakdownKind, evidence: BreakdownEvidence[], linePolicy: BreakdownPolicy): BreakdownLine {
  return asLine({ id, part, text, seen, of, ofWhat, kind, evidence, policy: linePolicy });
}

function groupFlags(flags: readonly BreakdownKeepFlag[], windows: ReadonlySet<string>): FlagGroup[] {
  const byName = new Map<string, FlagGroup>();
  for (const flag of flags) {
    let group = byName.get(flag.name);
    if (!group) {
      group = { name: flag.name, text: flag.text, kind: flag.kind, values: new Map(), dropped: false, hook: false };
      byName.set(flag.name, group);
    }
    if (flag.hook === true) group.hook = true;
    if (containsWindow(flag.text, windows) || containsWindow(flag.name, windows)) group.dropped = true;
    for (const [id, value] of Object.entries(flag.values)) group.values.set(id, value);
  }
  return [...byName.values()];
}

function groupLabels(order: readonly string[], eligible: ReadonlySet<string> | undefined, values: Readonly<Record<string, string>> | undefined, windows: ReadonlySet<string>): LabelGroup[] {
  const groups = new Map<string, LabelGroup>();
  for (const id of order) {
    if (eligible && !eligible.has(id)) continue;
    const raw = values?.[id];
    if (typeof raw !== "string") continue;
    const display = raw.trim();
    if (display === "" || containsWindow(display, windows)) continue;
    const key = display.toLowerCase();
    const existing = groups.get(key);
    if (existing) existing.ids.push(id);
    else groups.set(key, { key, display, ids: [id] });
  }
  return [...groups.values()].sort((a, b) => b.ids.length - a.ids.length || a.display.localeCompare(b.display));
}

function half(seen: number, of: number): boolean {
  return meets(seen, of, BREAKDOWN_LINES.recurrenceLow);
}

function catchphrases(rows: readonly ReadRow[]): Phrase[] {
  const byKey = new Map<string, Phrase>();
  for (const row of rows) {
    if (!row.readable) continue;
    const stream = tokenStream(row);
    const seen = new Set<string>();
    for (let index = 0; index + WINDOW <= stream.length; index++) {
      const slice = stream.slice(index, index + WINDOW);
      const key = slice.map((item) => item.token).join(" ");
      if (seen.has(key)) continue;
      seen.add(key);
      let phrase = byKey.get(key);
      if (!phrase) {
        phrase = { key, hits: [] };
        byKey.set(key, phrase);
      }
      const start = slice[0]?.start;
      const hit: Hit = { videoId: row.videoId, title: row.title };
      if (typeof start === "number") hit.start = start;
      phrase.hits.push(hit);
    }
  }
  const repeated = [...byKey.values()].filter((phrase) => phrase.hits.length >= MIN_REPEAT && !fillerWindow(phrase.key));
  const earliest = (phrase: Phrase) => phrase.hits.reduce((best, hit) => (typeof hit.start === "number" && hit.start < best ? hit.start : best), Number.POSITIVE_INFINITY);
  const firstId = (phrase: Phrase) => phrase.hits.reduce((best, hit) => (hit.videoId < best ? hit.videoId : best), phrase.hits[0]?.videoId ?? "");
  const openingFirst = (phrase: Phrase) => (phrase.hits.some((hit) => typeof hit.start === "number" && hit.start < VIDEO_TEARDOWN.hookSeconds) ? 0 : 1);
  repeated.sort((a, b) => openingFirst(a) - openingFirst(b) || b.hits.length - a.hits.length || earliest(a) - earliest(b) || firstId(a).localeCompare(firstId(b)) || a.key.localeCompare(b.key));
  return collapseCatchphrases(repeated);
}

const FILLER_KEYS = new Set(["and if you want to", "all the way to the", "at the edge of the", "và nếu bạn muốn", "cho đến khi nào"]);
const DANGLING_START = new Set(["and", "or", "but", "if", "so", "và", "nếu"]);
const DANGLING_END = new Set(["the", "a", "an", "to", "of", "and", "or", "if", "của", "và", "một"]);

/**
 * Channel talk that almost every channel says at the start or end of a video: a greeting, a thank-you,
 * a call to comment, subscribe or watch another video. A window that contains one of these is not this channel's catchphrase.
 */
const CHANNEL_TALK = [
  "for watching", "the comments", "in the comments", "subscribe", "subscribed", "the description", "the bell", "next video", "video like this",
  "videos like this", "welcome back", "hey guys", "hi guys", "hey everyone", "hello everyone", "see you next", "see you in", "cảm ơn các bạn",
  "đã xem", "đăng ký", "hẹn gặp lại", "bình luận bên dưới", "xin chào các bạn", "video tiếp theo",
  // An outro read the same way in every video, cut into windows: "if you enjoyed watching this one", "if there's another
  // animal you'd like us to cover let us know in the comments", "to see another video like this one check it out".
  "comments", "you enjoyed", "enjoyed watching", "watching this", "another video", "check it", "let us know", "let me know",
  "like us to", "you'd like us", "you want us", "thanks for", "thank you for",
] as const;

/** A window that is a greeting, a sign-off or a call to comment or subscribe. */
export function channelTalkWindow(key: string): boolean {
  const padded = ` ${key} `;
  return CHANNEL_TALK.some((phrase) => padded.includes(` ${phrase} `));
}

/** A filler window, a truncated clause, or generic channel talk is not a catchphrase. */
function fillerWindow(key: string): boolean {
  if (FILLER_KEYS.has(key)) return true;
  if (channelTalkWindow(key)) return true;
  const tokens = key.split(" ");
  if (tokens.length !== WINDOW) return false;
  if (DANGLING_START.has(tokens[0]!)) return true;
  if (DANGLING_END.has(tokens[tokens.length - 1]!)) return true;
  return tokens.filter((token) => !STOPWORDS.has(token)).length < 2;
}

function sharedVideoCount(a: Phrase, b: Phrase): number {
  const ids = new Set(a.hits.map((hit) => hit.videoId));
  let shared = 0;
  for (const hit of b.hits) if (ids.has(hit.videoId)) shared += 1;
  return shared;
}

function indexBy(keys: readonly string[]): Map<string, number[]> {
  const index = new Map<string, number[]>();
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i]!;
    const list = index.get(key);
    if (list) list.push(i);
    else index.set(key, [i]);
  }
  return index;
}

/**
 * Keep one representative per overlapping chain: the phrase already first in the
 * catchphrase order (count, earliest time, video id, then the window key).
 * Windows that shift by one token share a 4-token prefix or suffix, so each
 * window only meets those neighbours.
 */
function collapseCatchphrases(repeated: Phrase[]): Phrase[] {
  const parent = repeated.map((_, index) => index);
  const find = (index: number): number => {
    let current = index;
    while (parent[current] !== current) current = parent[current]!;
    return current;
  };
  const prefixes = repeated.map((phrase) => phrase.key.split(" ").slice(0, WINDOW - 1).join(" "));
  const suffixes = repeated.map((phrase) => phrase.key.split(" ").slice(1).join(" "));
  const byPrefix = indexBy(prefixes);
  const bySuffix = indexBy(suffixes);
  const link = (left: number, right: number) => {
    if (left === right) return;
    if (sharedVideoCount(repeated[left]!, repeated[right]!) < MIN_REPEAT) return;
    const a = find(left);
    const b = find(right);
    if (a !== b) parent[b] = a;
  };
  for (let i = 0; i < repeated.length; i++) {
    for (const j of byPrefix.get(suffixes[i]!) ?? []) link(i, j);
    for (const j of bySuffix.get(prefixes[i]!) ?? []) link(i, j);
  }
  const kept = new Map<number, Phrase>();
  for (let i = 0; i < repeated.length; i++) {
    const root = find(i);
    if (!kept.has(root)) kept.set(root, repeated[i]!);
  }
  return [...kept.values()];
}

function supplied(order: readonly string[], values: Readonly<Record<string, string>> | undefined): boolean {
  if (!values) return false;
  return order.some((id) => {
    const raw = values[id];
    return typeof raw === "string" && raw.trim() !== "";
  });
}

function collapse(text: string): string {
  return text.trim().replace(/\s+/g, " ");
}

function phraseKey(text: string): string {
  return collapse(text).toLowerCase();
}

function digitTokens(tokens: readonly string[]): boolean {
  return tokens.length > 0 && tokens.every((token) => /^\p{N}+$/u.test(token));
}

function bracketInsides(text: string): string[] {
  const out: string[] = [];
  for (const match of text.matchAll(/\[([^\[\]]*)]/g)) {
    const inside = collapse(match[1] ?? "");
    const tokens = words(inside);
    if (tokens.length < 1 || tokens.length > 10) continue;
    if (!/\p{L}/u.test(inside) || digitTokens(tokens)) continue;
    out.push(inside);
  }
  return out;
}

function numberedStem(text: string, mainPart: boolean): string | undefined {
  const source = (mainPart ? splitMainPart(text) : text).replace(/[.?!…]+$/u, "").trim();
  const match = /^(.*\S)\s+#\s*\d+\s*$/u.exec(source);
  if (!match) return undefined;
  const stem = collapse(match[1] ?? "");
  const tokens = words(stem);
  if (tokens.length < 2 || tokens.length > 10 || digitTokens(tokens)) return undefined;
  if (!tokens.some((token) => !STOPWORDS.has(token.toLowerCase()))) return undefined;
  return stem;
}

interface SeriesHit {
  videoId: string;
  title: string;
  fromTitle: boolean;
  startSeconds?: number;
}

interface SeriesGroup {
  key: string;
  display: string;
  displayId: string;
  printed: string;
  hits: Map<string, SeriesHit>;
}

function addSeriesHit(groups: Map<string, SeriesGroup>, key: string, printed: string, display: string, hit: SeriesHit): void {
  let group = groups.get(key);
  if (!group) {
    group = { key, display, displayId: hit.videoId, printed, hits: new Map() };
    groups.set(key, group);
  } else if (hit.videoId.localeCompare(group.displayId) < 0) {
    group.display = display;
    group.displayId = hit.videoId;
    group.printed = printed;
  }
  const existing = group.hits.get(hit.videoId);
  if (!existing) {
    group.hits.set(hit.videoId, hit);
    return;
  }
  if (hit.fromTitle) existing.fromTitle = true;
  if (existing.startSeconds === undefined && hit.startSeconds !== undefined) existing.startSeconds = hit.startSeconds;
}

function seriesLines(snapshot: ChannelSnapshot, rows: readonly ReadRow[], titles: ReadonlyMap<string, string>, readable: number): BreakdownLine[] {
  const longForm = snapshot.videos.filter((video) => video.durationSeconds === undefined || video.durationSeconds > SHORTS_MAX_SECONDS);
  const groups = new Map<string, SeriesGroup>();
  for (const video of longForm) {
    for (const inside of bracketInsides(video.title)) {
      addSeriesHit(groups, `bracket:${phraseKey(inside)}`, `[${inside}]`, inside, { videoId: video.id, title: video.title, fromTitle: true });
    }
    const stem = numberedStem(video.title, true);
    if (stem) addSeriesHit(groups, `stem:${phraseKey(stem)}`, stem, stem, { videoId: video.id, title: video.title, fromTitle: true });
  }
  for (const row of rows) {
    if (!row.readable) continue;
    const sentence = sentences(rowTranscript(row))[0];
    if (!sentence) continue;
    const first = row.segments?.[0];
    const start = first?.startSeconds;
    const startSeconds = typeof start === "number" && Number.isFinite(start) && sentence.includes(first?.text ?? "") ? start : undefined;
    const title = titles.get(row.videoId) ?? row.title;
    for (const inside of bracketInsides(sentence)) {
      addSeriesHit(groups, `bracket:${phraseKey(inside)}`, `[${inside}]`, inside, { videoId: row.videoId, title, fromTitle: false, ...(startSeconds !== undefined ? { startSeconds } : {}) });
    }
    const stem = numberedStem(sentence, false);
    if (stem) addSeriesHit(groups, `stem:${phraseKey(stem)}`, stem, stem, { videoId: row.videoId, title, fromTitle: false, ...(startSeconds !== undefined ? { startSeconds } : {}) });
  }
  const ready = [...groups.values()].filter((group) => group.hits.size >= BREAKDOWN_LINES.minSeriesVideos);
  ready.sort((a, b) => b.hits.size - a.hits.size || a.printed.localeCompare(b.printed));
  return ready.map((group, index) => {
    const hits = [...group.hits.values()];
    const fromTitle = hits.some((hit) => hit.fromTitle);
    const evidence = hits
      .sort((a, b) => a.videoId.localeCompare(b.videoId))
      .map((hit) => {
        const item: BreakdownEvidence = { videoId: hit.videoId, title: hit.title };
        if (!hit.fromTitle && hit.startSeconds !== undefined) item.startSeconds = hit.startSeconds;
        return item;
      });
    const of = fromTitle ? longForm.length : readable;
    const ofWhat: BreakdownOfWhat = fromTitle ? "titles" : "readable videos";
    const name = group.printed;
    return reportedLine(
      `series-${index + 1}`,
      "not-to-copy",
      `Series name "${name}", seen in ${hits.length} of ${of} ${ofWhat}.`,
      hits.length,
      of,
      ofWhat,
      "measured",
      evidence,
      policy(GENERIC, "creators' reports"),
    );
  });
}

/** Counts the breakdown. The same snapshot, selection, and input produce the same JSON. */
export function buildBreakdown(snapshot: ChannelSnapshot, selection: BreakdownSelection, input: BreakdownInput): BreakdownResult {
  const order = [...selection.order];
  const titles = titleMap(snapshot, selection);
  const byInput = new Map(input.videos.map((entry) => [entry.videoId, entry]));
  const rows = order.map((id) => readRow(id, titles.get(id) ?? "", byInput.get(id)));
  const readableRows = rows.filter((row) => row.readable);
  const readableIds = new Set(readableRows.map((row) => row.videoId));
  const readable = readableRows.length;
  const floor = readableFloorFor(snapshot);
  const belowFloor = readable < floor;
  const transcriptsNotMeasured = belowFloor ? `Not measured: transcripts for ${readable} of ${order.length} selected videos. ${floor} needed.` : undefined;
  const windows = new Set<string>();
  for (const row of readableRows) for (const key of windowsOf(row)) windows.add(key);

  const keep: BreakdownLine[] = [];
  const youIds = order.filter((id) => titleAddressesViewer(titles.get(id) ?? ""));
  const youLevel = levelOf(youIds.length, order.length);
  if (youLevel) {
    const text = `Titles talk to the viewer as "you" (${youIds.length} of ${order.length})`;
    keep.push(keepLine("title-you", text, youIds.length, order.length, "selected videos", "measured", evidenceOf(youIds, titles), youLevel));
  }

  const flags = groupFlags(input.keepFlags ?? [], windows);
  if (!belowFloor) {
    for (const flag of flags) {
      if (flag.dropped) continue;
      const trueIds = order.filter((id) => readableIds.has(id) && flag.values.get(id) === true);
      const level = levelOf(trueIds.length, readable);
      if (!level) continue;
      const text = `${flag.text}, in ${trueIds.length} of the ${readable} videos we read${recurrenceMark(level)}`;
      const quotes = flag.hook
        ? trueIds.flatMap((id) => {
            const row = readableRows.find((item) => item.videoId === id);
            return row ? hookQuotes(row) : [];
          })
        : [];
      keep.push(keepLine(`keep:${flag.name}`, text, trueIds.length, readable, "readable videos", flag.kind, evidenceOf(trueIds, titles), level, quotes));
    }
  }

  let patternsTried = order.length > 0 ? 1 : 0;
  if (!belowFloor) {
    for (const flag of flags) {
      if (flag.dropped) continue;
      if (order.some((id) => flag.values.has(id))) patternsTried += 1;
    }
  }

  const change: BreakdownLine[] = [];
  const forms = titleForms(snapshot);
  const savedTitles = savedTitleFields(snapshot, forms);
  const top = forms.frames[0];
  if (forms.measured && top && top.titles.length >= TITLE_FRAMES.changeLineMinShare * forms.titles) {
    change.push(reportedLine(
      "title-frame",
      "change",
      `Title frame "${top.pattern}", seen in ${top.titles.length} of ${forms.titles} titles.`,
      top.titles.length,
      forms.titles,
      "titles",
      "measured",
      evidenceOf(top.titles, titles),
      policy(GENERIC, "creators' reports"),
    ));
  }

  const thumbs = thumbnailPart(snapshot).part;
  const family = thumbs.families[0];
  if (thumbs.measured && family && family.videos.length >= THUMBNAILS.familyChangeShare * thumbs.read) {
    change.push(reportedLine(
      "thumbnail-family",
      "change",
      `Thumbnail family, seen in ${family.videos.length} of ${thumbs.read} thumbnails.`,
      family.videos.length,
      thumbs.read,
      "thumbnails",
      "measured",
      evidenceOf(family.videos, titles),
      policy(GENERIC, "creators' reports"),
    ));
  }

  const labels = input.labels;
  if (!belowFloor) {
    const skeletons = groupLabels(order, readableIds, labels?.beatOrder, windows).filter((group) => half(group.ids.length, readable));
    skeletons.forEach((group, index) => {
      change.push(reportedLine(
        `script-skeleton-${index + 1}`,
        "change",
        `Script skeleton "${group.display}", seen in ${group.ids.length} of ${readable} videos.`,
        group.ids.length,
        readable,
        "readable videos",
        "measured+judgment",
        evidenceOf(group.ids, titles),
        policy(GENERIC, "official example"),
      ));
    });
    const premises = groupLabels(order, readableIds, labels?.premise, windows).filter((group) => half(group.ids.length, readable));
    premises.forEach((group, index) => {
      change.push(reportedLine(
        `premise-${index + 1}`,
        "change",
        `Emotional premise "${group.display}", seen in ${group.ids.length} of ${readable} videos.`,
        group.ids.length,
        readable,
        "readable videos",
        "judgment",
        evidenceOf(group.ids, titles),
        policy(PREMISE_SECTIONS, "official example"),
      ));
    });
    const reading = order.filter((id) => readableIds.has(id) && labels?.readsOut?.[id] === true);
    if (half(reading.length, readable)) {
      change.push(reportedLine(
        "reads-out",
        "change",
        `Reading out material the channel did not write, seen in ${reading.length} of ${readable} videos.`,
        reading.length,
        readable,
        "readable videos",
        "judgment",
        evidenceOf(reading, titles),
        policy(REUSED, "official example"),
      ));
    }
  }

  const notToCopy: BreakdownLine[] = [];
  let catchphrasesLeftOut: number | undefined;
  if (!belowFloor) {
    const found = catchphrases(rows);
    const shown = found.slice(0, CATCHPHRASE_SHOWN);
    if (found.length > shown.length) catchphrasesLeftOut = found.length - shown.length;
    shown.forEach((phrase, index) => {
      notToCopy.push(reportedLine(
        `catchphrase-${index + 1}`,
        "not-to-copy",
        `Repeated in ${phrase.hits.length} videos: "${phrase.key}".`,
        phrase.hits.length,
        readable,
        "readable videos",
        "measured",
        phrase.hits.map((hit) => {
          const item: BreakdownEvidence = { videoId: hit.videoId, title: hit.title };
          if (typeof hit.start === "number") item.startSeconds = hit.start;
          return item;
        }),
        policy(GENERIC, "official example"),
      ));
    });
  }
  for (const line of seriesLines(snapshot, rows, titles, readable)) notToCopy.push(line);

  const signatureGroups = groupLabels(order, undefined, labels?.signature, windows);
  const signatureKeys = new Set(signatureGroups.map((group) => group.key));
  const layoutGroups = groupLabels(order, undefined, labels?.layout, windows).filter((group) => !signatureKeys.has(group.key));
  signatureGroups.filter((group) => group.ids.length >= MIN_REPEAT).forEach((group, index) => {
    notToCopy.push(reportedLine(
      `signature-${index + 1}`,
      "not-to-copy",
      `${group.display}, seen in ${group.ids.length} of ${order.length} videos.`,
      group.ids.length,
      order.length,
      "selected videos",
      "judgment",
      evidenceOf(group.ids, titles),
      policy(IMPERSONATION, "official example"),
    ));
  });
  layoutGroups.filter((group) => group.ids.length >= MIN_REPEAT).forEach((group, index) => {
    notToCopy.push(reportedLine(
      `layout-${index + 1}`,
      "not-to-copy",
      `Layout "${group.display}", seen in ${group.ids.length} of ${order.length} videos.`,
      group.ids.length,
      order.length,
      "selected videos",
      "measured+judgment",
      evidenceOf(group.ids, titles),
      policy(GENERIC, "creators' reports"),
    ));
  });

  const notMeasured = [TREND, NAME_HANDLE];
  if (!supplied(order, labels?.signature)) notMeasured.push(SIGNATURE_NOTE);

  return {
    channelId: snapshot.channel.id,
    channelTitle: snapshot.channel.title,
    ...(snapshot.channel.handle ? { channelHandle: snapshot.channel.handle } : {}),
    order,
    selected: order.length,
    readable,
    ...(transcriptsNotMeasured ? { transcriptsNotMeasured } : {}),
    videos: rows.map((row) => ({
      videoId: row.videoId,
      title: row.title,
      readable: row.readable,
      ...(!row.readable && row.status ? { status: row.status } : {}),
    })),
    patternsTried,
    patternsShown: keep.length,
    keep,
    change,
    notToCopy,
    ...(catchphrasesLeftOut !== undefined ? { catchphrasesLeftOut } : {}),
    notMeasured,
    longFormTitles: savedTitles.longFormTitles,
    ...(savedTitles.titleTraitsMoreCommon !== undefined ? { titleTraitsMoreCommon: savedTitles.titleTraitsMoreCommon } : {}),
    ...(savedTitles.titleTraitsNotMeasured !== undefined ? { titleTraitsNotMeasured: savedTitles.titleTraitsNotMeasured } : {}),
  };
}

const NO_REFERENCE_TIME = "Not measured: no reference time was given, so video ages are unknown.";

/** Long-form titles, plus the title traits top vs rest already reports. The reference time is the snapshot's fetchedAt. */
function savedTitleFields(snapshot: ChannelSnapshot, forms: TitleFormsResult): Pick<BreakdownResult, "longFormTitles" | "titleTraitsMoreCommon" | "titleTraitsNotMeasured"> {
  const longFormTitles = snapshot.videos
    .filter((video) => video.durationSeconds === undefined || video.durationSeconds > SHORTS_MAX_SECONDS)
    .map((video) => ({ videoId: video.id, title: video.title }));
  const fetchedAt = snapshot.fetchedAt;
  const now = fetchedAt === undefined ? Number.NaN : Date.parse(fetchedAt);
  if (!Number.isFinite(now)) return { longFormTitles, titleTraitsNotMeasured: NO_REFERENCE_TIME };
  const tier = channelTier(snapshot, now);
  const compare = tier === "small" ? { ...TOP_VS_REST, minTop: CHANNEL_TIER.smallMinTop, minRest: CHANNEL_TIER.smallMinRest, minTopWithTrait: CHANNEL_TIER.smallMinTopWithTrait } : TOP_VS_REST;
  const comparison = topVsRest(snapshot, usualLevel(snapshot, now), titleTraits(forms), compare);
  if (!comparison.measured) return { longFormTitles, titleTraitsNotMeasured: comparison.notMeasured };
  const patterns = new Map<string, string>(forms.frames.map((frame) => [`frame:${frame.id.replace("frame-", "")}`, frame.pattern]));
  const titleTraitsMoreCommon = comparison.traits.filter((trait) => trait.reported).flatMap((trait) => {
    const pattern = patterns.get(trait.id);
    const top: [number, number] = [trait.top[0], trait.top[1]];
    const rest: [number, number] = [trait.rest[0], trait.rest[1]];
    if (pattern !== undefined) return [{ id: trait.id, label: trait.label, top, rest, pattern }];
    const label = titleTraitLabel(trait.id);
    if (label === trait.id) return [];
    return [{ id: trait.id, label, top, rest }];
  });
  return { longFormTitles, titleTraitsMoreCommon };
}

function evidenceText(items: readonly BreakdownEvidence[]): string {
  return items.map((item) => (item.startSeconds !== undefined ? `"${item.title}" (${item.videoId} at ${clock(item.startSeconds)})` : `"${item.title}" (${item.videoId})`)).join("; ");
}

function quoteText(item: BreakdownLine): string {
  if (item.part !== "keep" || item.quotes.length === 0) return "";
  const printed = item.quotes.map((quote) => `"${quote.text}" (${quote.videoId} at ${clock(quote.startSeconds)})`).join("; ");
  return `\n  Quote: ${printed}.`;
}

function renderLine(item: BreakdownLine): string {
  const kind = `Kind: ${item.kind}.`;
  const evidence = item.evidence.length > 0 ? `\n  Evidence: ${evidenceText(item.evidence)}.` : "";
  return `- ${printedLine(item.id, item.text, "en", undefined, item.ofWhat)}\n  ${kind}${evidence}${quoteText(item)}`;
}

/** Markdown for the three parts. The selection list is printed by the command before this. */
export function renderBreakdownParts(result: BreakdownResult): string {
  const lines: string[] = ["## What drives views", "", `Transcript patterns count readable videos: ${result.readable} of ${result.selected}.`, "", BASIS, ""];
  if (result.transcriptsNotMeasured) lines.push(result.transcriptsNotMeasured, "");
  if (result.keep.length === 0) lines.push("No clear pattern.", "");
  else for (const item of result.keep) lines.push(renderLine(item), "");
  lines.push(`Looked for ${result.patternsTried} ${result.patternsTried === 1 ? "pattern" : "patterns"}. Showed ${result.patternsShown}.`, "", "## Channel playbook", "");
  if (result.change.length === 0) lines.push("No playbook line.", "");
  else for (const item of result.change) lines.push(renderLine(item), "");
  const trend = result.notMeasured.find((sentence) => sentence.startsWith("Not measured: a trend")) ?? TREND;
  lines.push(trend, "");
  const catchphraseLines = result.notToCopy.filter((item) => item.id.startsWith("catchphrase-"));
  const otherLines = result.notToCopy.filter((item) => !item.id.startsWith("catchphrase-"));
  for (const item of catchphraseLines) lines.push(renderLine(item), "");
  if (result.catchphrasesLeftOut !== undefined) lines.push(catchphraseMoreNote(result.catchphrasesLeftOut), "");
  for (const item of otherLines) lines.push(renderLine(item), "");
  const found = result.notToCopy.some((item) => item.id.startsWith("catchphrase-") || item.id.startsWith("signature-") || item.id.startsWith("layout-") || item.id.startsWith("series-"));
  if (result.transcriptsNotMeasured === undefined && !found) lines.push("No signature element found.", "");
  for (const sentence of result.notMeasured) {
    if (sentence === trend) continue;
    lines.push(sentence, "");
  }
  return `${lines.join("\n")}\n`;
}
