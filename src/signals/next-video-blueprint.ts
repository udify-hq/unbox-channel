import { THUMBNAILS } from "../config.ts";
import { median } from "../stats.ts";
import { clock, type ChannelTeardown } from "../teardown.ts";
import { largeTextVi, visualLineVi } from "../report/wording.ts";
import type { ChannelSnapshot, Video } from "../types.ts";
import type { BreakdownResult } from "./breakdown.ts";
import { TONE_ONLY, thumbnailToneWords } from "./thumbnail-measure.ts";
import { HOOK_MARKS, type HookMark } from "./hook-comparison.ts";
import type { NextVideoIdea, NextVideoIdeas } from "./next-video-ideas.ts";
import { scriptStructureNote } from "./script-structure.ts";
import { splitMainPart } from "./title-text.ts";
import { frameWording, isRequestTopic, viewerExample } from "./viewer-insights.ts";
import { words } from "../text.ts";
import { isShortVideo } from "../shorts.ts";

/**
 * Next Video Blueprint (issue #210).
 * Spec: design/specs/2026-12-19-next-video-blueprint.md.
 * Ideas and already-measured signals in. No network, no clock, no model.
 * A missing measure is left out. A draft title is not a public title already on the channel.
 */

export type BlueprintPromptId = "titles" | "script" | "thumbnail" | "visual";

export interface BlueprintPrompt {
  id: BlueprintPromptId;
  label: { en: string; vi: string };
  text: { en: string; vi: string };
}

export interface BlueprintIdea {
  ideaId: string;
  subject: string;
  titles: string[];
  patternNote: { en: string; vi: string };
  opening?: { en: string; vi: string };
  length?: { en: string; vi: string };
  prompts: BlueprintPrompt[];
}

export interface NextVideoBlueprint {
  ideas: BlueprintIdea[];
}

export interface BlueprintInput {
  teardown: ChannelTeardown;
  ideas: NextVideoIdeas;
  breakdown: BreakdownResult;
  snapshot?: ChannelSnapshot;
  /** Picture changes per minute already measured on selected videos. */
  visualPaces?: readonly number[];
}

const MARKS = HOOK_MARKS;

const MARK_EN: Record<HookMark, string> = {
  question: "ask a question",
  greeting: "greet the viewer",
  intro: "introduce the video",
  throat: "start with a filler phrase",
  promise: "promise what the viewer will see",
  stakes: "name a problem",
  scene: "open on a scene",
  setting: "name a time or a place",
  tension: "open on tension",
};

const MARK_VI: Record<HookMark, string> = {
  question: "đặt một câu hỏi",
  greeting: "chào người xem",
  intro: "giới thiệu video",
  throat: "mở bằng một cụm đệm",
  promise: "hứa điều người xem sẽ thấy",
  stakes: "nêu một vấn đề",
  scene: "mở bằng một cảnh",
  setting: "nêu thời gian hoặc nơi chốn",
  tension: "mở bằng sự căng",
};

const PROMPT_LABEL: Record<BlueprintPromptId, { en: string; vi: string }> = {
  titles: { en: "Title variations", vi: "Biến thể tiêu đề" },
  script: { en: "Script and 30-second hook", vi: "Kịch bản và mở đầu 30 giây" },
  thumbnail: { en: "Thumbnail concept", vi: "Ý tưởng ảnh thu nhỏ" },
  visual: { en: "Visual style and scenes", vi: "Phong cách hình và cảnh" },
};

function norm(value: string): string {
  return value.trim().toLowerCase();
}

function publicTitles(teardown: ChannelTeardown, breakdown: BreakdownResult, snapshot?: ChannelSnapshot): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (title: string | undefined) => {
    const text = title?.trim() ?? "";
    const key = norm(text);
    if (key === "" || seen.has(key)) return;
    seen.add(key);
    out.push(text);
  };
  for (const video of snapshot?.videos ?? []) add(video.title);
  for (const video of teardown.longVideos) add(video.title);
  for (const row of breakdown.longFormTitles ?? []) add(row.title);
  return out;
}

/**
 * A viewer theme as a subject. When a channel topic holds every word of the theme and more ("sperm" and the topic
 * "sperm whale"), the topic's fuller name is the subject, so a draft does not cut a name in half.
 */
export function viewerSubject(label: string, teardown: ChannelTeardown): string {
  const want = words(label).map((word) => word.toLowerCase());
  if (want.length === 0) return label.trim();
  for (const group of teardown.topics.groups) {
    const keys = group.keywords.map((word) => word.toLowerCase());
    if (keys.length <= want.length || !want.every((word) => keys.includes(word))) continue;
    const subject = topicSubject(group, teardown);
    if (subject && words(subject).length > want.length) return subject;
  }
  return label.trim();
}

function subjectOf(idea: NextVideoIdea, teardown: ChannelTeardown, used: ReadonlySet<string> = new Set()): string {
  const question = idea.pointsTo.find((point) => point.type === "viewer-question");
  if (question && question.type === "viewer-question") {
    const item = teardown.viewerInsights.questions.find((entry) => entry.id === question.itemId);
    if (item?.label.trim()) return viewerSubject(item.label, teardown);
  }
  if (idea.id.startsWith("topic:")) {
    const group = teardown.topics.groups.find((entry) => `topic:${entry.id}` === idea.id);
    const subject = group ? topicSubject(group, teardown) : undefined;
    if (subject) return subject;
  }
  for (const group of teardown.topics.groups) {
    const subject = topicSubject(group, teardown);
    if (subject && !used.has(subject)) return subject;
  }
  // No topic group names a subject: a viewer topic that another idea did not take.
  const insights = teardown.viewerInsights;
  if (insights.measured) {
    for (const item of [...insights.questions, ...insights.requests.filter(isRequestTopic)]) {
      if (!used.has(item.label)) return item.label;
    }
  }
  return NO_SUBJECT;
}

/** When no measured topic is left. A frame is not filled with it. */
const NO_SUBJECT = "this topic";

/**
 * A topic group's keywords as a subject, without a measured title frame's wording ("meet" in "why you'd never
 * want to meet a […]"): those words are the frame, not what a video is about. Undefined when nothing else is left.
 */
export function topicSubject(group: readonly string[] | { keywords: readonly string[]; phrase?: string }, teardown: ChannelTeardown): string | undefined {
  const keywords = Array.isArray(group) ? group : (group as { keywords: readonly string[] }).keywords;
  const phrase = Array.isArray(group) ? undefined : (group as { phrase?: string }).phrase;
  const frameWords = frameWording(teardown.titleForms.frames.map((frame) => frame.pattern));
  // A shared title phrase reads as the creator wrote it. It is used only when no frame word is in it.
  if (phrase && !words(phrase).some((word) => frameWords.has(word.toLowerCase()))) return phrase;
  const kept = keywords.filter((word) => !frameWords.has(word.toLowerCase()));
  return kept.length > 0 ? kept.join(" ") : undefined;
}

/** A topic group's name in a sentence: the shared title phrase when there is one, else its keywords. */
export function topicName(group: { keywords: readonly string[]; phrase?: string }): string {
  return group.phrase ?? group.keywords.join(" ");
}

/** Placeholder numbers that fill a measured `[number]` slot. They are not a measured count. */
export const FRAME_PLACEHOLDER = {
  drafts: ["11", "15", "17"] as const,
  launch: "21",
};

const SLOT = /^\[(?:…|name|number|-ing word)\]$/;
const WIDE_SLOT = new Set(["[…]", "[name]"]);

interface FrameSegment {
  token: string;
  words: string[];
}

/** One title split along a frame's tokens, or undefined when the title does not follow that frame. */
export function alignFrame(pattern: string, title: string): FrameSegment[] | undefined {
  const tokens = pattern.match(/\[[^\]]*\]|\S+/g) ?? [];
  const titleWords = words(splitMainPart(title));
  const out: FrameSegment[] = [];
  let j = 0;
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    if (!SLOT.test(token)) {
      if (titleWords[j]?.toLowerCase() !== token) return undefined;
      out.push({ token, words: [titleWords[j]!] });
      j += 1;
      continue;
    }
    if (!WIDE_SLOT.has(token)) {
      if (j >= titleWords.length) return undefined;
      out.push({ token, words: [titleWords[j]!] });
      j += 1;
      continue;
    }
    const next = tokens[i + 1];
    let end: number;
    if (next === undefined) end = titleWords.length;
    else if (SLOT.test(next)) end = j + 1;
    else {
      end = titleWords.findIndex((word, index) => index > j && word.toLowerCase() === next);
      if (end < 0) return undefined;
    }
    if (end <= j) return undefined;
    out.push({ token, words: titleWords.slice(j, end) });
    j = end;
  }
  return j === titleWords.length ? out : undefined;
}

const titleCase = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);

/**
 * A draft that follows the frame the way a real title on the channel does: every word of that title stays,
 * except the topic slot, which takes the subject, and a [number] slot, which takes a placeholder.
 * The topic slot is the […] or [name] slot whose words change most across the frame's titles (`peers`),
 * then the widest one, then the first. A frame with no topic slot keeps its own words and changes only a [number] slot.
 * Returns undefined when the title does not follow the frame, or the frame has neither slot.
 */
export function draftFromExample(pattern: string, example: string, subject: string, number: string, peers: readonly string[] = []): string | undefined {
  const segments = alignFrame(pattern, example);
  const subjectWords = subject.split(/\s+/).filter(Boolean);
  if (!segments || subjectWords.length === 0) return undefined;
  const aligned = [segments, ...peers.map((peer) => alignFrame(pattern, peer)).filter((item): item is FrameSegment[] => item !== undefined && item.length === segments.length)];
  const variety = (index: number) => new Set(aligned.map((item) => item[index]!.words.join(" ").toLowerCase())).size;
  let topic = -1;
  segments.forEach((segment, index) => {
    if (!WIDE_SLOT.has(segment.token)) return;
    if (topic < 0) {
      topic = index;
      return;
    }
    const best = segments[topic]!;
    const more = variety(index) - variety(topic);
    if (more > 0 || (more === 0 && segment.words.length > best.words.length)) topic = index;
  });
  if (topic < 0) {
    // The frame names its own topic ("[-ing word] the kettle [number]"). Only its number slot can change.
    if (!segments.some((segment) => segment.token === "[number]")) return undefined;
    return segments.flatMap((segment) => (segment.token === "[number]" ? [number] : segment.words)).join(" ");
  }
  // Words that end the frame right after the topic slot ("meet a […] whale") name a kind of thing.
  // A subject fills that slot only when it ends with those words, and then they are not written twice.
  const after = segments.slice(topic + 1).map((segment) => segment.token);
  let fill = subjectWords;
  if (after.length > 0 && !after.some((token) => SLOT.test(token))) {
    const tail = subjectWords.slice(-after.length).map((word) => word.toLowerCase());
    if (subjectWords.length <= after.length || !after.every((word, k) => sameWord(tail[k]!, word) || sameWord(word, tail[k]!))) return undefined;
    fill = subjectWords.slice(0, -after.length);
  }
  const capitalised = segments[topic]!.words.every((word) => /^\p{Lu}/u.test(word));
  const out: string[] = [];
  segments.forEach((segment, index) => {
    if (index === topic) out.push(...fill.map((word) => (capitalised ? titleCase(word) : word)));
    else if (segment.token === "[number]") out.push(number);
    else out.push(...segment.words);
  });
  for (let i = 0; i + 1 < out.length; i++) {
    const article = out[i]!.toLowerCase();
    if (article !== "a" && article !== "an") continue;
    const wanted = /^[aeiou]/i.test(out[i + 1]!) ? "an" : "a";
    out[i] = /^\p{Lu}/u.test(out[i]!) ? titleCase(wanted) : wanted;
  }
  const text = out.join(" ");
  return /\?\s*$/.test(splitMainPart(example)) ? `${text}?` : text;
}

const ARTICLES = new Set(["a", "an", "the"]);
const sameWord = (titleWord: string, subjectWord: string): boolean => titleWord === subjectWord || titleWord === `${subjectWord}s`;

/**
 * A subject a channel title names as a thing: in some title its words follow one another and either begin the title
 * or have "a", "an" or "the" one or two words before them ("a Colossal Squid"); any place in a Vietnamese title counts. A verb such as "survive" or a word
 * that only describes a place ("every prehistoric ocean") does not fill a frame's topic slot.
 */
export function namedAsThing(subject: string, titles: readonly string[]): boolean {
  const want = words(subject).map((word) => word.toLowerCase());
  if (want.length === 0) return false;
  return titles.some((title) => {
    const have = words(splitMainPart(title)).map((word) => word.toLowerCase());
    for (let i = 0; i + want.length <= have.length; i++) {
      if (!want.every((word, k) => sameWord(have[i + k]!, word))) continue;
      // Vietnamese titles have no articles, so any place in a Vietnamese title counts.
      if (i === 0 || VIETNAMESE.test(title) || ARTICLES.has(have[i - 1]!) || (i >= 2 && ARTICLES.has(have[i - 2]!))) return true;
    }
    return false;
  });
}

/** Drafts from the measured frames, each following one real title of that frame. Public titles and repeats are left out. */
export function framedDrafts(teardown: ChannelTeardown, subject: string, numbers: readonly string[], taken: ReadonlySet<string>, limit: number): string[] {
  const titleOf = new Map(teardown.longVideos.map((video) => [video.id, video.title]));
  const out: string[] = [];
  if (!namedAsThing(subject, teardown.longVideos.map((video) => video.title))) return out;
  const seen = new Set(taken);
  teardown.titleForms.frames.forEach((frame) => {
    if (out.length >= limit) return;
    const examples = frame.titles.map((id) => titleOf.get(id)).filter((title): title is string => title !== undefined);
    for (const example of examples) {
      const draft = draftFromExample(frame.pattern, example, subject, numbers[out.length % numbers.length]!, examples);
      if (out.length >= limit) return;
      if (!draft || seen.has(norm(draft))) continue;
      seen.add(norm(draft));
      out.push(draft);
    }
  });
  return out;
}

/** Vietnamese letters with tone or vowel marks. A subject that has one gets Vietnamese title templates. */
const VIETNAMESE = /[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/iu;

/** Most of the channel's long-form titles are written in Vietnamese. */
export function vietnameseChannel(teardown: ChannelTeardown): boolean {
  const titles = teardown.longVideos.map((video) => video.title);
  return titles.length > 0 && titles.filter((title) => VIETNAMESE.test(title)).length * 2 >= titles.length;
}

export function traitTitle(traitId: string | undefined, subject: string, vietnamese = VIETNAMESE.test(subject)): string {
  if (vietnamese) {
    switch (traitId) {
      case "question":
        return `Điều gì thay đổi ở ${subject}?`;
      case "number":
        return `3 điều về ${subject}`;
      case "you":
        return `${subject.charAt(0).toUpperCase() + subject.slice(1)} của bạn`;
      case "brackets":
        return `${subject.charAt(0).toUpperCase() + subject.slice(1)} (nhìn kỹ hơn)`;
      case "colon-or-dash":
        return `${subject.charAt(0).toUpperCase() + subject.slice(1)}: từ bước đầu tiên`;
      default:
        return subject.charAt(0).toUpperCase() + subject.slice(1);
    }
  }
  switch (traitId) {
    case "question":
      return `What changes in ${subject}`;
    case "number":
      return `3 ${subject}`;
    case "you":
      return `Your ${subject}`;
    case "brackets":
      return `${subject} (a closer look)`;
    case "colon-or-dash":
      return `${subject}, from the first step`;
    case "words-short":
    case "words-long":
    case "caps-word":
    case undefined:
      return subject.charAt(0).toUpperCase() + subject.slice(1);
    default:
      return subject.charAt(0).toUpperCase() + subject.slice(1);
  }
}

function distinct(candidate: string, taken: Set<string>, subject: string, vietnamese = VIETNAMESE.test(subject)): string {
  let title = candidate.trim() || subject;
  let n = 2;
  while (taken.has(norm(title))) {
    const closer = vietnamese ? `Nhìn kỹ hơn về ${subject}` : `A closer look at ${subject}`;
    title = n === 2 ? closer : `${closer} (${n})`;
    n += 1;
  }
  taken.add(norm(title));
  return title;
}

function draftTitles(subject: string, teardown: ChannelTeardown, idea: NextVideoIdea, takenPublic: Set<string>): { titles: string[]; patternNote: { en: string; vi: string } } {
  const taken = new Set(takenPublic);
  const frame = teardown.titleForms.frames[0];
  const traitId = idea.pointsTo.find((point) => point.type === "top-vs-rest" && point.traitId)?.type === "top-vs-rest"
    ? idea.pointsTo.find((point) => point.type === "top-vs-rest")?.traitId
    : teardown.titleForms.traits.slice().sort((a, b) => b.seen - a.seen || a.id.localeCompare(b.id))[0]?.id;
  const framed = frame && subject !== NO_SUBJECT ? framedDrafts(teardown, subject, FRAME_PLACEHOLDER.drafts, taken, 3) : [];
  const vi = VIETNAMESE.test(subject) || vietnameseChannel(teardown);
  const first = framed[0] ?? traitTitle(traitId, subject, vi);
  const where = vi ? `${subject.charAt(0).toUpperCase() + subject.slice(1)} bắt đầu từ đâu` : `Where ${subject} starts`;
  const second = framed[1] ?? (vi ? `Nhìn kỹ hơn về ${subject}` : `A closer look at ${subject}`);
  let third = framed[2] ?? where;
  if (norm(third) === norm(first) || norm(third) === norm(second)) third = where;
  const titles = [distinct(first, taken, subject, vi), distinct(second, taken, subject, vi), distinct(third, taken, subject, vi)];
  if (frame) {
    const note = {
      en: `Uses the title pattern seen in ${frame.titles.length} of ${teardown.titleForms.titles} titles: ${frame.pattern}. A number in a draft fills the frame and is a placeholder, not a measured count.`,
      vi: `Dùng mẫu tiêu đề thấy ở ${frame.titles.length} trên ${teardown.titleForms.titles} tiêu đề: ${frame.pattern}. Số trong tiêu đề nháp điền vào mẫu và là chỗ trống, không phải số đã đo.`,
    };
    return { titles, patternNote: note };
  }
  const trait = teardown.titleForms.traits.find((entry) => entry.id === traitId);
  if (trait) {
    return {
      titles,
      patternNote: {
        en: `Uses the title trait seen in ${trait.seen} of ${teardown.titleForms.titles} titles: ${trait.label}`,
        vi: `Dùng đặc điểm tiêu đề thấy ở ${trait.seen} trên ${teardown.titleForms.titles} tiêu đề: ${trait.label}`,
      },
    };
  }
  return {
    titles,
    patternNote: {
      en: "No repeated title pattern was measured. The drafts use this idea's subject.",
      vi: "Chưa đo được mẫu tiêu đề lặp lại. Bản nháp dùng chủ đề của ý này.",
    },
  };
}

function winningMark(teardown: ChannelTeardown): { mark: HookMark; seen: number; of: number } | undefined {
  const comparison = teardown.hookComparison;
  if (!comparison?.measured) return undefined;
  let best: { mark: HookMark; seen: number; of: number } | undefined;
  for (const mark of MARKS) {
    const seen = comparison.marks.top[mark];
    const bottom = comparison.marks.bottom[mark];
    if (seen <= bottom || seen <= 0) continue;
    if (!best || seen > best.seen) best = { mark, seen, of: comparison.top.length };
  }
  return best;
}

function openingOf(teardown: ChannelTeardown): { en: string; vi: string } | undefined {
  const win = winningMark(teardown);
  if (!win) return undefined;
  return {
    en: `Top openings ${MARK_EN[win.mark]} in the first 30 seconds, seen in ${win.seen} of ${win.of}.`,
    vi: `Trong 30 giây đầu, các video đứng đầu ${MARK_VI[win.mark]}, thấy ở ${win.seen} trên ${win.of} video.`,
  };
}

function lengthOf(teardown: ChannelTeardown): { en: string; vi: string } | undefined {
  const range = teardown.length.distribution;
  if (!range) return undefined;
  return {
    en: `Usual length: between ${clock(range.q25)} and ${clock(range.q75)}.`,
    vi: `Độ dài thường gặp: từ ${clock(range.q25)} đến ${clock(range.q75)}.`,
  };
}

function measuredThumbs(snapshot: ChannelSnapshot | undefined): Video[] {
  if (!snapshot) return [];
  return snapshot.videos.filter((video) => {
    if (isShortVideo(video)) return false;
    const thumb = video.thumbnail;
    return !!thumb && typeof thumb.brightness === "number" && typeof thumb.contrast === "number" && typeof thumb.textShare === "number";
  });
}

function thumbnailFacts(teardown: ChannelTeardown, snapshot: ChannelSnapshot | undefined, lang: "en" | "vi"): string[] {
  if (!teardown.thumbnails.measured) return [];
  const videos = measuredThumbs(snapshot);
  if (videos.length < THUMBNAILS.minMeasured) return [];
  const brightness = median(videos.map((video) => video.thumbnail!.brightness));
  const contrast = median(videos.map((video) => video.thumbnail!.contrast));
  const hues = new Map<string, number>();
  for (const video of videos) {
    for (const hue of video.thumbnail!.hues) hues.set(hue.name, (hues.get(hue.name) ?? 0) + 1);
  }
  const hue = [...hues.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
  const facts: string[] = [];
  if (brightness !== undefined && contrast !== undefined) {
    const words = thumbnailToneWords(brightness, contrast, lang);
    facts.push(words.brightness, words.contrast);
  }
  facts.push(lang === "vi" ? largeTextVi(teardown.thumbnails.largeText, teardown.thumbnails.read) : `large text on ${teardown.thumbnails.largeText} of ${teardown.thumbnails.read} thumbnails`);
  if (hue && !TONE_ONLY.has(hue)) facts.push(lang === "vi" ? `màu hay gặp nhất: ${hue}` : `most common colour: ${hue}`);
  return facts;
}

function visualFacts(breakdown: BreakdownResult, paces: readonly number[] | undefined, lang: "en" | "vi"): string[] {
  const facts: string[] = [];
  for (const line of [...(breakdown.keep ?? []), ...(breakdown.change ?? [])]) {
    if (line.id.startsWith("visual-")) facts.push(lang === "vi" ? visualLineVi(line) : line.text);
  }
  if (paces && paces.length > 0) {
    const mid = median([...paces]);
    if (mid !== undefined) {
      facts.push(lang === "vi" ? `${mid.toFixed(1)} lần đổi hình mỗi phút, ước từ khung xem trước, là mức thấp` : `${mid.toFixed(1)} picture changes per minute, estimated from preview frames, a lower bound`);
    }
  }
  return facts;
}

function viewerFacts(teardown: ChannelTeardown, lang: "en" | "vi"): string[] {
  if (!teardown.viewerInsights.measured) return [];
  const facts: string[] = [];
  const example = (item: Parameters<typeof viewerExample>[0]): string => {
    const text = viewerExample(item);
    if (!text) return "";
    return lang === "vi" ? `, ví dụ "${text}"` : `, for example "${text}"`;
  };
  for (const item of teardown.viewerInsights.questions.slice(0, 2)) {
    facts.push(lang === "vi" ? `Câu hỏi người xem: ${item.label} (${item.comments} bình luận${example(item)})` : `Viewer question: ${item.label} (${item.comments} comments${example(item)})`);
  }
  for (const item of teardown.viewerInsights.requests.slice(0, 2)) {
    facts.push(lang === "vi" ? `Yêu cầu người xem: ${item.label} (${item.comments} bình luận${example(item)})` : `Viewer request: ${item.label} (${item.comments} comments${example(item)})`);
  }
  return facts;
}

function promptsFor(
  subject: string,
  titles: string[],
  patternNote: { en: string; vi: string },
  opening: { en: string; vi: string } | undefined,
  length: { en: string; vi: string } | undefined,
  thumbs: { en: string[]; vi: string[] },
  visual: { en: string[]; vi: string[] },
  viewers: { en: string[]; vi: string[] },
  structure: { en: string; vi: string } | undefined,
): BlueprintPrompt[] {
  const structureEn = structure ? ` ${structure.en}` : "";
  const structureVi = structure ? ` ${structure.vi}` : "";
  const lengthEn = length ? ` ${length.en}` : "";
  const lengthVi = length ? ` ${length.vi}` : "";
  const openEn = opening ? ` ${opening.en}` : "";
  const openVi = opening ? ` ${opening.vi}` : "";
  const viewerEn = viewers.en.length ? ` Viewer lines already measured: ${viewers.en.join("; ")}.` : "";
  const viewerVi = viewers.vi.length ? ` Dòng người xem đã đo: ${viewers.vi.join("; ")}.` : "";
  const thumbEn = thumbs.en.length ? ` Measured thumbnail traits: ${thumbs.en.join("; ")}.` : " Thumbnail measures were not available, so do not invent a brightness, contrast, or colour number.";
  const visualEn = ` Measured visual lines: ${visual.en.join(" ")}`;
  const titleText = `Write 10 more titles for one original video about ${subject}. ${patternNote.en} Drafts already suggested: ${titles.join(" | ")}. An existing title on this channel is not reused. Do not predict views.`;
  const scriptText = `Write a script for one original video about ${subject}.${lengthEn}${openEn}${structureEn}${viewerEn} Use the creator's own words. Another channel's transcript is not reused. Do not predict views.`;
  const thumbText = `Describe one thumbnail concept for an original video about ${subject}.${thumbEn} The layout, face, and logo stay the creator's own.`;
  const visualText = `Describe scenes and B-roll for one original video about ${subject}.${visualEn} The shots stay the creator's own.`;
  return [
    { id: "titles", label: PROMPT_LABEL.titles, text: { en: titleText, vi: `Viết thêm 10 tiêu đề cho một video gốc về ${subject}. ${patternNote.vi} Tiêu đề đã có trên kênh này không được dùng lại. Không dự đoán lượt xem.` } },
    { id: "script", label: PROMPT_LABEL.script, text: { en: scriptText, vi: `Viết kịch bản cho một video gốc về ${subject}.${lengthVi}${openVi}${structureVi}${viewerVi} Dùng lời của chính người làm. Bản chép lời của kênh khác không được dùng lại. Không dự đoán lượt xem.` } },
    { id: "thumbnail", label: PROMPT_LABEL.thumbnail, text: { en: thumbText, vi: `Mô tả một ý tưởng ảnh thu nhỏ cho video gốc về ${subject}.${thumbs.vi.length ? ` Số đo ảnh thu nhỏ: ${thumbs.vi.join("; ")}.` : " Chưa đo ảnh thu nhỏ, đừng bịa số độ sáng, độ tương phản hay màu."} Bố cục, khuôn mặt và logo là của chính người làm.` } },
    // Without a measured visual line there is nothing to build this prompt on. The report says once, under
    // "About these numbers", that visual style was not measured.
    ...(visual.en.length
      ? [{ id: "visual" as const, label: PROMPT_LABEL.visual, text: { en: visualText, vi: `Mô tả cảnh và cảnh phụ cho một video gốc về ${subject}. Dòng hình đã đo: ${visual.vi.join(" ")} Cảnh là của chính người làm.` } }]
      : []),
  ];
}

/** One blueprint per existing idea. Empty when there is no idea. */
export function buildNextVideoBlueprint(input: BlueprintInput): NextVideoBlueprint {
  const taken = new Set(publicTitles(input.teardown, input.breakdown, input.snapshot).map(norm));
  const opening = openingOf(input.teardown);
  const length = lengthOf(input.teardown);
  const thumbs = { en: thumbnailFacts(input.teardown, input.snapshot, "en"), vi: thumbnailFacts(input.teardown, input.snapshot, "vi") };
  const visual = { en: visualFacts(input.breakdown, input.visualPaces, "en"), vi: visualFacts(input.breakdown, input.visualPaces, "vi") };
  const viewers = { en: viewerFacts(input.teardown, "en"), vi: viewerFacts(input.teardown, "vi") };
  const used = new Set<string>();
  const ideas = input.ideas.ideas.slice(0, 3).map((idea) => {
    const subject = subjectOf(idea, input.teardown, used);
    used.add(subject);
    const drafts = draftTitles(subject, input.teardown, idea, taken);
    for (const title of drafts.titles) taken.add(norm(title));
    return {
      ideaId: idea.id,
      subject,
      titles: drafts.titles,
      patternNote: drafts.patternNote,
      ...(opening ? { opening } : {}),
      ...(length ? { length } : {}),
      prompts: promptsFor(subject, drafts.titles, drafts.patternNote, opening, length, thumbs, visual, viewers, scriptStructureNote(input.teardown.scriptStructure)),
    };
  });
  return { ideas };
}

/** Markdown for the blueprint. Empty when there is no idea. */
export function nextVideoBlueprintMarkdown(blueprint: NextVideoBlueprint, lang: "en" | "vi" = "en"): string[] {
  if (blueprint.ideas.length === 0) return [];
  const vi = lang === "vi";
  const lines = [vi ? "## Bản thiết kế video tiếp theo" : "## Next Video Blueprint", ""];
  blueprint.ideas.forEach((idea, index) => {
    lines.push(vi ? `### Ý ${index + 1}` : `### Idea ${index + 1}`, "");
    lines.push(vi ? idea.patternNote.vi : idea.patternNote.en, "");
    for (const title of idea.titles) lines.push(`- ${vi ? "Tiêu đề nháp" : "Draft title"}: ${title}`);
    lines.push("");
    if (idea.opening) lines.push(vi ? idea.opening.vi : idea.opening.en, "");
    if (idea.length) lines.push(vi ? idea.length.vi : idea.length.en, "");
    for (const prompt of idea.prompts) {
      lines.push(`#### ${vi ? prompt.label.vi : prompt.label.en}`, "", vi ? prompt.text.vi : prompt.text.en, "");
    }
  });
  return lines;
}

/** All production prompts, for the one copy control. */
export function allProductionPrompts(blueprint: NextVideoBlueprint, lang: "en" | "vi"): string {
  return blueprint.ideas.flatMap((idea) => idea.prompts.map((prompt) => `${lang === "vi" ? prompt.label.vi : prompt.label.en}\n${lang === "vi" ? prompt.text.vi : prompt.text.en}`)).join("\n\n");
}
