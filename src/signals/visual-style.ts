import { BREAKDOWN_LINES, THUMBNAILS, VIDEO_TEARDOWN, VISUAL_STYLE } from "../config.ts";
import { median } from "../stats.ts";

/**
 * Visual style of one video, and the breakdown lines counted from it (R6).
 * Spec: design/specs/2026-12-09-visual-style.md. Decisions 1A–10A.
 * Numbers and labels in, numbers and lines out. No picture, no network, no clock, no model, no cache.
 * Footage, framing and text role are labels the caller supplies. This function counts them.
 */

export const NO_STORYBOARD = "Not measured: visual style. This video has no storyboard.";
export const BOT_CHECK = "Not measured: visual style. YouTube asked to confirm the reader is not a bot.";
export const AGE_GATE = "Not measured: visual style. YouTube asked to confirm the viewer's age.";
export const SIGN_IN = "Not measured: visual style. YouTube asked for a sign-in before it served the storyboard.";
export const UNREADABLE_SPEC = "Not measured: visual style. The storyboard listing could not be read.";
export const SHEET_UNREAD = "Not measured: visual style. The preview images could not be read.";

const VISUAL_REASON_VI: Record<string, string> = {
  [BOT_CHECK]: "YouTube yêu cầu xác nhận người đọc không phải bot",
  [AGE_GATE]: "YouTube yêu cầu xác nhận tuổi người xem",
  [SIGN_IN]: "YouTube yêu cầu đăng nhập trước khi đưa storyboard",
  [UNREADABLE_SPEC]: "Không đọc được danh sách storyboard",
  [SHEET_UNREAD]: "Không đọc được ảnh xem trước",
};

/** Vietnamese for a counted visual-style reason, or undefined when the English line is not one of these. */
export function visualReasonCountVi(reason: string, missing: number, of: number): string | undefined {
  const vi = VISUAL_REASON_VI[reason];
  return vi === undefined ? undefined : `${vi} cho ${missing} trên ${of} video.`;
}

/** One plain sentence when preview images are missing. No video id. */
export function previewMissingLine(missing: number, of: number): string {
  return `Preview images were not available for ${missing} of ${of} videos.`;
}

/** Vietnamese form of previewMissingLine. */
export function previewMissingLineVi(missing: number, of: number): string {
  return `Không có ảnh xem trước cho ${missing} trên ${of} video.`;
}
export const SPACING = `Not measured: visual style. The preview frames are more than ${VISUAL_STYLE.maxIntervalSeconds} seconds apart.`;
export const STOPPED = "Not measured: visual style. YouTube stopped answering.";

const VISUAL_SENTENCE_VI: Record<string, string> = {
  [NO_STORYBOARD]: "Chưa đo được: phong cách hình. Video này không có storyboard.",
  [BOT_CHECK]: "Chưa đo được: phong cách hình. YouTube yêu cầu xác nhận người đọc không phải bot.",
  [AGE_GATE]: "Chưa đo được: phong cách hình. YouTube yêu cầu xác nhận tuổi người xem.",
  [SIGN_IN]: "Chưa đo được: phong cách hình. YouTube yêu cầu đăng nhập trước khi đưa storyboard.",
  [UNREADABLE_SPEC]: "Chưa đo được: phong cách hình. Không đọc được danh sách storyboard.",
  [SHEET_UNREAD]: "Chưa đo được: phong cách hình. Không đọc được ảnh xem trước.",
  [SPACING]: `Chưa đo được: phong cách hình. Các khung xem trước cách nhau hơn ${VISUAL_STYLE.maxIntervalSeconds} giây.`,
  [STOPPED]: "Chưa đo được: phong cách hình. YouTube đã ngừng trả lời.",
};

/** Vietnamese for one visual-style sentence, counted or not. Unknown lines stay in English. */
export function visualNoteVi(line: string): string {
  const missing = /^Preview images were not available for (\d+) of (\d+) videos\.$/.exec(line);
  if (missing) return previewMissingLineVi(Number(missing[1]), Number(missing[2]));
  const floor = /^Not measured: visual style\. Storyboards for (\d+) of (\d+) selected videos\. (\d+) needed\.$/.exec(line);
  if (floor) return `Chưa đo được: phong cách hình. Storyboard cho ${floor[1]} trên ${floor[2]} video đã chọn. Cần ${floor[3]}.`;
  const counted = /^(Not measured: visual style\. .+?\.) (\d+) of (\d+) videos\.$/.exec(line);
  if (counted) {
    const known = visualReasonCountVi(counted[1]!, Number(counted[2]), Number(counted[3]));
    if (known) return known;
    if (counted[1] === SPACING) return `Các khung xem trước cách nhau hơn ${VISUAL_STYLE.maxIntervalSeconds} giây cho ${counted[2]} trên ${counted[3]} video.`;
    if (counted[1] === STOPPED) return `YouTube đã ngừng trả lời cho ${counted[2]} trên ${counted[3]} video.`;
    if (counted[1] === NO_STORYBOARD) return previewMissingLineVi(Number(counted[2]), Number(counted[3]));
  }
  return VISUAL_SENTENCE_VI[line] ?? line;
}
export const NO_LABELS_FOOTAGE = "Not measured: footage type. No frames were labelled.";
export const NO_LABELS_FRAMING = "Not measured: framing. No frames were labelled.";
export const NO_LABELS_TEXT = "Not measured: what the text does. No frames were labelled.";
export const FEW_VIDEOS = "Not measured: comparison with the channel. Fewer than 5 other videos of this channel have analysis results.";
export const NO_CHANNEL = "Not measured: comparison with the channel. No channel id.";

const FOOTAGE = ["stock", "animation", "ai-generated look", "screen recording", "talking head", "maps", "text cards"] as const;
const FRAMING = ["close-up", "wide shot", "split screen", "picture-in-picture", "full-screen text"] as const;
const TEXT_ROLE = ["title card", "caption", "label"] as const;

export type FootageLabel = (typeof FOOTAGE)[number];
export type FramingLabel = (typeof FRAMING)[number];
export type TextRoleLabel = (typeof TEXT_ROLE)[number];
export type VisualSectionName = "hook" | "body" | "ending";
export type RecurrenceLevel = "high" | "medium" | "low";

export interface VisualFrameInput {
  index: number;
  brightness?: number;
  contrast?: number;
  textShare?: number;
  nearBlack?: boolean;
  hues?: { name: string; share: number }[];
}

export interface VisualLabelInput {
  index: number;
  footage?: string;
  framing?: string;
  textRole?: string;
}

export interface VisualBeatInput {
  name: string;
  startSeconds: number | null;
}

export interface VisualPrior {
  videoId: string;
  numbers: Record<string, number>;
}

export interface VisualStyleInput {
  videoId?: string;
  title?: string;
  channelId?: string;
  durationSeconds?: number;
  intervalSeconds?: number;
  hashes?: string[];
  /**
   * Storyboard index of each hash, in the same order. Defaults to 0, 1, 2, …
   * A gap between consecutive kept indexes wider than the 10-second gate is not measured.
   */
  indexes?: number[];
  frames?: VisualFrameInput[];
  labels?: VisualLabelInput[];
  beats?: VisualBeatInput[];
  priors?: VisualPrior[];
}

export interface VisualPace {
  kind: "measured";
  changes: number;
  perMinute: number;
  frames: number;
}

export interface VisualShare {
  kind: "measured";
  count: number;
  of: number;
}

export interface VisualSection {
  name: VisualSectionName;
  pace?: VisualPace;
  paceNote?: string;
  largeText?: VisualShare;
  largeTextNote?: string;
  brightness?: number;
  contrast?: number;
  hues?: string[];
  nearBlack?: VisualShare;
  colourNote?: string;
}

export interface VisualCount {
  label: string;
  display: string;
  count: number;
  of: number;
  kind: "judgment";
}

export interface VisualStyle {
  videoId?: string;
  title?: string;
  channelId?: string;
  measured: boolean;
  sections: VisualSection[];
  footage: VisualCount[];
  framing: VisualCount[];
  textRole: VisualCount[];
  footageLabels: string[];
  framingLabels: string[];
  textRoleLabels: string[];
  dominantHue?: string;
  numbers: Record<string, number>;
  medians?: Record<string, number>;
  notMeasured: string[];
}

export interface VisualLineVideo {
  videoId: string;
  title: string;
  style?: VisualStyle;
}

export interface VisualBreakdownLine {
  id: string;
  part: "keep" | "change";
  text: string;
  seen: number;
  of: number;
  kind: "measured" | "judgment";
  evidence: { videoId: string; title: string }[];
  quotes: [];
  recurrence?: RecurrenceLevel;
  provisional?: true;
  policy?: { sections: string[]; evidenceLevel: "creators' reports" };
}

export interface VisualLines {
  measured: number;
  selected: number;
  keep: VisualBreakdownLine[];
  change: VisualBreakdownLine[];
  notMeasured: string[];
}

interface KeptFrame {
  /** Index into `hashes`. Labels and frame numbers use this. */
  position: number;
  hash: string;
  time: number;
}

interface Span {
  name: VisualSectionName;
  start: number;
  end: number;
  placed: boolean;
}

const SECTION_NAMES: readonly VisualSectionName[] = ["hook", "body", "ending"];

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function positive(value: unknown): number | undefined {
  return finite(value) && value > 0 ? value : undefined;
}

function present(value: string | undefined): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}

function shown(value: number): string {
  const text = value.toFixed(6).replace(/\.?0+$/, "");
  return text === "-0" ? "0" : text;
}

function displayLabel(label: string): string {
  if (label === "ai-generated look") return "AI-generated look";
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Plain keep phrase. The HTML report drops the count, so the phrase has to stand on its own. */
function footageKeepDisplay(label: FootageLabel): string {
  switch (label) {
    case "stock":
      return "Videos mostly use stock footage";
    case "animation":
      return "Videos mostly use animation";
    case "ai-generated look":
      return "Videos mostly have an AI-generated look";
    case "screen recording":
      return "Videos mostly use screen recording";
    case "talking head":
      return "Videos mostly show a talking head";
    case "maps":
      return "Videos mostly show maps";
    case "text cards":
      return "Videos mostly use text cards";
    default: {
      const never: never = label;
      return never;
    }
  }
}

function framingKeepDisplay(label: FramingLabel): string {
  switch (label) {
    case "close-up":
      return "Videos are mostly close-up";
    case "wide shot":
      return "Videos are mostly wide shots";
    case "split screen":
      return "Videos mostly use split screen";
    case "picture-in-picture":
      return "Videos mostly use picture-in-picture";
    case "full-screen text":
      return "Videos mostly use full-screen text";
    default: {
      const never: never = label;
      return never;
    }
  }
}

function framingChangeDisplay(label: FramingLabel): string {
  switch (label) {
    case "close-up":
      return "Close-up framing";
    case "wide shot":
      return "Wide-shot framing";
    case "split screen":
      return "Split-screen framing";
    case "picture-in-picture":
      return "Picture-in-picture framing";
    case "full-screen text":
      return "Full-screen text framing";
    default: {
      const never: never = label;
      return never;
    }
  }
}

function textKeepDisplay(label: TextRoleLabel): string {
  switch (label) {
    case "title card":
      return "On-screen text is mostly a title card";
    case "caption":
      return "On-screen text is mostly a caption";
    case "label":
      return "On-screen text is mostly a label";
    default: {
      const never: never = label;
      return never;
    }
  }
}

function hueChangeDisplay(hue: string): string {
  if (/^\d+°–\d+°$/.test(hue)) return `Most frames use the ${hue} colour range`;
  return `Most frames look ${hue}`;
}

function hueChangePattern(hue: string): string {
  if (/^\d+°–\d+°$/.test(hue)) return `frames in the ${hue} colour range`;
  return `frames that look ${hue}`;
}

function lookSuffix(label: string): string {
  return label === "ai-generated look" ? ", a look" : "";
}

function isFootage(value: string | undefined): value is FootageLabel {
  return (FOOTAGE as readonly string[]).includes(value ?? "");
}

function isFraming(value: string | undefined): value is FramingLabel {
  return (FRAMING as readonly string[]).includes(value ?? "");
}

function isTextRole(value: string | undefined): value is TextRoleLabel {
  return (TEXT_ROLE as readonly string[]).includes(value ?? "");
}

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

function recurrenceMark(level: RecurrenceLevel): string {
  const mark = BREAKDOWN_LINES.provisional ? " (provisional)" : "";
  return ` · recurrence ${level}${mark}`;
}

function paceFew(section: string): string {
  return `Not measured: editing pace for ${section}. The section has fewer than two frames.`;
}

function paceTime(section: string): string {
  return `Not measured: editing pace for ${section}. The section has no read time.`;
}

function colourNone(section: string): string {
  return `Not measured: colour and brightness for ${section}. No frame measurement.`;
}

function textNone(section: string): string {
  return `Not measured: large text for ${section}. No frame measurement.`;
}

function readStart(beats: readonly VisualBeatInput[] | undefined, name: string): number | undefined {
  const beat = beats?.find((item) => item.name === name);
  if (!beat || !finite(beat.startSeconds)) return undefined;
  return beat.startSeconds;
}

function spans(beats: readonly VisualBeatInput[] | undefined, duration: number | undefined): Span[] {
  const placed: { name: "body" | "ending"; start: number }[] = [];
  const bodyStart = readStart(beats, "body");
  const endingStart = readStart(beats, "ending");
  if (bodyStart !== undefined) placed.push({ name: "body", start: bodyStart });
  if (endingStart !== undefined) placed.push({ name: "ending", start: endingStart });
  placed.sort((a, b) => a.start - b.start || (a.name === "body" ? -1 : 1));
  const endOf = new Map<string, number>();
  for (let i = 0; i < placed.length; i++) {
    const next = placed[i + 1];
    const end = next ? next.start : duration !== undefined ? duration : Number.POSITIVE_INFINITY;
    endOf.set(placed[i]!.name, end);
  }
  const body: Span = bodyStart === undefined
    ? { name: "body", start: 0, end: 0, placed: false }
    : { name: "body", start: bodyStart, end: endOf.get("body") ?? Number.POSITIVE_INFINITY, placed: true };
  const ending: Span = endingStart === undefined
    ? { name: "ending", start: 0, end: 0, placed: false }
    : { name: "ending", start: endingStart, end: endOf.get("ending") ?? Number.POSITIVE_INFINITY, placed: true };
  return [{ name: "hook", start: 0, end: VIDEO_TEARDOWN.hookSeconds, placed: true }, body, ending];
}

function keptFrames(hashes: readonly string[], interval: number, indexes: readonly number[] | undefined): KeptFrame[] {
  const useIndexes = indexes !== undefined && indexes.length === hashes.length && indexes.every((index) => Number.isInteger(index) && index >= 0);
  const frames: KeptFrame[] = [];
  for (let i = 0; i < hashes.length; i++) {
    const story = useIndexes ? indexes[i]! : i;
    frames.push({ position: i, hash: hashes[i] ?? "", time: story * interval });
  }
  frames.sort((a, b) => a.time - b.time || a.position - b.position);
  return frames;
}

function gapTooWide(frames: readonly KeptFrame[]): boolean {
  for (let i = 1; i < frames.length; i++) {
    const gap = frames[i]!.time - frames[i - 1]!.time;
    if (gap > VISUAL_STYLE.maxIntervalSeconds) return true;
  }
  return false;
}

function inSpan(frames: readonly KeptFrame[], span: Span): KeptFrame[] {
  if (!span.placed) return [];
  return frames.filter((frame) => frame.time >= span.start && frame.time < span.end);
}

function frameMap(frames: readonly VisualFrameInput[] | undefined): Map<number, VisualFrameInput> {
  const map = new Map<number, VisualFrameInput>();
  for (const frame of frames ?? []) {
    if (Number.isInteger(frame.index)) map.set(frame.index, frame);
  }
  return map;
}

function mean(values: readonly number[]): number | undefined {
  if (values.length === 0) return undefined;
  let sum = 0;
  for (const value of values) sum += value;
  return sum / values.length;
}

function dominantNames(frames: readonly VisualFrameInput[], limit: number): string[] {
  const sums = new Map<string, number>();
  for (const frame of frames) {
    for (const hue of frame.hues ?? []) {
      if (hue.name === "" || !finite(hue.share)) continue;
      sums.set(hue.name, (sums.get(hue.name) ?? 0) + hue.share);
    }
  }
  return [...sums.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit).map(([name]) => name);
}

interface LabelRow {
  footage?: FootageLabel;
  framing?: FramingLabel;
  textRole?: TextRoleLabel;
}

function labelledRows(labels: readonly VisualLabelInput[] | undefined, hashCount: number): Map<number, LabelRow> {
  const rows = new Map<number, LabelRow>();
  for (const label of labels ?? []) {
    if (!Number.isInteger(label.index) || label.index < 0 || label.index >= hashCount) continue;
    const row = rows.get(label.index) ?? {};
    const before = rows.has(label.index);
    if (row.footage === undefined && isFootage(label.footage)) row.footage = label.footage;
    if (row.framing === undefined && isFraming(label.framing)) row.framing = label.framing;
    if (row.textRole === undefined && isTextRole(label.textRole)) row.textRole = label.textRole;
    if (!before && row.footage === undefined && row.framing === undefined && row.textRole === undefined) continue;
    rows.set(label.index, row);
  }
  return rows;
}

function countLabels(rows: ReadonlyMap<number, LabelRow>, list: readonly string[], pick: (row: LabelRow) => string | undefined): VisualCount[] {
  const seen = new Map<string, number>();
  for (const row of rows.values()) {
    const label = pick(row);
    if (label === undefined) continue;
    seen.set(label, (seen.get(label) ?? 0) + 1);
  }
  const counts: VisualCount[] = [];
  for (const label of list) {
    const count = seen.get(label);
    if (count === undefined) continue;
    counts.push({ label, display: displayLabel(label), count, of: rows.size, kind: "judgment" });
  }
  return counts;
}

function sectionOf(name: VisualSectionName, frames: readonly KeptFrame[], span: Span, measures: ReadonlyMap<number, VisualFrameInput>): VisualSection {
  const section: VisualSection = { name };
  if (!span.placed) {
    section.paceNote = paceTime(name);
    return section;
  }
  const inside = inSpan(frames, span);
  if (inside.length < 2 || inside[inside.length - 1]!.time === inside[0]!.time) section.paceNote = paceFew(name);
  else {
    let changes = 0;
    for (let i = 1; i < inside.length; i++) if (inside[i]!.hash !== inside[i - 1]!.hash) changes += 1;
    const minutes = (inside[inside.length - 1]!.time - inside[0]!.time) / 60;
    section.pace = { kind: "measured", changes, perMinute: changes / minutes, frames: inside.length };
  }
  const measured = inside.flatMap((frame) => {
    const item = measures.get(frame.position);
    return item ? [item] : [];
  });
  const textShares = measured.filter((item) => finite(item.textShare));
  if (textShares.length === 0) section.largeTextNote = textNone(name);
  else {
    const count = measured.filter((item) => finite(item.textShare) && item.textShare >= THUMBNAILS.textLarge).length;
    section.largeText = { kind: "measured", count, of: inside.length };
  }
  const brightness = mean(measured.flatMap((item) => (finite(item.brightness) ? [item.brightness] : [])));
  const contrast = mean(measured.flatMap((item) => (finite(item.contrast) ? [item.contrast] : [])));
  const hues = dominantNames(measured, 2);
  const nearFlags = measured.filter((item) => typeof item.nearBlack === "boolean");
  if (brightness === undefined && contrast === undefined && hues.length === 0 && nearFlags.length === 0) {
    section.colourNote = colourNone(name);
    return section;
  }
  if (brightness !== undefined) section.brightness = brightness;
  if (contrast !== undefined) section.contrast = contrast;
  if (hues.length > 0) section.hues = hues;
  if (nearFlags.length > 0) {
    section.nearBlack = { kind: "measured", count: measured.filter((item) => item.nearBlack === true).length, of: inside.length };
  }
  return section;
}

function mediansOf(numbers: Record<string, number>, priors: readonly VisualPrior[]): Record<string, number> | undefined {
  const medians: Record<string, number> = {};
  for (const key of Object.keys(numbers)) {
    const values: number[] = [];
    for (const prior of priors) {
      const value = prior.numbers[key];
      if (finite(value)) values.push(value);
    }
    if (values.length < VIDEO_TEARDOWN.minCompared) continue;
    const mid = median(values);
    if (mid !== undefined) medians[key] = mid;
  }
  return Object.keys(medians).length > 0 ? medians : undefined;
}

function blank(input: VisualStyleInput, measured: boolean, notMeasured: string[]): VisualStyle {
  return {
    ...(present(input.videoId) !== undefined ? { videoId: present(input.videoId) } : {}),
    ...(present(input.title) !== undefined ? { title: present(input.title) } : {}),
    ...(present(input.channelId) !== undefined ? { channelId: present(input.channelId) } : {}),
    measured,
    sections: [],
    footage: [],
    framing: [],
    textRole: [],
    footageLabels: [],
    framingLabels: [],
    textRoleLabels: [],
    numbers: {},
    notMeasured,
  };
}

/** A visual style that was not read. Used when YouTube stops the walk before this video's sheets. */
export function unmeasuredVisual(reason: string, input: Pick<VisualStyleInput, "videoId" | "title" | "channelId"> = {}): VisualStyle {
  return blank(input, false, [reason]);
}

function sentenceForBlock(blocked: "bot-check" | "age-gate" | "sign-in" | "unreadable-spec" | "sheet-unread" | "no-storyboard" | "spacing" | "refused"): string {
  switch (blocked) {
    case "refused":
      return STOPPED;
    case "spacing":
      return SPACING;
    case "bot-check":
      return BOT_CHECK;
    case "age-gate":
      return AGE_GATE;
    case "sign-in":
      return SIGN_IN;
    case "unreadable-spec":
      return UNREADABLE_SPEC;
    case "sheet-unread":
      return SHEET_UNREAD;
    case "no-storyboard":
      return NO_STORYBOARD;
    default: {
      const exhaustive: never = blocked;
      return exhaustive;
    }
  }
}

/** Turn one storyboard read into the pure function's input. A refusal is the stopped sentence. A spacing block is the spacing sentence. */
export function visualStyleFromRead(
  row: { blocked?: "no-storyboard" | "spacing" | "refused" | "bot-check" | "age-gate" | "sign-in" | "unreadable-spec" | "sheet-unread"; intervalSeconds?: number; hashes?: string[]; indexes?: number[]; frames?: VisualFrameInput[] } | undefined,
  base: VisualStyleInput,
): VisualStyle {
  if (row?.blocked === "spacing") {
    const interval = finite(row.intervalSeconds) && row.intervalSeconds > VISUAL_STYLE.maxIntervalSeconds ? row.intervalSeconds : VISUAL_STYLE.maxIntervalSeconds + 1;
    return buildVisualStyle({ ...base, intervalSeconds: interval });
  }
  if (row?.blocked !== undefined) return unmeasuredVisual(sentenceForBlock(row.blocked), base);
  if (!row) return buildVisualStyle(base);
  return buildVisualStyle({
    ...base,
    ...(row.intervalSeconds !== undefined ? { intervalSeconds: row.intervalSeconds } : {}),
    ...(row.hashes !== undefined ? { hashes: row.hashes } : {}),
    ...(row.indexes !== undefined ? { indexes: row.indexes } : {}),
    ...(row.frames !== undefined ? { frames: row.frames } : {}),
  });
}

/** One video's visual style. The same input returns the same JSON. */
export function buildVisualStyle(input: VisualStyleInput): VisualStyle {
  const interval = positive(input.intervalSeconds);
  const hashes = Array.isArray(input.hashes) && input.hashes.every((hash) => typeof hash === "string") ? input.hashes : undefined;
  if (interval !== undefined && interval > VISUAL_STYLE.maxIntervalSeconds) return blank(input, false, [SPACING]);
  if (interval === undefined || hashes === undefined || hashes.length === 0) return blank(input, false, [NO_STORYBOARD]);
  const kept = keptFrames(hashes, interval, input.indexes);
  if (gapTooWide(kept)) return blank(input, false, [SPACING]);

  const duration = positive(input.durationSeconds);
  const measures = frameMap(input.frames);
  const sections = spans(input.beats, duration).map((span) => sectionOf(span.name, kept, span, measures));
  const rows = labelledRows(input.labels, hashes.length);
  const footage = rows.size === 0 ? [] : countLabels(rows, FOOTAGE, (row) => row.footage);
  const framing = rows.size === 0 ? [] : countLabels(rows, FRAMING, (row) => row.framing);
  const textRole = rows.size === 0 ? [] : countLabels(rows, TEXT_ROLE, (row) => row.textRole);
  const numbers: Record<string, number> = {};
  for (const section of sections) {
    if (section.pace) numbers[`pictureChangesPerMinute:${section.name}`] = section.pace.perMinute;
    if (section.largeText && section.largeText.of > 0) numbers[`largeTextShare:${section.name}`] = section.largeText.count / section.largeText.of;
    if (section.brightness !== undefined) numbers[`brightness:${section.name}`] = section.brightness;
    if (section.contrast !== undefined) numbers[`contrast:${section.name}`] = section.contrast;
    if (section.nearBlack && section.nearBlack.of > 0) numbers[`nearBlackShare:${section.name}`] = section.nearBlack.count / section.nearBlack.of;
  }
  const videoId = present(input.videoId);
  const channelId = present(input.channelId);
  const others = (input.priors ?? []).filter((prior) => prior.videoId !== videoId && prior.numbers && typeof prior.numbers === "object" && !Array.isArray(prior.numbers));
  let compare: string | undefined;
  let medians: Record<string, number> | undefined;
  if (!channelId) compare = NO_CHANNEL;
  else if (others.length < VIDEO_TEARDOWN.minCompared) compare = FEW_VIDEOS;
  else medians = mediansOf(numbers, others);
  const judgment: string[] = [];
  if (footage.length === 0) judgment.push(NO_LABELS_FOOTAGE);
  if (framing.length === 0) judgment.push(NO_LABELS_FRAMING);
  if (textRole.length === 0) judgment.push(NO_LABELS_TEXT);
  const hueFrames = kept.flatMap((frame) => {
    const item = measures.get(frame.position);
    return item ? [item] : [];
  });
  const hue = dominantNames(hueFrames, 1)[0];
  return {
    ...(videoId !== undefined ? { videoId } : {}),
    ...(present(input.title) !== undefined ? { title: present(input.title) } : {}),
    ...(channelId !== undefined ? { channelId } : {}),
    measured: true,
    sections,
    footage,
    framing,
    textRole,
    footageLabels: footage.map((item) => item.label),
    framingLabels: framing.map((item) => item.label),
    textRoleLabels: textRole.map((item) => item.label),
    ...(hue !== undefined ? { dominantHue: hue } : {}),
    numbers,
    ...(medians !== undefined ? { medians } : {}),
    notMeasured: [...judgment, ...(compare !== undefined ? [compare] : [])],
  };
}

function medianSuffix(medians: Record<string, number> | undefined, key: string): string {
  const value = medians?.[key];
  return value === undefined ? "" : ` (median ${shown(value)})`;
}

function renderSection(section: VisualSection, medians: Record<string, number> | undefined): string[] {
  const lines = [`### ${displayLabel(section.name)}`, ""];
  if (section.pace) lines.push(`${shown(section.pace.perMinute)} picture changes per minute, estimated from preview frames, a lower bound${medianSuffix(medians, `pictureChangesPerMinute:${section.name}`)}`, "");
  if (section.paceNote) lines.push(section.paceNote, "");
  if (section.largeText) lines.push(`${section.largeText.count} of ${section.largeText.of} frames with large text (estimated), measured${medianSuffix(medians, `largeTextShare:${section.name}`)}`, "");
  if (section.largeTextNote) lines.push(section.largeTextNote, "");
  if (section.colourNote) lines.push(section.colourNote, "");
  else if (section.brightness !== undefined || section.contrast !== undefined || section.hues || section.nearBlack) {
    const parts: string[] = [];
    if (section.brightness !== undefined) parts.push(`brightness ${shown(section.brightness)}${medianSuffix(medians, `brightness:${section.name}`)}`);
    if (section.contrast !== undefined) parts.push(`contrast ${shown(section.contrast)}${medianSuffix(medians, `contrast:${section.name}`)}`);
    if (parts.length > 0) lines.push(`${parts.join(", ")}, measured`, "");
    if (section.hues && section.hues.length > 0) lines.push(`Dominant colours: ${section.hues.join(", ")}`, "");
    if (section.nearBlack) lines.push(`Near-black frames: ${section.nearBlack.count} of ${section.nearBlack.of}${medianSuffix(medians, `nearBlackShare:${section.name}`)}`, "");
  }
  return lines;
}

function renderCount(item: VisualCount): string {
  return `${item.display}${lookSuffix(item.label)}, ${item.count} of ${item.of} of the frames labelled (judgment)`;
}

/** Markdown for the Visual style section. It holds numbers and labels, never a picture. */
export function renderVisualMarkdown(visual: VisualStyle): string {
  const lines = ["## Visual style", ""];
  if (!visual.measured) {
    for (const line of visual.notMeasured) lines.push(line, "");
    return `${lines.join("\n")}\n`;
  }
  for (const section of visual.sections) lines.push(...renderSection(section, visual.medians));
  if (visual.footage.length > 0) {
    lines.push("Footage type (judgment)", "");
    for (const item of visual.footage) lines.push(renderCount(item), "");
  }
  if (visual.framing.length > 0) {
    lines.push("Framing (judgment)", "");
    for (const item of visual.framing) lines.push(renderCount(item), "");
  }
  if (visual.textRole.length > 0) {
    lines.push("What the text does (judgment)", "");
    for (const item of visual.textRole) lines.push(renderCount(item), "");
  }
  for (const line of visual.notMeasured) lines.push(line, "");
  return `${lines.join("\n")}\n`;
}

function slug(label: string): string {
  const text = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return text === "" ? "label" : text;
}

function evidenceOf(videos: readonly VisualLineVideo[]): { videoId: string; title: string }[] {
  return videos.map((video) => ({ videoId: video.videoId, title: video.title }));
}

function keepLine(id: string, label: string, display: string, videos: readonly VisualLineVideo[], of: number): VisualBreakdownLine | undefined {
  const level = levelOf(videos.length, of);
  if (!level) return undefined;
  return {
    id,
    part: "keep",
    text: `${display}${lookSuffix(label)}, seen in ${videos.length} of ${of} videos${recurrenceMark(level)}`,
    seen: videos.length,
    of,
    kind: "judgment",
    evidence: evidenceOf(videos),
    quotes: [],
    recurrence: level,
    ...(BREAKDOWN_LINES.provisional ? { provisional: true as const } : {}),
  };
}

function changeLine(id: string, display: string, pattern: string, videos: readonly VisualLineVideo[], of: number, kind: "measured" | "judgment"): VisualBreakdownLine | undefined {
  if (!meets(videos.length, of, BREAKDOWN_LINES.recurrenceLow)) return undefined;
  return {
    id,
    part: "change",
    text: `${display}, seen in ${videos.length} of ${of} videos.`,
    seen: videos.length,
    of,
    kind,
    evidence: evidenceOf(videos),
    quotes: [],
    policy: { sections: ["Generic or Repetitive Content"], evidenceLevel: "creators' reports" },
  };
}

function videosWith(measured: readonly VisualLineVideo[], has: (style: VisualStyle) => boolean): VisualLineVideo[] {
  return measured.filter((video) => video.style !== undefined && has(video.style));
}

/** Keep and change lines for the selected videos, in that order. Title lines are not touched. */
export function buildVisualLines(input: { videos: readonly VisualLineVideo[]; minMeasured?: number }): VisualLines {
  const videos = input.videos;
  const floor = input.minMeasured ?? VISUAL_STYLE.minMeasured;
  const measured = videos.filter((video) => video.style?.measured === true);
  if (measured.length < floor) {
    const notMeasured = [`Not measured: visual style. Storyboards for ${measured.length} of ${videos.length} selected videos. ${floor} needed.`];
    const missing = videos.filter((video) => video.style?.measured !== true);
    const noPreview = missing.filter((video) => (video.style?.notMeasured[0] ?? NO_STORYBOARD) === NO_STORYBOARD).length;
    if (noPreview > 0) notMeasured.push(previewMissingLine(noPreview, videos.length));
    const other = new Map<string, number>();
    for (const video of missing) {
      const status = video.style?.notMeasured[0] ?? NO_STORYBOARD;
      if (status === NO_STORYBOARD) continue;
      other.set(status, (other.get(status) ?? 0) + 1);
    }
    for (const [reason, count] of other) notMeasured.push(`${reason} ${count} of ${videos.length} videos.`);
    return { measured: measured.length, selected: videos.length, keep: [], change: [], notMeasured };
  }
  const of = measured.length;
  const keep: VisualBreakdownLine[] = [];
  const change: VisualBreakdownLine[] = [];
  for (const label of FOOTAGE) {
    const hits = videosWith(measured, (style) => style.footageLabels.includes(label));
    const line = keepLine(`visual-keep-footage-${slug(label)}`, label, footageKeepDisplay(label), hits, of);
    if (line) keep.push(line);
  }
  for (const label of FRAMING) {
    const hits = videosWith(measured, (style) => style.framingLabels.includes(label));
    const kept = keepLine(`visual-keep-framing-${slug(label)}`, label, framingKeepDisplay(label), hits, of);
    if (kept) keep.push(kept);
    const changed = changeLine(`visual-change-framing-${slug(label)}`, framingChangeDisplay(label), framingChangeDisplay(label).toLowerCase(), hits, of, "judgment");
    if (changed) change.push(changed);
  }
  for (const label of TEXT_ROLE) {
    const hits = videosWith(measured, (style) => style.textRoleLabels.includes(label));
    const line = keepLine(`visual-keep-text-${slug(label)}`, label, textKeepDisplay(label), hits, of);
    if (line) keep.push(line);
  }
  const hues = new Map<string, VisualLineVideo[]>();
  for (const video of measured) {
    const hue = video.style?.dominantHue;
    if (hue === undefined) continue;
    const list = hues.get(hue) ?? [];
    list.push(video);
    hues.set(hue, list);
  }
  for (const [hue, hits] of [...hues.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const line = changeLine(`visual-change-hue-${slug(hue)}`, hueChangeDisplay(hue), hueChangePattern(hue), hits, of, "measured");
    if (line) change.push(line);
  }
  return { measured: of, selected: videos.length, keep, change, notMeasured: [] };
}

export const VISUAL_SECTIONS = SECTION_NAMES;
