/**
 * Differentiation check for draft titles (R5).
 * Draft titles and saved breakdown documents in, the same JSON out.
 * No network, no clock, no model, no cache, and no read of a transcript.
 * Similarity drops function words, then takes the longest common subsequence against the longer token list.
 * Frames reuse the title-forms rules. A phrase is that frame on at least two breakdowns.
 * The function writes no direction.
 */

import { channelLabel, channelMarkdown } from "../channel-link.ts";
import { TITLE_CHECK } from "../config.ts";
import { lcs, plainTokens, STOPWORDS, words } from "../text.ts";
import type { ChannelSnapshot } from "../types.ts";
import { maskAgainstChannelTitles, titleForms, titleHasTrait } from "./title-forms.ts";

const NO_OVERLAP = "No overlap found with the channels you broke down";
const NO_PATTERN = "No clear pattern.";
const NONE_MORE = "No trait is clearly more common among top videos.";
const DIRECTIONS = "Not measured: directions. An agent writes 2 or 3, and this command does not.";
const CHECKED = "Checked against local breakdown files. Nothing was read from YouTube.";
const UNSLOP = "For a deeper check of your own channel against repetition, Unslop is a separate tool.";
const ESTIMATE = "Unbox estimate · not YouTube data.";
const PHRASE_CHANNELS = 2;
const DIRECTION_MIN = 2;
const DIRECTION_MAX = 3;

const BANNED_WORD = /\b(?:safe|original|clone|guaranteed|secret|formula)\b/i;
const BANNED_PHRASE = /\b(?:viral score|copy what works|what works)\b/i;

const KIND = {
  nearDuplicate: "measured",
  frames: "measured",
  phrases: "measured",
  traits: "measured",
  directions: "judgment",
} as const;

export interface TitleCheckTrait {
  id: string;
  label: string;
  top: [number, number];
  rest: [number, number];
  pattern?: string;
}

export interface TitleCheckMatchedTrait {
  channelId: string;
  id: string;
  label: string;
  top: [number, number];
  rest: [number, number];
}

export interface TitleCheckBreakdown {
  channelId: string;
  channelTitle?: string;
  channelHandle?: string;
  longFormTitles: { videoId: string; title: string }[];
  titleTraitsMoreCommon?: TitleCheckTrait[];
  titleTraitsNotMeasured?: string;
}

export interface TitleCheckNearDuplicate {
  percent: number;
  threshold: number;
  provisional?: true;
  videoId: string;
  title: string;
  channelId: string;
}

export interface TitleCheckFrame {
  channelId: string;
  pattern: string;
  seen: number;
  of: number;
  evidence: { videoId: string; title: string }[];
}

export interface TitleCheckPhrase {
  pattern: string;
  seen: number;
  of: number;
}

export interface TitleCheckDraft {
  title: string;
  kind: {
    nearDuplicate: "measured";
    frames: "measured";
    phrases: "measured";
    traits: "measured";
    directions: "judgment";
  };
  overlap: boolean;
  nearDuplicate?: TitleCheckNearDuplicate;
  frames: TitleCheckFrame[];
  phrases: TitleCheckPhrase[];
  traits: TitleCheckMatchedTrait[];
  traitsNotMeasured: string[];
  directions: string[];
  directionsNotMeasured?: string;
}

export interface TitleCheckResult {
  drafts: TitleCheckDraft[];
}

interface ScoredTitle {
  ratio: number;
  percent: number;
  videoId: string;
  title: string;
  channelId: string;
}

function notMeasuredTraits(channelId: string): string {
  return `Not measured: title traits more common among top videos are not in this breakdown (${channelId}).`;
}

/** Printed name. JSON keeps the channel id. An old breakdown with no name prints "this channel". */
function shownChannel(breakdowns: readonly TitleCheckBreakdown[], channelId: string): string {
  const found = breakdowns.find((item) => item.channelId === channelId);
  if (!found || (!found.channelTitle && !found.channelHandle)) return "this channel";
  return channelMarkdown({ id: found.channelId, title: found.channelTitle ?? "", handle: found.channelHandle });
}

function shownChannelText(breakdowns: readonly TitleCheckBreakdown[], channelId: string): string {
  const found = breakdowns.find((item) => item.channelId === channelId);
  if (!found || (!found.channelTitle && !found.channelHandle)) return "this channel";
  return channelLabel({ id: found.channelId, title: found.channelTitle ?? "", handle: found.channelHandle });
}

function contentTokens(title: string): string[] {
  return plainTokens(title).filter((token) => !STOPWORDS.has(token));
}

function similarity(draft: string, title: string): { ratio: number; percent: number } {
  const left = contentTokens(draft);
  const right = contentTokens(title);
  const longest = Math.max(left.length, right.length);
  if (longest === 0) return { ratio: 0, percent: 0 };
  const shared = lcs(left, right).length;
  const ratio = shared / longest;
  return { ratio, percent: Math.round(100 * ratio) };
}

function closer(candidate: ScoredTitle, best: ScoredTitle): boolean {
  if (candidate.ratio !== best.ratio) return candidate.ratio > best.ratio;
  if (candidate.videoId !== best.videoId) return candidate.videoId < best.videoId;
  return candidate.channelId < best.channelId;
}

function nearest(draft: string, breakdowns: readonly TitleCheckBreakdown[]): TitleCheckNearDuplicate | undefined {
  let best: ScoredTitle | undefined;
  for (const breakdown of breakdowns) {
    for (const row of breakdown.longFormTitles) {
      const score = similarity(draft, row.title);
      if (score.percent < TITLE_CHECK.similarityPercent) continue;
      const candidate: ScoredTitle = { ...score, videoId: row.videoId, title: row.title, channelId: breakdown.channelId };
      if (!best || closer(candidate, best)) best = candidate;
    }
  }
  if (!best) return undefined;
  return {
    percent: best.percent,
    threshold: TITLE_CHECK.similarityPercent,
    ...(TITLE_CHECK.provisional ? { provisional: true as const } : {}),
    videoId: best.videoId,
    title: best.title,
    channelId: best.channelId,
  };
}

function snapshotOf(breakdown: TitleCheckBreakdown): ChannelSnapshot {
  return {
    channel: { id: breakdown.channelId, title: breakdown.channelTitle ?? "YouTube channel", ...(breakdown.channelHandle ? { handle: breakdown.channelHandle } : {}) },
    source: "file",
    videos: breakdown.longFormTitles.map((row) => ({ id: row.videoId, title: row.title })),
  };
}

function framesFor(draft: string, breakdown: TitleCheckBreakdown): TitleCheckFrame[] {
  const forms = titleForms(snapshotOf(breakdown));
  const masked = maskAgainstChannelTitles(draft, breakdown.longFormTitles.map((row) => row.title));
  const frames: TitleCheckFrame[] = [];
  for (const frame of forms.frames) {
    if (frame.pattern !== masked) continue;
    const ids = new Set(frame.titles);
    const evidence = breakdown.longFormTitles.filter((row) => ids.has(row.videoId)).map((row) => ({ videoId: row.videoId, title: row.title }));
    frames.push({ channelId: breakdown.channelId, pattern: frame.pattern, seen: frame.titles.length, of: forms.titles, evidence });
  }
  return frames;
}

function phrasesFor(frames: readonly TitleCheckFrame[], breakdownCount: number): TitleCheckPhrase[] {
  const counts = new Map<string, number>();
  const seenOn = new Map<string, Set<string>>();
  for (const frame of frames) {
    const channels = seenOn.get(frame.pattern) ?? new Set<string>();
    if (channels.has(frame.channelId)) continue;
    channels.add(frame.channelId);
    seenOn.set(frame.pattern, channels);
    counts.set(frame.pattern, channels.size);
  }
  const phrases: TitleCheckPhrase[] = [];
  for (const [pattern, seen] of counts) {
    if (seen >= PHRASE_CHANNELS) phrases.push({ pattern, seen, of: breakdownCount });
  }
  return phrases;
}

function pair(value: readonly number[] | undefined): [number, number] | undefined {
  const left = value?.[0];
  const right = value?.[1];
  if (typeof left !== "number" || typeof right !== "number") return undefined;
  return [left, right];
}

function traitsFor(draft: string, breakdown: TitleCheckBreakdown, masked: string): { traits: TitleCheckMatchedTrait[]; notMeasured?: string } {
  const stored = breakdown.titleTraitsMoreCommon;
  if (!Array.isArray(stored)) return { traits: [], notMeasured: notMeasuredTraits(breakdown.channelId) };
  const traits: TitleCheckMatchedTrait[] = [];
  for (const trait of stored) {
    const top = pair(trait.top);
    const rest = pair(trait.rest);
    if (!top || !rest || typeof trait.id !== "string" || typeof trait.label !== "string") continue;
    const frame = trait.id.startsWith("frame:");
    if (frame) {
      if (typeof trait.pattern !== "string" || trait.pattern !== masked) continue;
    } else if (!titleHasTrait(draft, trait.id)) {
      continue;
    }
    traits.push({ channelId: breakdown.channelId, id: trait.id, label: trait.label, top, rest });
  }
  return { traits };
}

function wordRun(text: string): string[] {
  return words(text).map((word) => word.toLowerCase());
}

function containsRun(haystack: readonly string[], needle: readonly string[]): boolean {
  if (needle.length === 0 || needle.length > haystack.length) return false;
  for (let start = 0; start + needle.length <= haystack.length; start += 1) {
    let same = true;
    for (let offset = 0; offset < needle.length; offset += 1) {
      if (haystack[start + offset] !== needle[offset]) {
        same = false;
        break;
      }
    }
    if (same) return true;
  }
  return false;
}

function directionPasses(line: string, runs: readonly (readonly string[])[]): string | undefined {
  const text = line.trim();
  if (text.length === 0) return undefined;
  if (BANNED_WORD.test(text) || BANNED_PHRASE.test(text)) return undefined;
  const tokens = wordRun(text);
  if (runs.some((needle) => containsRun(tokens, needle))) return undefined;
  return text;
}

function directionsFor(draft: string, near: TitleCheckNearDuplicate | undefined, frames: readonly TitleCheckFrame[], supplied: readonly string[] | undefined, show: boolean): { directions: string[]; directionsNotMeasured?: string } {
  if (!show) return { directions: [] };
  const runs = [wordRun(draft)];
  if (near) runs.push(wordRun(near.title));
  for (const frame of frames) for (const item of frame.evidence) runs.push(wordRun(item.title));
  const passed: string[] = [];
  for (const line of supplied ?? []) {
    if (typeof line !== "string") continue;
    const kept = directionPasses(line, runs);
    if (kept !== undefined) passed.push(kept);
  }
  if (passed.length < DIRECTION_MIN) return { directions: [], directionsNotMeasured: DIRECTIONS };
  return { directions: passed.slice(0, DIRECTION_MAX) };
}

function oneDraft(title: string, breakdowns: readonly TitleCheckBreakdown[], directions: readonly string[] | undefined): TitleCheckDraft {
  const nearDuplicate = nearest(title, breakdowns);
  const frames = breakdowns.flatMap((breakdown) => framesFor(title, breakdown));
  const phrases = phrasesFor(frames, breakdowns.length);
  const traits: TitleCheckMatchedTrait[] = [];
  const traitsNotMeasured: string[] = [];
  for (const breakdown of breakdowns) {
    const masked = maskAgainstChannelTitles(title, breakdown.longFormTitles.map((row) => row.title));
    const found = traitsFor(title, breakdown, masked);
    traits.push(...found.traits);
    if (found.notMeasured) traitsNotMeasured.push(found.notMeasured);
  }
  const overlap = nearDuplicate !== undefined || frames.length > 0 || phrases.length > 0;
  const directionResult = directionsFor(title, nearDuplicate, frames, directions, overlap || traits.length > 0);
  return {
    title,
    kind: { ...KIND },
    overlap,
    ...(nearDuplicate ? { nearDuplicate } : {}),
    frames,
    phrases,
    traits,
    traitsNotMeasured,
    directions: directionResult.directions,
    ...(directionResult.directionsNotMeasured ? { directionsNotMeasured: directionResult.directionsNotMeasured } : {}),
  };
}

/** Same inputs, same JSON. The third argument is the caller's directions. This function writes none of its own. */
export function checkDraftTitles(drafts: readonly string[], breakdowns: readonly TitleCheckBreakdown[], directions?: readonly string[]): TitleCheckResult {
  return { drafts: drafts.map((title) => oneDraft(title, breakdowns, directions)) };
}

function everyTraitListEmpty(breakdowns: readonly TitleCheckBreakdown[]): boolean {
  return breakdowns.every((breakdown) => Array.isArray(breakdown.titleTraitsMoreCommon) && breakdown.titleTraitsMoreCommon.length === 0);
}

function anyStoredTrait(breakdowns: readonly TitleCheckBreakdown[]): boolean {
  return breakdowns.some((breakdown) => Array.isArray(breakdown.titleTraitsMoreCommon) && breakdown.titleTraitsMoreCommon.length > 0);
}

function traitLine(trait: TitleCheckMatchedTrait, breakdowns: readonly TitleCheckBreakdown[]): string {
  return `${trait.label}: seen in ${trait.top[0]} of ${trait.top[1]} top videos vs ${trait.rest[0]} of ${trait.rest[1]} others · more common among top videos (provisional) (${shownChannelText(breakdowns, trait.channelId)})`;
}

function frameLine(frame: TitleCheckFrame, breakdowns: readonly TitleCheckBreakdown[]): string {
  const evidence = frame.evidence.map((item) => `"${item.title}" (${item.videoId})`).join("; ");
  return `Title frame "${frame.pattern}", the same frame once topic words are masked, seen in ${frame.seen} of ${frame.of} titles on ${shownChannel(breakdowns, frame.channelId)}. Evidence: ${evidence}.`;
}

function pushBlock(lines: string[], text: string): void {
  lines.push(text, "");
}

/** Markdown for one check. The quiet trait sentence needs the breakdown documents, which the JSON does not repeat. */
export function renderTitleCheck(result: TitleCheckResult, breakdowns: readonly TitleCheckBreakdown[]): string {
  const lines = ["## Title check", "", CHECKED, ""];
  for (const draft of result.drafts) {
    pushBlock(lines, `### "${draft.title}"`);
    pushBlock(lines, "#### Too close to an existing title");
    if (!draft.overlap) {
      pushBlock(lines, NO_OVERLAP);
    } else {
      if (draft.nearDuplicate) {
        const hit = draft.nearDuplicate;
        const mark = hit.provisional ? " (provisional)" : "";
        lines.push(`Similarity ${hit.percent}% to ${hit.videoId} on ${shownChannel(breakdowns, hit.channelId)}. Threshold ${hit.threshold}%${mark}.`);
        pushBlock(lines, `Evidence: "${hit.title}" (${hit.videoId}) on ${shownChannel(breakdowns, hit.channelId)}.`);
      }
      for (const frame of draft.frames) pushBlock(lines, frameLine(frame, breakdowns));
      for (const phrase of draft.phrases) pushBlock(lines, `Phrase "${phrase.pattern}", seen in ${phrase.seen} of ${phrase.of} channels.`);
    }
    pushBlock(lines, "#### Follows a measured pattern");
    if (draft.traits.length > 0) {
      pushBlock(lines, ESTIMATE);
      for (const trait of draft.traits) pushBlock(lines, traitLine(trait, breakdowns));
    }
    for (const sentence of draft.traitsNotMeasured) {
      const id = breakdowns.find((item) => sentence.includes(`(${item.channelId})`))?.channelId;
      pushBlock(lines, id ? sentence.replace(`(${id})`, `(${shownChannelText(breakdowns, id)})`) : sentence);
    }
    if (draft.traits.length === 0 && everyTraitListEmpty(breakdowns)) pushBlock(lines, NONE_MORE);
    else if (draft.traits.length === 0 && anyStoredTrait(breakdowns)) pushBlock(lines, NO_PATTERN);
    if (draft.overlap || draft.traits.length > 0) {
      pushBlock(lines, "#### Other angles");
      if (draft.directionsNotMeasured) pushBlock(lines, draft.directionsNotMeasured);
      for (const direction of draft.directions) pushBlock(lines, direction);
    }
  }
  lines.push(UNSLOP, "");
  return lines.join("\n");
}
