import { SHORTS_MAX_SECONDS, THUMBNAILS } from "../config.ts";
import { median } from "../stats.ts";
import { clock, type ChannelTeardown } from "../teardown.ts";
import type { ChannelSnapshot, Video } from "../types.ts";
import type { BreakdownResult } from "./breakdown.ts";
import { HOOK_MARKS, type HookMark } from "./hook-comparison.ts";
import type { NextVideoIdea, NextVideoIdeas } from "./next-video-ideas.ts";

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

function subjectOf(idea: NextVideoIdea, teardown: ChannelTeardown): string {
  const question = idea.pointsTo.find((point) => point.type === "viewer-question");
  if (question && question.type === "viewer-question") {
    const item = teardown.viewerInsights.questions.find((entry) => entry.id === question.itemId);
    if (item?.label.trim()) return item.label.trim();
  }
  if (idea.id.startsWith("topic:")) {
    const group = teardown.topics.groups.find((entry) => `topic:${entry.id}` === idea.id);
    if (group && group.keywords.length > 0) return group.keywords.join(" ");
  }
  const group = teardown.topics.groups[0];
  if (group && group.keywords.length > 0) return group.keywords.join(" ");
  return "this topic";
}

function ingWord(teardown: ChannelTeardown): string {
  for (const video of teardown.longVideos) {
    const word = video.title.split(/\s+/).find((item) => /ing$/i.test(item.replace(/[^A-Za-zÀ-ỹ]/g, "")) && item.length >= 5);
    if (word) return word.replace(/[^A-Za-zÀ-ỹ]/g, "");
  }
  return "Making";
}

/** Placeholder numbers that fill a measured `[number]` slot. They are not a measured count. */
export const FRAME_PLACEHOLDER = {
  drafts: ["11", "15", "17"] as const,
  launch: "21",
};

const DANGLING_END = new Set(["of", "the", "a", "an", "to", "and", "or", "for", "in", "on", "at", "with", "from", "by", "và", "của", "một", "cho", "với"]);

function trimDanglingEnd(text: string): string {
  const tokens = text.replace(/[.,;:!?]+$/g, "").split(/\s+/).filter(Boolean);
  while (tokens.length > 1) {
    const last = tokens[tokens.length - 1]!.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
    if (!DANGLING_END.has(last)) break;
    tokens.pop();
  }
  return tokens.join(" ");
}

export function fillFrame(pattern: string, subject: string, number: string, ing: string): string | undefined {
  const words = subject.split(/\s+/).filter((word) => word !== "");
  if (words.length === 0) return undefined;
  let cursor = 0;
  const nextWord = (): string => {
    if (cursor >= words.length) return "";
    const word = words[cursor]!;
    cursor += 1;
    return word;
  };
  let filled = pattern.replaceAll("[number]", number).replaceAll("[-ing word]", ing);
  for (const slot of ["[name]", "[…]"] as const) {
    while (filled.includes(slot)) filled = filled.replace(slot, nextWord());
  }
  filled = trimDanglingEnd(filled.replace(/\s+/g, " ").trim());
  if (filled === "") return subject;
  return filled.charAt(0).toUpperCase() + filled.slice(1);
}

function traitTitle(traitId: string | undefined, subject: string): string {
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

function distinct(candidate: string, taken: Set<string>, subject: string): string {
  let title = candidate.trim() || subject;
  let n = 2;
  while (taken.has(norm(title))) {
    title = n === 2 ? `A closer look at ${subject}` : `A closer look at ${subject} (${n})`;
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
  const ing = ingWord(teardown);
  const framed = frame ? fillFrame(frame.pattern, subject, FRAME_PLACEHOLDER.drafts[0], ing) : undefined;
  const first = framed ?? traitTitle(traitId, subject);
  const second = frame ? (fillFrame(frame.pattern, subject, FRAME_PLACEHOLDER.drafts[1], ing) ?? `A closer look at ${subject}`) : `A closer look at ${subject}`;
  let third = frame ? (fillFrame(frame.pattern, subject, FRAME_PLACEHOLDER.drafts[2], ing) ?? `Where ${subject} starts`) : `Where ${subject} starts`;
  if (norm(third) === norm(first) || norm(third) === norm(second)) third = `Where ${subject} starts`;
  const titles = [distinct(first, taken, subject), distinct(second, taken, subject), distinct(third, taken, subject)];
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
    en: `In the first 30 seconds, ${MARK_EN[win.mark]}. Top openings do this, seen in ${win.seen} of ${win.of}.`,
    vi: `Trong 30 giây đầu, ${MARK_VI[win.mark]}. Mở đầu nhóm cao làm vậy, thấy ở ${win.seen} trên ${win.of} video.`,
  };
}

function lengthOf(teardown: ChannelTeardown): { en: string; vi: string } | undefined {
  const range = teardown.length.distribution;
  if (!range) return undefined;
  return {
    en: `Target length: between ${clock(range.q25)} and ${clock(range.q75)}.`,
    vi: `Độ dài mục tiêu: từ ${clock(range.q25)} đến ${clock(range.q75)}.`,
  };
}

function measuredThumbs(snapshot: ChannelSnapshot | undefined): Video[] {
  if (!snapshot) return [];
  return snapshot.videos.filter((video) => {
    if (video.durationSeconds !== undefined && video.durationSeconds <= SHORTS_MAX_SECONDS) return false;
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
  if (brightness !== undefined) facts.push(lang === "vi" ? `độ sáng đứng giữa ${brightness.toFixed(2)}` : `median brightness ${brightness.toFixed(2)}`);
  if (contrast !== undefined) facts.push(lang === "vi" ? `độ tương phản đứng giữa ${contrast.toFixed(2)}` : `median contrast ${contrast.toFixed(2)}`);
  facts.push(lang === "vi" ? `chữ lớn trên ${teardown.thumbnails.largeText} trên ${teardown.thumbnails.read} ảnh thu nhỏ` : `large text on ${teardown.thumbnails.largeText} of ${teardown.thumbnails.read} thumbnails`);
  if (hue) facts.push(lang === "vi" ? `màu hay gặp nhất ${hue}` : `most common hue ${hue}`);
  return facts;
}

function visualFacts(breakdown: BreakdownResult, paces: readonly number[] | undefined, lang: "en" | "vi"): string[] {
  const facts: string[] = [];
  for (const line of [...(breakdown.keep ?? []), ...(breakdown.change ?? [])]) {
    if (line.id.startsWith("visual-")) facts.push(line.text);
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
  for (const item of teardown.viewerInsights.questions.slice(0, 2)) {
    facts.push(lang === "vi" ? `Câu hỏi người xem: ${item.label} (${item.comments} bình luận)` : `Viewer question: ${item.label} (${item.comments} comments)`);
  }
  for (const item of teardown.viewerInsights.requests.slice(0, 2)) {
    facts.push(lang === "vi" ? `Yêu cầu người xem: ${item.label} (${item.comments} bình luận)` : `Viewer request: ${item.label} (${item.comments} comments)`);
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
): BlueprintPrompt[] {
  const lengthEn = length ? ` ${length.en}` : "";
  const lengthVi = length ? ` ${length.vi}` : "";
  const openEn = opening ? ` ${opening.en}` : "";
  const openVi = opening ? ` ${opening.vi}` : "";
  const viewerEn = viewers.en.length ? ` Viewer lines already measured: ${viewers.en.join("; ")}.` : "";
  const viewerVi = viewers.vi.length ? ` Dòng người xem đã đo: ${viewers.vi.join("; ")}.` : "";
  const thumbEn = thumbs.en.length ? ` Measured thumbnail traits: ${thumbs.en.join("; ")}.` : " Thumbnail measures were not available, so do not invent a brightness, contrast, or colour number.";
  const visualEn = visual.en.length ? ` Measured visual lines: ${visual.en.join(" ")}` : " Visual style was not measured, so do not invent a pace, framing, or footage type.";
  const titleText = `Write 10 more titles for one original video about ${subject}. ${patternNote.en} Drafts already suggested: ${titles.join(" | ")}. An existing title on this channel is not reused. Do not predict views.`;
  const scriptText = `Write a script for one original video about ${subject}.${lengthEn}${openEn}${viewerEn} Use the creator's own words. Another channel's transcript is not reused. Do not predict views.`;
  const thumbText = `Describe one thumbnail concept for an original video about ${subject}.${thumbEn} The layout, face, and logo stay the creator's own.`;
  const visualText = `Describe scenes and B-roll for one original video about ${subject}.${visualEn} The shots stay the creator's own.`;
  return [
    { id: "titles", label: PROMPT_LABEL.titles, text: { en: titleText, vi: `Viết thêm 10 tiêu đề cho một video gốc về ${subject}. ${patternNote.vi} Tiêu đề đã có trên kênh này không được dùng lại. Không dự đoán lượt xem.` } },
    { id: "script", label: PROMPT_LABEL.script, text: { en: scriptText, vi: `Viết kịch bản cho một video gốc về ${subject}.${lengthVi}${openVi}${viewerVi} Dùng lời của chính người làm. Transcript của kênh khác không được dùng lại. Không dự đoán lượt xem.` } },
    { id: "thumbnail", label: PROMPT_LABEL.thumbnail, text: { en: thumbText, vi: `Mô tả một ý tưởng ảnh thu nhỏ cho video gốc về ${subject}.${thumbs.vi.length ? ` Số đo ảnh thu nhỏ: ${thumbs.vi.join("; ")}.` : " Chưa đo ảnh thu nhỏ, đừng bịa số độ sáng, độ tương phản hay màu."} Bố cục, khuôn mặt và logo là của chính người làm.` } },
    { id: "visual", label: PROMPT_LABEL.visual, text: { en: visualText, vi: `Mô tả cảnh và cảnh phụ cho một video gốc về ${subject}.${visual.vi.length ? ` Dòng hình đã đo: ${visual.vi.join(" ")}` : " Chưa đo phong cách hình, đừng bịa nhịp cắt, khung hình hay loại cảnh."} Cảnh là của chính người làm.` } },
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
  const ideas = input.ideas.ideas.slice(0, 3).map((idea) => {
    const subject = subjectOf(idea, input.teardown);
    const drafts = draftTitles(subject, input.teardown, idea, taken);
    for (const title of drafts.titles) taken.add(norm(title));
    return {
      ideaId: idea.id,
      subject,
      titles: drafts.titles,
      patternNote: drafts.patternNote,
      ...(opening ? { opening } : {}),
      ...(length ? { length } : {}),
      prompts: promptsFor(subject, drafts.titles, drafts.patternNote, opening, length, thumbs, visual, viewers),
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
