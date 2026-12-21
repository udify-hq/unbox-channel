/**
 * Your channel next to the reference (R9).
 * Spec: design/specs/2026-12-09-your-channel.md, decisions 1A–7A.
 * Snapshots, the breakdown already built, and optional segments and labels in.
 * No network, no clock, no model, no cache. The function does not score.
 */

import { BREAKDOWN_LINES, SHORTS_MAX_SECONDS, TITLE_FRAMES } from "../config.ts";
import { cleanTranscriptSegments, cleanTranscriptText, isUsableSegments, isUsableTranscriptText, usableFileTranscript } from "../ingest/transcripts.ts";
import { median, quantile, uploadGapsDays } from "../stats.ts";
import { channelMarkdown } from "../channel-link.ts";
import type { ChannelSnapshot, TranscriptSegment } from "../types.ts";
import type { BreakdownLine, BreakdownResult, BreakdownVideoInput, RecurrenceLevel } from "./breakdown.ts";
import { selectBreakdown } from "./breakdown-selection.ts";
import { cadencePart } from "./cadence.ts";
import { maskAgainstChannelTitles, titleForms, titleHasTrait } from "./title-forms.ts";
import { isShortVideo } from "../shorts.ts";

/** Section 9's count. Not a new threshold and not a key in config. */
const LONG_FORM_NEEDED = 5;
const WINDOW = 5;

const HANDLE = "Not measured: the snapshot has no handle.";
const OPENINGS = "Not measured: openings. An opening technique is judgment, and this comparison does not name one.";
const LATE = "Not measured: late turn. No share is defined.";
const NO_LENGTH = "Not measured: no long-form video has a known length.";
const NO_TRAITS = "Not measured: title traits. None is listed on the reference.";
const NO_FRAME = "Not measured: title frame. The reference breakdown has no title-frame change line.";
const NO_SKELETON = "Not measured: beat order. The reference breakdown has no script skeleton.";
const NOT_READ = "Not measured: beat order. The user's transcripts were not read.";
const NO_LABEL = "Not measured: beat order. No beat order was named.";
const FIXED = "Your channel is a column next to this reference. Looks alike means the row matches a pattern listed under Change, inside the reference range. Shares the system means the row matches a pattern listed under Keep, inside the range. Differs means the user's measurement is outside that range. On the name row, differs means the two channel names are not the same, and a name row is not a keep or change pattern. Inside the reference range, on a row that is not a keep or change line, is not either of those. This is not a score and it does not predict views.";

const TRAIT_ORDER = ["words-short", "words-long", "number", "question", "you", "caps-word", "brackets", "colon-or-dash"];

export type MineSignal = "name" | "cadence" | "length" | "title-trait" | "title-frame" | "beat-order" | "openings" | "late-turn";
export type MinePart = "keep" | "change" | "neither" | "not-to-copy";
export type MineVerdict = "looks alike" | "shares the system" | "differs" | "inside the reference range" | "same name";

export interface MineRow {
  id: string;
  signal: MineSignal;
  part: MinePart;
  text: string;
  referenceRange?: string;
  userText?: string;
  verdict?: MineVerdict;
  referenceSeen?: number;
  referenceOf?: number;
  recurrence?: RecurrenceLevel;
  provisional?: true;
  userSeen?: number;
  userOf?: number;
  rangeLow?: number;
  rangeHigh?: number;
  userValue?: number;
  notMeasured?: string;
}

export interface MineComparison {
  channelId: string;
  title: string;
  handle?: string;
  url?: string;
  notMeasured?: string;
  rows: MineRow[];
}

export interface MineInput {
  videos?: readonly BreakdownVideoInput[];
  labels?: { beatOrder?: Readonly<Record<string, string>> };
}

interface Counts {
  longForm: number;
  shorts: number;
  unknown: number;
}

function countsOf(snapshot: ChannelSnapshot): Counts {
  let longForm = 0;
  let shorts = 0;
  let unknown = 0;
  for (const video of snapshot.videos) {
    const length = video.durationSeconds;
    if (typeof length !== "number" || !Number.isFinite(length)) {
      if (isShortVideo(video)) shorts += 1;
      else unknown += 1;
    }
    else if (length <= SHORTS_MAX_SECONDS) shorts += 1;
    else longForm += 1;
  }
  return { longForm, shorts, unknown };
}

function leftOut(counts: Counts): string {
  const parts: string[] = [];
  if (counts.shorts === 1) parts.push("1 Short");
  else if (counts.shorts > 1) parts.push(`${counts.shorts} Shorts`);
  if (counts.unknown === 1) parts.push("1 video with no known length");
  else if (counts.unknown > 1) parts.push(`${counts.unknown} videos with no known length`);
  return parts.length === 0 ? "" : ` Left out: ${parts.join(" and ")}.`;
}

function belowSentence(counts: Counts): string {
  return `Not measured: ${counts.longForm} long-form videos, ${LONG_FORM_NEEDED} needed.${leftOut(counts)}`;
}

/** Unrounded N/M against a config cut. The same comparison the breakdown uses. */
function meets(seen: number, of: number, cut: number): boolean {
  if (of <= 0 || !Number.isFinite(cut)) return false;
  const points = Math.round(cut * 100);
  return seen * 100 >= of * points;
}

function clock(seconds: number): string {
  const rounded = Math.round(seconds);
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor((rounded % 3600) / 60);
  const secs = String(rounded % 60).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${secs}` : `${minutes}:${secs}`;
}

function dayWord(days: number): string {
  const rounded = Math.round(days);
  return `${rounded} ${rounded === 1 ? "day" : "days"}`;
}

function gapRange(low: number, high: number): string {
  const start = Math.round(low);
  const end = Math.round(high);
  const unit = start === 1 && end === 1 ? "day" : "days";
  return `${start} to ${end} ${unit}`;
}

function stripEnds(token: string): string {
  return token.replace(/^[^\p{L}\p{N}]+/u, "").replace(/[^\p{L}\p{N}]+$/u, "");
}

function breakdownTokens(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split(/\s+/)) {
    if (raw === "") continue;
    const token = stripEnds(raw.toLowerCase());
    if (token !== "") out.push(token);
  }
  return out;
}

function addTokenWindows(windows: Set<string>, tokens: readonly string[]): void {
  for (let index = 0; index + WINDOW <= tokens.length; index++) windows.add(tokens.slice(index, index + WINDOW).join(" "));
}

function addTextWindows(windows: Set<string>, text: string): void {
  addTokenWindows(windows, breakdownTokens(text));
}

function addSegmentWindows(windows: Set<string>, segments: TranscriptSegment[]): void {
  const cleaned = cleanTranscriptSegments(segments);
  if (!isUsableSegments(cleaned)) return;
  const tokens: string[] = [];
  for (const segment of cleaned) tokens.push(...breakdownTokens(segment.text));
  addTokenWindows(windows, tokens);
}

function transcriptWindows(reference: ChannelSnapshot, mine: ChannelSnapshot, input: MineInput): Set<string> {
  const windows = new Set<string>();
  for (const snapshot of [reference, mine]) {
    for (const video of snapshot.videos) {
      const filed = usableFileTranscript(video);
      if (filed?.kind === "segments") addSegmentWindows(windows, filed.segments);
      else if (filed?.kind === "text") addTextWindows(windows, filed.text);
    }
  }
  for (const entry of input.videos ?? []) {
    if ("status" in entry) continue;
    if ("segments" in entry) addSegmentWindows(windows, entry.segments);
    else if (isUsableTranscriptText(entry.text)) addTextWindows(windows, cleanTranscriptText(entry.text));
  }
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

function formsTitles(snapshot: ChannelSnapshot): string[] {
  return snapshot.videos.filter((video) => !isShortVideo(video)).map((video) => video.title);
}

function countPattern(snapshot: ChannelSnapshot, pattern: string): { seen: number; of: number } {
  const titles = formsTitles(snapshot);
  if (titles.length === 0) return { seen: 0, of: 0 };
  const seen = titles.filter((title) => maskAgainstChannelTitles(title, titles) === pattern).length;
  return { seen, of: titles.length };
}

function gapSeries(snapshot: ChannelSnapshot): number[] {
  const dates: (number | undefined)[] = [];
  for (const video of [...snapshot.videos].reverse()) {
    if (!(typeof video.durationSeconds === "number" && video.durationSeconds > SHORTS_MAX_SECONDS)) continue;
    const parsed = video.publishedAt === undefined ? Number.NaN : Date.parse(video.publishedAt);
    dates.push(Number.isNaN(parsed) ? undefined : parsed);
  }
  return uploadGapsDays(dates);
}

function lengthStats(snapshot: ChannelSnapshot): { q25: number; median: number; q75: number } | undefined {
  const seconds = snapshot.videos.flatMap((video) => (typeof video.durationSeconds === "number" && video.durationSeconds > SHORTS_MAX_SECONDS ? [video.durationSeconds] : []));
  if (seconds.length === 0) return undefined;
  const q25 = quantile(seconds, 0.25);
  const mid = median(seconds);
  const q75 = quantile(seconds, 0.75);
  if (q25 === undefined || mid === undefined || q75 === undefined) return undefined;
  return { q25, median: mid, q75 };
}

function quoted(text: string, start: string, end: string): string | undefined {
  if (!text.startsWith(start)) return undefined;
  const close = text.indexOf(end, start.length);
  if (close === -1) return undefined;
  return text.slice(start.length, close);
}

function seenFields(line: BreakdownLine, userSeen: number, userOf: number): Pick<MineRow, "referenceSeen" | "referenceOf" | "userSeen" | "userOf"> {
  return { referenceSeen: line.seen, referenceOf: line.of, userSeen, userOf };
}

function recurrenceFields(line: BreakdownLine): Pick<MineRow, "recurrence" | "provisional"> {
  return {
    ...(line.recurrence !== undefined ? { recurrence: line.recurrence } : {}),
    ...(line.provisional ? { provisional: true as const } : {}),
  };
}

function nameKey(title: string): string {
  return title.trim().toLowerCase();
}

function nameRow(reference: ChannelSnapshot, mine: ChannelSnapshot): MineRow {
  const referenceTitle = reference.channel.title.trim();
  const userTitle = mine.channel.title.trim();
  const same = nameKey(reference.channel.title) === nameKey(mine.channel.title);
  if (same) {
    return {
      id: "mine:name",
      signal: "name",
      part: "neither",
      text: "Channel name. Policy: Impersonation (Community Guidelines) (official example).",
      referenceRange: referenceTitle,
      userText: `Same channel name "${referenceTitle}". · same name`,
      verdict: "same name",
      notMeasured: HANDLE,
    };
  }
  return {
    id: "mine:name",
    signal: "name",
    part: "neither",
    text: "Channel name",
    referenceRange: referenceTitle,
    userText: `${userTitle} · differs`,
    verdict: "differs",
    notMeasured: HANDLE,
  };
}

function cadenceRow(reference: ChannelSnapshot, mine: ChannelSnapshot): MineRow {
  const ref = cadencePart(reference);
  const user = cadencePart(mine);
  const base: MineRow = { id: "mine:cadence", signal: "cadence", part: "neither", text: "Median gap" };
  if (!ref.measured || !user.measured || ref.medianGapDays === undefined || user.medianGapDays === undefined) {
    const sentences = [!ref.measured ? ref.notMeasured : undefined, !user.measured ? user.notMeasured : undefined].filter((sentence): sentence is string => sentence !== undefined);
    const unique = [...new Set(sentences)];
    const sentence = unique.join(" ");
    const series = ref.measured ? gapSeries(reference) : [];
    const low = quantile(series, 0.25);
    const high = quantile(series, 0.75);
    return {
      ...base,
      ...(ref.measured && low !== undefined && high !== undefined ? { referenceRange: gapRange(low, high) } : ref.notMeasured ? { referenceRange: ref.notMeasured } : {}),
      userText: user.measured && user.medianGapDays !== undefined ? dayWord(user.medianGapDays) : (user.notMeasured ?? sentence),
      ...(sentence ? { notMeasured: sentence } : {}),
    };
  }
  const series = gapSeries(reference);
  const low = quantile(series, 0.25);
  const high = quantile(series, 0.75);
  if (low === undefined || high === undefined) {
    return { ...base, notMeasured: ref.notMeasured ?? user.notMeasured, userText: ref.notMeasured ?? user.notMeasured };
  }
  const verdict: MineVerdict = user.medianGapDays >= low && user.medianGapDays <= high ? "inside the reference range" : "differs";
  return {
    ...base,
    referenceRange: gapRange(low, high),
    userText: `${dayWord(user.medianGapDays)} · ${verdict}`,
    verdict,
    rangeLow: low,
    rangeHigh: high,
    userValue: user.medianGapDays,
  };
}

function lengthRow(reference: ChannelSnapshot, mine: ChannelSnapshot): MineRow {
  const ref = lengthStats(reference);
  const user = lengthStats(mine);
  const base: MineRow = { id: "mine:length", signal: "length", part: "neither", text: "Median length" };
  if (!ref || !user) {
    return {
      ...base,
      referenceRange: ref ? `${clock(ref.q25)} to ${clock(ref.q75)}` : NO_LENGTH,
      userText: user ? clock(user.median) : NO_LENGTH,
      notMeasured: NO_LENGTH,
    };
  }
  const verdict: MineVerdict = user.median >= ref.q25 && user.median <= ref.q75 ? "inside the reference range" : "differs";
  return {
    ...base,
    referenceRange: `${clock(ref.q25)} to ${clock(ref.q75)}`,
    userText: `${clock(user.median)} · ${verdict}`,
    verdict,
    rangeLow: ref.q25,
    rangeHigh: ref.q75,
    userValue: user.median,
  };
}

function traitCount(snapshot: ChannelSnapshot, id: string): { listed: boolean; seen: number; of: number } {
  const forms = titleForms(snapshot);
  const titles = formsTitles(snapshot);
  const listed = forms.traits.find((trait) => trait.id === id);
  return { listed: listed !== undefined, seen: listed?.seen ?? titles.filter((title) => titleHasTrait(title, id)).length, of: forms.titles };
}

function youKeepRow(mine: ChannelSnapshot, line: BreakdownLine): MineRow {
  const selection = selectBreakdown(mine);
  const base: MineRow = {
    id: "mine:trait:you",
    signal: "title-trait",
    part: "keep",
    text: 'Addresses the viewer ("you")',
    referenceRange: `seen in ${line.seen} of ${line.of} videos${line.recurrence ? ` · recurrence ${line.recurrence}${line.provisional ? " (provisional)" : ""}` : ""}`,
    ...recurrenceFields(line),
    referenceSeen: line.seen,
    referenceOf: line.of,
  };
  if (selection.order.length === 0) {
    const sentence = selection.windowNotMeasured ?? "Not measured: no long-form videos.";
    return { ...base, userText: sentence, notMeasured: sentence };
  }
  const titles = new Map(mine.videos.map((video) => [video.id, video.title]));
  const userSeen = selection.order.filter((id) => titleHasTrait(titles.get(id) ?? "", "you")).length;
  const userOf = selection.order.length;
  const verdict: MineVerdict = meets(userSeen, userOf, BREAKDOWN_LINES.recurrenceLow) ? "shares the system" : "differs";
  return { ...base, ...seenFields(line, userSeen, userOf), userText: `seen in ${userSeen} of ${userOf} videos · ${verdict}`, verdict };
}

function listedTraitRow(reference: ChannelSnapshot, mine: ChannelSnapshot, id: string, label: string): MineRow {
  const ref = traitCount(reference, id);
  const user = traitCount(mine, id);
  const verdict: MineVerdict = user.listed ? "inside the reference range" : "differs";
  return {
    id: `mine:trait:${id}`,
    signal: "title-trait",
    part: "neither",
    text: label,
    referenceRange: `seen in ${ref.seen} of ${ref.of} titles`,
    userText: `seen in ${user.seen} of ${user.of} titles · ${verdict}`,
    verdict,
    referenceSeen: ref.seen,
    referenceOf: ref.of,
    userSeen: user.seen,
    userOf: user.of,
  };
}

function traitRows(reference: ChannelSnapshot, mine: ChannelSnapshot, breakdown: BreakdownResult): MineRow[] {
  const forms = titleForms(reference);
  const keepYou = breakdown.keep.find((line) => line.id === "title-you");
  const ids = forms.traits.map((trait) => trait.id);
  if (keepYou && !ids.includes("you")) ids.push("you");
  ids.sort((a, b) => TRAIT_ORDER.indexOf(a) - TRAIT_ORDER.indexOf(b));
  if (ids.length === 0) {
    return [{ id: "mine:trait:none", signal: "title-trait", part: "neither", text: "Title traits", userText: NO_TRAITS, notMeasured: NO_TRAITS }];
  }
  return ids.map((id) => {
    if (id === "you" && keepYou) return youKeepRow(mine, keepYou);
    const label = forms.traits.find((trait) => trait.id === id)?.label ?? id;
    return listedTraitRow(reference, mine, id, label);
  });
}

function frameRow(mine: ChannelSnapshot, breakdown: BreakdownResult): MineRow {
  const line = breakdown.change.find((item) => item.id === "title-frame");
  const base: MineRow = { id: "mine:frame", signal: "title-frame", part: line ? "change" : "neither", text: "Title frame" };
  if (!line) return { ...base, userText: NO_FRAME, notMeasured: NO_FRAME };
  const pattern = quoted(line.text, 'Title frame "', '", seen in ');
  if (pattern === undefined) return { ...base, userText: NO_FRAME, notMeasured: NO_FRAME };
  const user = countPattern(mine, pattern);
  const meetsFloor = user.of > 0 && user.seen >= TITLE_FRAMES.changeLineMinShare * user.of;
  const verdict: MineVerdict = meetsFloor ? "looks alike" : "differs";
  return {
    ...base,
    referenceRange: `"${pattern}", seen in ${line.seen} of ${line.of} titles`,
    userText: `seen in ${user.seen} of ${user.of} titles · ${verdict}`,
    verdict,
    ...seenFields(line, user.seen, user.of),
  };
}

function readableIds(videos: readonly BreakdownVideoInput[]): string[] {
  const ids: string[] = [];
  for (const entry of videos) {
    if ("status" in entry) continue;
    if ("segments" in entry) {
      if (isUsableSegments(cleanTranscriptSegments(entry.segments))) ids.push(entry.videoId);
    } else if (isUsableTranscriptText(entry.text)) ids.push(entry.videoId);
  }
  return ids;
}

function cleanLabel(value: string | undefined, windows: ReadonlySet<string>): string | undefined {
  if (typeof value !== "string") return undefined;
  const display = value.trim();
  if (display === "" || containsWindow(display, windows)) return undefined;
  return display;
}

function beatRows(breakdown: BreakdownResult, input: MineInput, windows: ReadonlySet<string>): MineRow[] {
  const lines = breakdown.change.filter((line) => line.id.startsWith("script-skeleton-"));
  if (lines.length === 0) {
    return [{ id: "mine:beat:none", signal: "beat-order", part: "neither", text: "Beat order", userText: NO_SKELETON, notMeasured: NO_SKELETON }];
  }
  const readable = readableIds(input.videos ?? []);
  const labels = input.labels?.beatOrder;
  return lines.map((line) => {
    const label = quoted(line.text, 'Script skeleton "', '", seen in ');
    const hidden = label === undefined || containsWindow(label, windows);
    const referenceRange = hidden || label === undefined ? `seen in ${line.seen} of ${line.of} videos` : `"${label.trim()}", seen in ${line.seen} of ${line.of} videos`;
    const base: MineRow = {
      id: `mine:beat:${line.id}`,
      signal: "beat-order",
      part: "change",
      text: "Beat order",
      referenceRange,
      referenceSeen: line.seen,
      referenceOf: line.of,
    };
    if (hidden) return base;
    if (readable.length === 0) return { ...base, userText: NOT_READ, notMeasured: NOT_READ };
    const supplied = readable.some((id) => cleanLabel(labels?.[id], windows) !== undefined);
    if (!supplied) return { ...base, userText: NO_LABEL, notMeasured: NO_LABEL };
    const key = label.trim().toLowerCase();
    const userSeen = readable.filter((id) => cleanLabel(labels?.[id], windows)?.toLowerCase() === key).length;
    const verdict: MineVerdict = meets(userSeen, readable.length, BREAKDOWN_LINES.recurrenceLow) ? "looks alike" : "differs";
    return { ...base, userSeen, userOf: readable.length, userText: `seen in ${userSeen} of ${readable.length} videos · ${verdict}`, verdict };
  });
}

function quietRow(id: string, signal: MineSignal, text: string, sentence: string): MineRow {
  return { id, signal, part: "neither", text, userText: sentence, notMeasured: sentence };
}

/** The same snapshots, breakdown and input produce the same JSON. */
export function compareMine(reference: ChannelSnapshot, mine: ChannelSnapshot, breakdown: BreakdownResult, input: MineInput): MineComparison {
  const counts = countsOf(mine);
  const head = {
    channelId: mine.channel.id,
    title: mine.channel.title,
    ...(mine.channel.handle ? { handle: mine.channel.handle } : {}),
    ...(mine.channel.url ? { url: mine.channel.url } : {}),
  };
  if (counts.longForm < LONG_FORM_NEEDED) return { ...head, notMeasured: belowSentence(counts), rows: [] };
  const windows = transcriptWindows(reference, mine, input);
  return {
    ...head,
    rows: [
      nameRow(reference, mine),
      cadenceRow(reference, mine),
      lengthRow(reference, mine),
      ...traitRows(reference, mine, breakdown),
      frameRow(mine, breakdown),
      ...beatRows(breakdown, input, windows),
      quietRow("mine:openings", "openings", "Openings", OPENINGS),
      quietRow("mine:late-turn", "late-turn", "Late turn", LATE),
    ],
  };
}

function cell(value: string): string {
  return value.replace(/\|/g, "\\|").replace(/\n/g, " ");
}

/** Markdown for the column. Below 5 long-form videos this is the heading and one sentence. */
export function renderMine(result: MineComparison): string {
  const lines = ["## Your channel", ""];
  if (result.rows.length === 0) {
    lines.push(result.notMeasured ?? "", "");
    return lines.join("\n");
  }
  lines.push(FIXED, "", `${channelMarkdown({ id: result.channelId, title: result.title, handle: result.handle, url: result.url })}.`, "");
  const handle = result.rows.find((item) => item.id === "mine:name")?.notMeasured;
  if (handle) lines.push(handle, "");
  lines.push("| Row | Reference range | Your channel |", "| --- | --- | --- |");
  for (const item of result.rows) {
    const user = item.verdict ? (item.userText ?? "") : (item.userText ?? item.notMeasured ?? "");
    lines.push(`| ${cell(item.text)} | ${cell(item.referenceRange ?? "")} | ${cell(user)} |`);
  }
  lines.push("");
  return lines.join("\n");
}
