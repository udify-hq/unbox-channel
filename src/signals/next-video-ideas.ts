/**
 * Next video ideas (R7). Spec: design/specs/2026-12-09-next-video-ideas.md, decisions 1A–7A.
 * Teardown, breakdown, hook names and optional sentences in. No network, no clock, no model.
 * A caller sentence is judgment. When none is given, code writes the direction from the measured idea.
 * A sentence that fails is left off.
 */

import { BREAKDOWN_LINES, REPORT, TOPICS } from "../config.ts";
import { ratioShown } from "../stats.ts";
import type { ChannelTeardown } from "../teardown.ts";
import { catchphraseMoreNote, type BreakdownKind, type BreakdownLine, type BreakdownResult } from "./breakdown.ts";
import type { TopicGroup } from "./topics.ts";
import type { TraitResult } from "./top-vs-rest.ts";

const TITLE_ANGLE_IDS = new Set(["words-short", "words-long", "number", "question", "you", "caps-word", "brackets", "colon-or-dash"]);
const FILL_IN = ["[…]", "[number]", "[name]", "[-ing word]", "___"] as const;
const HINT = "More channels, or the same breakdown with --more 10, would add evidence.";

/** Shown instead of the CLI hint when the report is rendered for the extension. */
export const EXTENSION_NO_IDEA = "Not enough to suggest a topic yet. Compare 2–4 channels in this niche to find what they share.";
export const EXTENSION_NO_IDEA_VI = "Chưa đủ dữ liệu để gợi ý chủ đề. Hãy so 2–4 kênh cùng chủ đề để thấy điểm chung.";

export type NextVideoPoint = { type: "top-vs-rest"; traitId: string } | { type: "keep"; lineId: string } | { type: "video-note"; videoId: string } | { type: "viewer-question"; itemId: string };

export interface NextVideoIdea {
  id: string;
  kind: "topic" | "title" | "hook" | "keep";
  evidenceKind: BreakdownKind;
  pointsTo: NextVideoPoint[];
  lines: string[];
  evidence: { videoId: string; title: string }[];
  standApart: { change: string[]; notToCopy: string[] };
  sentence?: string;
}

export interface NextVideoIdeas {
  ideas: NextVideoIdea[];
  empty?: string;
}

export interface NextVideoIdeasInput {
  /** Keep-flag names the caller marked with hook: true. A name matches the keep line `keep:<name>`. */
  hookFlags?: readonly string[];
  /** Optional direction sentences, keyed by idea id. The command passes none. */
  sentences?: Readonly<Record<string, string>>;
}

interface Candidate {
  id: string;
  kind: "topic" | "title" | "hook" | "keep";
  evidenceKind: BreakdownKind;
  pointsTo: NextVideoPoint[];
  lines: string[];
  evidence: { videoId: string; title: string }[];
}

/** Unrounded N/M against a config cut. The same comparison the breakdown uses, so 64/100 stays below medium. */
function meets(seen: number, of: number, cut: number): boolean {
  if (of <= 0 || !Number.isFinite(cut)) return false;
  const points = Math.round(cut * 100);
  return seen * 100 >= of * points;
}

function levelOf(seen: number, of: number): "high" | "medium" | "low" | undefined {
  if (meets(seen, of, BREAKDOWN_LINES.recurrenceHigh)) return "high";
  if (meets(seen, of, BREAKDOWN_LINES.recurrenceMedium)) return "medium";
  if (meets(seen, of, BREAKDOWN_LINES.recurrenceLow)) return "low";
  return undefined;
}

function rank(level: "high" | "medium"): number {
  switch (level) {
    case "high":
      return 0;
    case "medium":
      return 1;
    default: {
      const never: never = level;
      return never;
    }
  }
}

function norm(value: string): string {
  return value.trim().toLowerCase();
}

function uniqueEvidence(rows: readonly { videoId: string; title: string }[]): { videoId: string; title: string }[] {
  const seen = new Set<string>();
  const out: { videoId: string; title: string }[] = [];
  for (const row of rows) {
    if (row.videoId === "" || seen.has(row.videoId)) continue;
    seen.add(row.videoId);
    out.push(row);
  }
  return out;
}

function unique(ids: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

function titleMap(teardown: ChannelTeardown, breakdown: BreakdownResult): Map<string, string> {
  const titles = new Map<string, string>();
  const put = (id: string, title: string | undefined) => {
    const text = title?.trim() ?? "";
    if (id === "" || text === "" || titles.has(id)) return;
    titles.set(id, text);
  };
  for (const video of teardown.longVideos) put(video.id, video.title);
  for (const video of teardown.usualLevel.videos) put(video.id, video.title);
  for (const video of teardown.newest) put(video.id, video.title);
  for (const video of teardown.mostViewed) put(video.id, video.title);
  for (const row of breakdown.longFormTitles) put(row.videoId, row.title);
  for (const row of breakdown.videos) put(row.videoId, row.title);
  for (const line of [...breakdown.keep, ...breakdown.change, ...breakdown.notToCopy]) {
    for (const item of line.evidence) put(item.videoId, item.title);
  }
  return titles;
}

function longFormTitles(teardown: ChannelTeardown, breakdown: BreakdownResult): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (title: string) => {
    const text = title.trim();
    const key = norm(text);
    if (key === "" || seen.has(key)) return;
    seen.add(key);
    out.push(text);
  };
  for (const row of breakdown.longFormTitles) add(row.title);
  for (const video of teardown.longVideos) add(video.title);
  return out;
}

function equalsTitle(text: string, titles: readonly string[]): boolean {
  const key = norm(text);
  if (key === "") return false;
  return titles.some((title) => norm(title) === key);
}

function evidenceFor(ids: readonly string[], titles: ReadonlyMap<string, string>): { videoId: string; title: string }[] {
  const out: { videoId: string; title: string }[] = [];
  for (const videoId of unique(ids)) {
    const title = titles.get(videoId);
    if (title === undefined) continue;
    out.push({ videoId, title });
  }
  return out;
}

function comparisonLine(item: TraitResult): string {
  const judgment = item.judgment ? " · judgment" : "";
  return `${item.label}: ${item.top[0]} of ${item.top[1]} top videos vs ${item.rest[0]} of ${item.rest[1]} others · more common among top videos (provisional)${judgment}.`;
}

function quoted(text: string, pattern: RegExp): string | undefined {
  const match = pattern.exec(text);
  const found = match?.[1]?.trim();
  return found ? found : undefined;
}

function changeKeys(line: BreakdownLine): string[] {
  if (line.id === "title-frame") {
    const pattern = quoted(line.text, /^Title frame "([\s\S]*)", seen in /);
    return pattern ? [pattern] : [];
  }
  if (line.id === "thumbnail-family") return ["thumbnail family"];
  if (line.id.startsWith("script-skeleton-")) {
    const label = quoted(line.text, /^Script skeleton "([\s\S]*)", seen in /);
    return label ? [label] : [];
  }
  if (line.id.startsWith("premise-")) {
    const label = quoted(line.text, /^Emotional premise "([\s\S]*)", seen in /);
    return label ? [label] : [];
  }
  if (line.id.startsWith("visual-change-framing-") || line.id.startsWith("visual-change-hue-")) {
    const keys: string[] = [];
    const head = line.text.split(", seen in ")[0]?.trim();
    if (head) keys.push(head);
    const like = /look like (.+)\.$/.exec(line.text)?.[1]?.trim();
    if (like) keys.push(like);
    return keys;
  }
  return [];
}

function notToCopyKeys(line: BreakdownLine): string[] {
  if (line.id.startsWith("signature-")) {
    const head = line.text.split(", seen in ")[0]?.trim();
    return head ? [head] : [];
  }
  if (line.id.startsWith("layout-")) {
    const label = quoted(line.text, /^Layout "([\s\S]*)", seen in /);
    return label ? [label] : [];
  }
  return [];
}

function avoidKeys(breakdown: BreakdownResult): Set<string> {
  const keys = new Set<string>();
  for (const line of breakdown.change) for (const key of changeKeys(line)) if (norm(key) !== "") keys.add(norm(key));
  for (const line of breakdown.notToCopy) for (const key of notToCopyKeys(line)) if (norm(key) !== "") keys.add(norm(key));
  return keys;
}

function clashes(keys: readonly string[], avoid: ReadonlySet<string>): boolean {
  return keys.some((key) => {
    const text = norm(key);
    return text !== "" && avoid.has(text);
  });
}

function keepLabel(line: BreakdownLine): string | undefined {
  if (!line.id.startsWith("keep:") && !line.id.startsWith("visual-keep-")) return undefined;
  const head = line.text.split(", seen in ")[0]?.trim();
  return head ? head : undefined;
}

function acceptedSentence(raw: string | undefined, titles: readonly string[]): string | undefined {
  if (raw === undefined || /\r|\n/.test(raw)) return undefined;
  const sentence = raw.trim();
  if (sentence === "") return undefined;
  const lower = sentence.toLowerCase();
  if (lower.includes("this will get views") || lower.includes("viral score")) return undefined;
  if (FILL_IN.some((token) => sentence.includes(token))) return undefined;
  for (const title of titles) {
    const text = title.trim();
    if (text === "") continue;
    const folded = text.toLowerCase();
    if (lower === folded) return undefined;
    if (text.split(/\s+/).filter((word) => word !== "").length >= 3 && lower.includes(folded)) return undefined;
  }
  return sentence;
}

function ratiosOf(group: TopicGroup, teardown: ChannelTeardown): number[] {
  const byId = new Map(teardown.usualLevel.videos.map((video) => [video.id, video.ratio]));
  const ratios: number[] = [];
  for (const id of group.videos) {
    const ratio = byId.get(id);
    if (ratio !== undefined && Number.isFinite(ratio)) ratios.push(ratio);
  }
  return ratios;
}

function topicLines(group: TopicGroup, item: TraitResult, ratios: readonly number[]): string[] {
  const keywords = group.keywords.join(" · ");
  const lines: string[] = [];
  if (group.medianRatio !== undefined && Number.isFinite(group.medianRatio)) {
    const ratio = `${ratioShown(group.medianRatio).toFixed(1)}×`;
    const count = group.withRatio === group.videos.length ? "" : ` (${group.withRatio} with a ratio)`;
    lines.push(`Group '${keywords}': ${group.videos.length} videos, median ${ratio} the usual level${count}. Unbox estimate · not YouTube data.`);
  }
  if (ratios.length >= TOPICS.minRatios) {
    const above = ratios.filter((ratio) => ratio > 1).length;
    lines.push(`Videos on ${keywords} sit above this channel's usual level more often (${above} of ${ratios.length}). Unbox estimate · not YouTube data.`);
  }
  lines.push(comparisonLine(item));
  return lines;
}

function byTrait(left: TraitResult, right: TraitResult): number {
  if (left.differencePoints !== right.differencePoints) return right.differencePoints - left.differencePoints;
  if (left.p !== right.p) return left.p - right.p;
  return left.id.localeCompare(right.id);
}

function byKeep(left: BreakdownLine, right: BreakdownLine): number {
  const leftLevel = levelOf(left.seen, left.of);
  const rightLevel = levelOf(right.seen, right.of);
  const leftRank = leftLevel === "high" || leftLevel === "medium" ? rank(leftLevel) : 2;
  const rightRank = rightLevel === "high" || rightLevel === "medium" ? rank(rightLevel) : 2;
  if (leftRank !== rightRank) return leftRank - rightRank;
  const leftRatio = left.of > 0 ? left.seen / left.of : 0;
  const rightRatio = right.of > 0 ? right.seen / right.of : 0;
  if (leftRatio !== rightRatio) return rightRatio - leftRatio;
  return left.id.localeCompare(right.id);
}

function emptyText(teardown: ChannelTeardown): string {
  if (!teardown.topVsRest.measured) {
    const reason = (teardown.topVsRest.notMeasured ?? "").trim().replace(/^(?:Not measured:\s*)(?=Not measured:)/i, "");
    const middle = reason === "" ? "" : reason.endsWith(".") ? reason : `${reason}.`;
    return ["No idea with enough evidence.", middle, HINT].filter((part) => part !== "").join(" ");
  }
  return `No idea with enough evidence. No topic or title trait is more common among top videos, and no keep line has recurrence medium or high. ${HINT}`;
}

function keepCandidate(line: BreakdownLine, kind: "hook" | "keep", titles: ReadonlyMap<string, string>, publicTitles: readonly string[], avoid: ReadonlySet<string>): Candidate | undefined {
  const level = levelOf(line.seen, line.of);
  if (level !== "high" && level !== "medium") return undefined;
  const ids = unique(line.evidence.map((item) => item.videoId));
  if (ids.length < 2) return undefined;
  const label = keepLabel(line);
  if (label !== undefined && equalsTitle(label, publicTitles)) return undefined;
  if (label !== undefined && clashes([label], avoid)) return undefined;
  return {
    id: kind === "hook" ? `hook:${line.id}` : `keep:${line.id}`,
    kind,
    evidenceKind: line.kind,
    pointsTo: [{ type: "keep", lineId: line.id }],
    lines: [line.text],
    evidence: evidenceFor(ids, titles),
  };
}

/** Directions from the per-video lines of a channel with 1 or 2 long-form videos. They do not copy a title. */
function ultraIdeas(teardown: ChannelTeardown, breakdown: BreakdownResult): NextVideoIdeas {
  const selected = breakdown.order.length > 0 ? new Set(breakdown.order) : undefined;
  const notes = (teardown.videoNotes ?? []).filter((note) => selected === undefined || selected.has(note.id));
  const evidence = notes.map((note) => ({ videoId: note.id, title: note.title }));
  const point = notes[0] ? [{ type: "video-note" as const, videoId: notes[0].id }] : [];
  const standApart = { change: [] as string[], notToCopy: [] as string[] };
  const ideas: NextVideoIdea[] = [
    {
      id: "ultra:topic",
      kind: "topic",
      evidenceKind: "measured",
      pointsTo: point,
      lines: ["A next video can stay with the topic words already in these titles, and use a new example."],
      evidence,
      standApart,
    },
    {
      id: "ultra:title",
      kind: "title",
      evidenceKind: "measured",
      pointsTo: point,
      lines: ["A next title can keep a similar word count, and ask a question or add a number only when that fits the video."],
      evidence,
      standApart,
    },
    {
      id: "ultra:hook",
      kind: "hook",
      evidenceKind: "measured",
      pointsTo: point,
      lines: ["A next opening can say the point in the first 30 seconds, in the channel's own words."],
      evidence,
      standApart,
    },
  ];
  return { ideas };
}

/** A recurring viewer question becomes the first direction. It does not copy a title. */
function questionIdea(teardown: ChannelTeardown): NextVideoIdea | undefined {
  const item = teardown.viewerInsights?.measured ? teardown.viewerInsights.questions[0] : undefined;
  if (!item) return undefined;
  return {
    id: `viewer-question:${item.id}`,
    kind: "topic",
    evidenceKind: "measured",
    pointsTo: [{ type: "viewer-question", itemId: item.id }],
    lines: [`A next video can answer a viewer question about ${item.label} (${item.comments} comments).`],
    evidence: uniqueEvidence(item.excerpts.map((excerpt) => ({ videoId: excerpt.videoId, title: excerpt.title }))),
    standApart: { change: [], notToCopy: [] },
  };
}

function withQuestionIdea(teardown: ChannelTeardown, result: NextVideoIdeas): NextVideoIdeas {
  const idea = questionIdea(teardown);
  if (!idea) return result;
  return { ideas: [idea, ...result.ideas].slice(0, 3) };
}

/** Up to 3 directions from lines the report already measured. The same inputs give the same JSON. */
export function buildNextVideoIdeas(teardown: ChannelTeardown, breakdown: BreakdownResult, input: NextVideoIdeasInput): NextVideoIdeas {
  if (teardown.tier === "ultra") return withQuestionIdea(teardown, ultraIdeas(teardown, breakdown));
  const titles = titleMap(teardown, breakdown);
  const publicTitles = longFormTitles(teardown, breakdown);
  const avoid = avoidKeys(breakdown);
  const hooks = new Set(input.hookFlags ?? []);
  const groups = new Map(teardown.topics.groups.map((group) => [`topic:${group.id}`, group]));

  const topicPairs: { candidate: Candidate; trait: TraitResult }[] = [];
  const anglePairs: { candidate: Candidate; trait: TraitResult }[] = [];
  for (const item of teardown.topVsRest.traits) {
    if (!item.reported || item.id.startsWith("frame:")) continue;
    const ids = unique(item.evidence);
    if (ids.length < 2) continue;
    if (item.id.startsWith("topic:")) {
      const group = groups.get(item.id);
      if (!group || group.videos.length < TOPICS.minVideos) continue;
      const keywords = group.keywords.join(" · ");
      const keys = [keywords, ...group.keywords];
      if (equalsTitle(keywords, publicTitles) || clashes(keys, avoid)) continue;
      topicPairs.push({
        trait: item,
        candidate: {
          id: item.id,
          kind: "topic",
          evidenceKind: "measured",
          pointsTo: [{ type: "top-vs-rest", traitId: item.id }],
          lines: topicLines(group, item, ratiosOf(group, teardown)),
          evidence: evidenceFor(ids, titles),
        },
      });
      continue;
    }
    if (!TITLE_ANGLE_IDS.has(item.id)) continue;
    const points: NextVideoPoint[] = [{ type: "top-vs-rest", traitId: item.id }];
    if (item.id === "you" && breakdown.keep.some((line) => line.id === "title-you")) points.push({ type: "keep", lineId: "title-you" });
    anglePairs.push({
      trait: item,
      candidate: {
        id: `title:${item.id}`,
        kind: "title",
        evidenceKind: "measured",
        pointsTo: points,
        lines: [comparisonLine(item)],
        evidence: evidenceFor(ids, titles),
      },
    });
  }

  const topics = topicPairs.sort((left, right) => byTrait(left.trait, right.trait)).map((item) => item.candidate);
  const angles = anglePairs.sort((left, right) => byTrait(left.trait, right.trait)).map((item) => item.candidate);

  const keepLines = [...breakdown.keep].sort(byKeep);
  const hookLines: Candidate[] = [];
  const fallbackLines: Candidate[] = [];
  for (const line of keepLines) {
    const name = line.id.startsWith("keep:") ? line.id.slice("keep:".length) : undefined;
    const hook = name !== undefined && hooks.has(name) ? keepCandidate(line, "hook", titles, publicTitles, avoid) : undefined;
    if (hook) hookLines.push(hook);
    const fallback = keepCandidate(line, "keep", titles, publicTitles, avoid);
    if (fallback) fallbackLines.push(fallback);
  }

  const picked: Candidate[] = [];
  if (topics[0]) picked.push(topics[0]);
  if (angles[0]) picked.push(angles[0]);
  if (hookLines[0]) picked.push(hookLines[0]);
  for (const item of [...topics.slice(1), ...angles.slice(1), ...hookLines.slice(1)]) {
    if (picked.length >= 3) break;
    picked.push(item);
  }
  const chosen = picked.slice(0, 3);
  if (chosen.length === 0 && fallbackLines[0]) chosen.push(fallbackLines[0]);

  const standApart = { change: breakdown.change.map((line) => line.id), notToCopy: breakdown.notToCopy.map((line) => line.id) };
  const ideas = chosen.map((item) => {
    const sentence = acceptedSentence(input.sentences?.[item.id], publicTitles);
    const idea: NextVideoIdea = {
      id: item.id,
      kind: item.kind,
      evidenceKind: item.evidenceKind,
      pointsTo: item.pointsTo,
      lines: item.lines,
      evidence: item.evidence,
      standApart: { change: [...standApart.change], notToCopy: [...standApart.notToCopy] },
    };
    if (sentence !== undefined) idea.sentence = sentence;
    return idea;
  });
  if (ideas.length === 0) return withQuestionIdea(teardown, { ideas, empty: emptyText(teardown) });
  return withQuestionIdea(teardown, { ideas });
}

function signatureSentence(breakdown: BreakdownResult): boolean {
  const found = breakdown.notToCopy.some((item) => item.id.startsWith("catchphrase-") || item.id.startsWith("signature-") || item.id.startsWith("layout-"));
  return breakdown.transcriptsNotMeasured === undefined && !found;
}

const IDEA_HEADING = {
  topic: "Topic",
  title: "Title angle",
  hook: "Hook",
  keep: "Keep",
} as const;

function ideaHeading(kind: NextVideoIdea["kind"]): string {
  switch (kind) {
    case "topic":
    case "title":
    case "hook":
    case "keep":
      return IDEA_HEADING[kind];
    default: {
      const never: never = kind;
      return never;
    }
  }
}

/** The fact a written direction rests on. Left out where the idea's own line is printed just above it. */
function writtenDirection(idea: NextVideoIdea, withFact: boolean): string {
  const fact = (idea.lines[0] ?? "a pattern already measured on this channel").replace(/\.$/, "");
  const tail = withFact ? ` ${fact}.` : "";
  switch (idea.kind) {
    case "topic":
      return `Direction: a video on the topic already linked to the stronger videos.${tail}`;
    case "title":
      return `Direction: a title that uses the angle already linked to the stronger videos.${tail}`;
    case "hook":
      return `Direction: open with the pattern already seen in the stronger videos.${tail}`;
    case "keep":
      return `Direction: use the pattern already seen in the stronger videos.${tail}`;
    default: {
      const never: never = idea.kind;
      return never;
    }
  }
}

/**
 * The direction line. A missing caller sentence is written from the measured idea.
 * `withFact` false leaves out the idea's first line, for a list that already printed it as a bullet.
 */
export function nextVideoDirectionLine(sentence: string | undefined, idea?: NextVideoIdea, withFact = true): string {
  if (sentence === undefined) return idea ? writtenDirection(idea, withFact) : "Direction: a pattern already measured on this channel.";
  const text = sentence.endsWith(".") ? sentence : `${sentence}.`;
  return `Direction (judgment): ${text}`;
}


/** Evidence titles for one line: the first REPORT.maxEvidence, then "and N more". */
export function evidenceList(evidence: readonly { videoId: string; title: string }[], lang: "en" | "vi" = "en"): string {
  const unique = uniqueEvidence([...evidence]);
  const shown = unique.slice(0, REPORT.maxEvidence).map((item) => `"${item.title}" (${item.videoId})`).join("; ");
  const more = unique.length - REPORT.maxEvidence;
  if (more <= 0) return shown;
  return lang === "vi" ? `${shown}; và ${more} video khác` : `${shown}; and ${more} more`;
}

/** Up to 3 supporting bullets. Evidence takes the last slot when the idea has any. */
export function ideaSupportBullets(idea: NextVideoIdea): string[] {
  const room = idea.evidence.length > 0 ? 2 : 3;
  const bullets = idea.lines.slice(0, room).map((line) => `- ${line}`);
  if (idea.evidence.length > 0) {
    bullets.push(`- Evidence: ${evidenceList(idea.evidence)}.`);
  }
  return bullets.slice(0, 3);
}

/** Markdown for the section. Printed after the channel playbook. */
export function renderNextVideoIdeas(result: NextVideoIdeas, breakdown: BreakdownResult): string {
  const lines = ["## Next video ideas", "", "Ideas come from what this channel already does. They are directions, not titles.", ""];
  if (result.ideas.length === 0) {
    lines.push(result.empty ?? "No idea with enough evidence.", "");
    if (breakdown.catchphrasesLeftOut !== undefined) lines.push(catchphraseMoreNote(breakdown.catchphrasesLeftOut), "");
    return `${lines.join("\n")}\n`;
  }
  for (const idea of result.ideas) {
    lines.push(`### ${ideaHeading(idea.kind)}`, "");
    for (const bullet of ideaSupportBullets(idea)) lines.push(bullet);
    if (ideaSupportBullets(idea).length > 0) lines.push("");
    lines.push(nextVideoDirectionLine(idea.sentence, idea, idea.lines.length === 0), "");
  }
  if (signatureSentence(breakdown)) lines.push("No signature element found.", "");
  if (breakdown.catchphrasesLeftOut !== undefined) lines.push(catchphraseMoreNote(breakdown.catchphrasesLeftOut), "");
  return `${lines.join("\n")}\n`;
}
