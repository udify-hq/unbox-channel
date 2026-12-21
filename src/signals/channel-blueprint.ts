import { SHORTS_MAX_SECONDS, THUMBNAILS } from "../config.ts";
import { cadenceBigVi, visualLineVi } from "../report/wording.ts";
import { median } from "../stats.ts";
import { clock, type ChannelTeardown } from "../teardown.ts";
import type { ChannelSnapshot, Video } from "../types.ts";
import type { BreakdownResult } from "./breakdown.ts";
import { cadenceWording, channelDnaLines } from "./channel-dna.ts";
import { TONE_ONLY, thumbnailToneWords } from "./thumbnail-measure.ts";
import { HOOK_MARKS, type HookMark } from "./hook-comparison.ts";
import { FRAME_PLACEHOLDER, framedDrafts, topicSubject } from "./next-video-blueprint.ts";
import { isRequestTopic, viewerExample } from "./viewer-insights.ts";
import type { NextVideoIdea, NextVideoIdeas } from "./next-video-ideas.ts";

/**
 * Build Your Channel Blueprint (issue #213).
 * Spec: design/specs/2026-12-19-channel-blueprint.md.
 * Channel-wide launch plan from signals already measured. No network, no clock, no model.
 * A missing measure is left out. Tab 1 keeps the per-video draft titles and prompts.
 */

export interface ChannelBlueprintLine {
  en: string;
  vi: string;
}

export interface ChannelBlueprintPart {
  id: "topics" | "titles" | "opening" | "script" | "length" | "thumbnail" | "visual" | "cadence";
  label: ChannelBlueprintLine;
  text: ChannelBlueprintLine;
}

export interface ChannelBlueprintSlot {
  topic: string;
  workingTitle: string;
  why: ChannelBlueprintLine;
}

export interface ChannelBlueprint {
  positioning: ChannelBlueprintLine[];
  system: ChannelBlueprintPart[];
  roadmap: ChannelBlueprintSlot[];
  prompt: ChannelBlueprintLine;
}

export interface ChannelBlueprintInput {
  teardown: ChannelTeardown;
  ideas: NextVideoIdeas;
  breakdown: BreakdownResult;
  snapshot?: ChannelSnapshot;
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

const PART_LABEL: Record<ChannelBlueprintPart["id"], ChannelBlueprintLine> = {
  topics: { en: "Topic pillars", vi: "Trụ chủ đề" },
  titles: { en: "Title patterns", vi: "Mẫu tiêu đề" },
  opening: { en: "Opening", vi: "Mở đầu" },
  script: { en: "Script structure", vi: "Cấu trúc kịch bản" },
  length: { en: "Usual length", vi: "Độ dài thường gặp" },
  thumbnail: { en: "Thumbnail patterns", vi: "Mẫu ảnh thu nhỏ" },
  visual: { en: "Visual style", vi: "Phong cách hình ảnh" },
  cadence: { en: "Upload cadence", vi: "Nhịp đăng" },
};

function norm(value: string): string {
  return value.trim().toLowerCase();
}

function publicTitles(teardown: ChannelTeardown, breakdown: BreakdownResult, snapshot?: ChannelSnapshot): Set<string> {
  const seen = new Set<string>();
  const add = (title: string | undefined) => {
    const key = norm(title ?? "");
    if (key) seen.add(key);
  };
  for (const video of snapshot?.videos ?? []) add(video.title);
  for (const video of teardown.longVideos) add(video.title);
  for (const row of breakdown.longFormTitles ?? []) add(row.title);
  return seen;
}

function ideaTopic(idea: NextVideoIdea, teardown: ChannelTeardown): string | undefined {
  const question = idea.pointsTo.find((point) => point.type === "viewer-question");
  if (question && question.type === "viewer-question") {
    const item = teardown.viewerInsights.questions.find((entry) => entry.id === question.itemId);
    if (item?.label.trim()) return item.label.trim();
  }
  if (idea.id.startsWith("topic:")) {
    const group = teardown.topics.groups.find((entry) => `topic:${entry.id}` === idea.id);
    const subject = group ? topicSubject(group.keywords, teardown) : undefined;
    if (subject) return subject;
  }
  for (const group of teardown.topics.groups) {
    const subject = topicSubject(group.keywords, teardown);
    if (subject) return subject;
  }
  return undefined;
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

function measuredThumbs(snapshot: ChannelSnapshot | undefined): Video[] {
  if (!snapshot) return [];
  return snapshot.videos.filter((video) => {
    if (video.durationSeconds !== undefined && video.durationSeconds <= SHORTS_MAX_SECONDS) return false;
    const thumb = video.thumbnail;
    return !!thumb && typeof thumb.brightness === "number" && typeof thumb.contrast === "number" && typeof thumb.textShare === "number";
  });
}

function thumbnailText(teardown: ChannelTeardown, snapshot: ChannelSnapshot | undefined): ChannelBlueprintLine | undefined {
  if (!teardown.thumbnails.measured) return undefined;
  const videos = measuredThumbs(snapshot);
  if (videos.length < THUMBNAILS.minMeasured) return undefined;
  const brightness = median(videos.map((video) => video.thumbnail!.brightness));
  const contrast = median(videos.map((video) => video.thumbnail!.contrast));
  const hues = new Map<string, number>();
  for (const video of videos) {
    for (const hue of video.thumbnail!.hues) hues.set(hue.name, (hues.get(hue.name) ?? 0) + 1);
  }
  const hue = [...hues.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
  const en: string[] = [];
  const vi: string[] = [];
  if (brightness !== undefined && contrast !== undefined) {
    const wordsEn = thumbnailToneWords(brightness, contrast, "en");
    const wordsVi = thumbnailToneWords(brightness, contrast, "vi");
    en.push(wordsEn.brightness, wordsEn.contrast);
    vi.push(wordsVi.brightness, wordsVi.contrast);
  }
  en.push(`large text on ${teardown.thumbnails.largeText} of ${teardown.thumbnails.read} thumbnails`);
  vi.push(`chữ lớn trên ${teardown.thumbnails.largeText} trên ${teardown.thumbnails.read} ảnh thu nhỏ`);
  if (hue && !TONE_ONLY.has(hue)) {
    en.push(`most common colour: ${hue}`);
    vi.push(`màu hay gặp nhất: ${hue}`);
  }
  return { en: en.join("; "), vi: vi.join("; ") };
}

function visualText(breakdown: BreakdownResult, paces: readonly number[] | undefined): ChannelBlueprintLine | undefined {
  const lines = [...(breakdown.keep ?? []), ...(breakdown.change ?? [])].filter((line) => line.id.startsWith("visual-"));
  const en = lines.map((line) => line.text);
  const vi = lines.map(visualLineVi);
  if (paces && paces.length > 0) {
    const mid = median([...paces]);
    if (mid !== undefined) {
      en.push(`${mid.toFixed(1)} picture changes per minute, estimated from preview frames, a lower bound`);
      vi.push(`${mid.toFixed(1)} lần đổi hình mỗi phút, ước từ khung xem trước, là mức thấp`);
    }
  }
  if (en.length === 0) return undefined;
  return { en: en.join(" "), vi: vi.join(" ") };
}

function positioningOf(teardown: ChannelTeardown): ChannelBlueprintLine[] {
  const lines: ChannelBlueprintLine[] = [];
  if (teardown.topics.groups.length > 0) {
    const niche = teardown.topics.groups
      .map((group) => `${group.keywords.join(" ")} (${group.videos.length} videos)`)
      .join("; ");
    const nicheVi = teardown.topics.groups
      .map((group) => `${group.keywords.join(" ")} (${group.videos.length} video)`)
      .join("; ");
    lines.push({
      en: `Core niche: ${niche}.`,
      vi: `Ngách chính: ${nicheVi}.`,
    });
  } else {
    lines.push({
      en: "No clear topic group was measured.",
      vi: "Chưa đo được nhóm chủ đề rõ.",
    });
  }
  const frame = teardown.titleForms.frames[0];
  if (frame) {
    lines.push({
      en: `Format seen in titles: ${frame.pattern}, seen in ${frame.titles.length} of ${teardown.titleForms.titles} titles.`,
      vi: `Dạng thấy trên tiêu đề: ${frame.pattern}, thấy ở ${frame.titles.length} trên ${teardown.titleForms.titles} tiêu đề.`,
    });
  }
  const dnaEn = channelDnaLines(teardown.channelDna ?? {}, "en");
  const dnaVi = channelDnaLines(teardown.channelDna ?? {}, "vi");
  dnaEn.forEach((line, index) => {
    if (line.startsWith("Strongest title pattern:") || (dnaVi[index] ?? "").startsWith("Mẫu tiêu đề")) return;
    lines.push({ en: line, vi: dnaVi[index] ?? line });
  });
  const insights = teardown.viewerInsights;
  if (!insights.measured) {
    lines.push({
      en: "Comments were not measured, so no viewer gap is named.",
      vi: "Chưa đo bình luận, nên không nêu khoảng trống từ người xem.",
    });
    return lines;
  }
  const gaps: ChannelBlueprintLine[] = [];
  for (const item of insights.friction.slice(0, 2)) {
    gaps.push({
      en: `Viewer critique: ${item.label} (${item.comments} comments).`,
      vi: `Góp ý người xem: ${item.label} (${item.comments} bình luận).`,
    });
  }
  for (const item of insights.questions.slice(0, 2)) {
    const example = viewerExample(item);
    gaps.push({
      en: `Viewer question: ${item.label} (${item.comments} comments)${example ? `, for example "${example}"` : ""}.`,
      vi: `Câu hỏi người xem: ${item.label} (${item.comments} bình luận)${example ? `, ví dụ "${example}"` : ""}.`,
    });
  }
  for (const item of insights.requests.slice(0, 2)) {
    const example = viewerExample(item);
    gaps.push({
      en: `Viewer request: ${item.label} (${item.comments} comments)${example ? `, for example "${example}"` : ""}.`,
      vi: `Yêu cầu người xem: ${item.label} (${item.comments} bình luận)${example ? `, ví dụ "${example}"` : ""}.`,
    });
  }
  if (gaps.length === 0) {
    lines.push({
      en: "No recurring viewer question, request, or critique was measured.",
      vi: "Chưa đo được câu hỏi, yêu cầu hay góp ý lặp lại từ người xem.",
    });
  } else {
    lines.push(...gaps);
  }
  return lines;
}

function systemOf(input: ChannelBlueprintInput): ChannelBlueprintPart[] {
  const { teardown, breakdown } = input;
  const parts: ChannelBlueprintPart[] = [];
  if (teardown.topics.groups.length > 0) {
    parts.push({
      id: "topics",
      label: PART_LABEL.topics,
      text: {
        en: teardown.topics.groups.map((group) => `${group.keywords.join(" ")}, seen in ${group.videos.length} videos`).join("; "),
        vi: teardown.topics.groups.map((group) => `${group.keywords.join(" ")}, thấy ở ${group.videos.length} video`).join("; "),
      },
    });
  }
  const frame = teardown.titleForms.frames[0];
  if (frame) {
    parts.push({
      id: "titles",
      label: PART_LABEL.titles,
      text: {
        en: `${frame.pattern}, seen in ${frame.titles.length} of ${teardown.titleForms.titles} titles.`,
        vi: `${frame.pattern}, thấy ở ${frame.titles.length} trên ${teardown.titleForms.titles} tiêu đề.`,
      },
    });
  }
  const win = winningMark(teardown);
  if (win) {
    parts.push({
      id: "opening",
      label: PART_LABEL.opening,
      text: {
        en: `Top openings ${MARK_EN[win.mark]} in the first 30 seconds, seen in ${win.seen} of ${win.of}.`,
        vi: `Trong 30 giây đầu, các video đứng đầu ${MARK_VI[win.mark]}, thấy ở ${win.seen} trên ${win.of} video.`,
      },
    });
  } else if (teardown.hookComparison?.measured) {
    parts.push({
      id: "opening",
      label: PART_LABEL.opening,
      text: {
        en: "Openings were compared. The openings that were read do not show a clear difference on these checks.",
        vi: "Đã so mở đầu. Các đoạn mở đầu đã đọc không cho thấy khác biệt rõ trên các điểm kiểm này.",
      },
    });
  }
  // How the scripts are built answers the same question as the opening: how this channel's videos are put together.
  const script = teardown.scriptStructure;
  if (script?.measured && script.lines.length > 0) {
    parts.push({
      id: "script",
      label: PART_LABEL.script,
      text: {
        en: [...script.lines, ...script.comparison].map((line) => line.en).join(" "),
        vi: [...script.lines, ...script.comparison].map((line) => line.vi).join(" "),
      },
    });
  }
  const range = teardown.length.distribution;
  if (range) {
    parts.push({
      id: "length",
      label: PART_LABEL.length,
      text: {
        en: `Most long-form videos sit between ${clock(range.q25)} and ${clock(range.q75)}.`,
        vi: `Phần lớn video dài nằm giữa ${clock(range.q25)} và ${clock(range.q75)}.`,
      },
    });
  }
  const thumbs = thumbnailText(teardown, input.snapshot);
  if (thumbs) parts.push({ id: "thumbnail", label: PART_LABEL.thumbnail, text: thumbs });
  const visual = visualText(breakdown, input.visualPaces);
  if (visual) parts.push({ id: "visual", label: PART_LABEL.visual, text: visual });
  if (teardown.cadence.measured && teardown.cadence.medianGapDays !== undefined) {
    const days = Math.round(teardown.cadence.medianGapDays);
    const wording = cadenceWording(teardown.cadence.medianGapDays);
    parts.push({
      id: "cadence",
      label: PART_LABEL.cadence,
      text: {
        en: `${wording}, about ${days} ${days === 1 ? "day" : "days"} apart.`,
        vi: `${cadenceBigVi(wording, days)}, cách nhau khoảng ${days} ngày.`,
      },
    });
  }
  return parts;
}

function workingTitleOf(topic: string, teardown: ChannelTeardown, taken: Set<string>): string {
  const frame = teardown.titleForms.frames[0];
  let title = topic.trim();
  const filled = frame ? framedDrafts(teardown, topic, [FRAME_PLACEHOLDER.launch], taken, 1)[0] : undefined;
  if (filled) title = filled;
  else if (title !== "") {
    title = title.charAt(0).toUpperCase() + title.slice(1);
  }
  let n = 2;
  const base = title;
  while (taken.has(norm(title))) {
    title = n === 2 ? `A closer look at ${topic}` : `A closer look at ${topic} (${n})`;
    n += 1;
  }
  taken.add(norm(title));
  return title || base;
}

/** Why a launch slot whose topic is not a measured pillar is there: the viewer question it came from, when there is one. */
function viewerReason(topic: string, teardown: ChannelTeardown): ChannelBlueprintLine {
  const item = teardown.viewerInsights.measured ? teardown.viewerInsights.questions.find((entry) => norm(entry.label) === norm(topic)) : undefined;
  if (item) {
    return {
      en: `Viewer question: ${item.label}, ${item.comments} comments. Next video idea already chosen from measured lines.`,
      vi: `Câu hỏi người xem: ${item.label}, ${item.comments} bình luận. Ý video tiếp theo đã chọn từ dòng đã đo.`,
    };
  }
  return { en: "Next video idea already chosen from measured lines.", vi: "Ý video tiếp theo đã chọn từ dòng đã đo." };
}

function roadmapOf(input: ChannelBlueprintInput): ChannelBlueprintSlot[] {
  const takenTitles = publicTitles(input.teardown, input.breakdown, input.snapshot);
  const used = new Set<string>();
  const slots: ChannelBlueprintSlot[] = [];
  const add = (topic: string, why: ChannelBlueprintLine) => {
    const key = norm(topic);
    if (!key || used.has(key) || takenTitles.has(key) || slots.length >= 10) return;
    used.add(key);
    slots.push({ topic: topic.trim(), workingTitle: workingTitleOf(topic, input.teardown, takenTitles), why });
  };
  const pillars = new Set(input.teardown.topics.groups.map((group) => norm(topicSubject(group.keywords, input.teardown) ?? "")).filter(Boolean));
  for (const idea of input.ideas.ideas) {
    const topic = ideaTopic(idea, input.teardown);
    if (!topic) continue;
    // A topic that came from a viewer question is not a measured pillar, so the slot does not call it one.
    add(
      topic,
      pillars.has(norm(topic))
        ? { en: `Fits the measured pillar ${topic}. Next video idea already chosen from measured lines.`, vi: `Khớp trụ đã đo ${topic}. Ý video tiếp theo đã chọn từ dòng đã đo.` }
        : viewerReason(topic, input.teardown),
    );
  }
  for (const group of input.teardown.topics.groups) {
    const topic = topicSubject(group.keywords, input.teardown);
    if (!topic) continue;
    add(topic, {
      en: `Fits the measured pillar ${topic}, seen in ${group.videos.length} videos.`,
      vi: `Khớp trụ đã đo ${topic}, thấy ở ${group.videos.length} video.`,
    });
  }
  const insights = input.teardown.viewerInsights;
  if (insights.measured) {
    // A request is a video topic only when it names what viewers asked for. "make a video" or "part 2" is not a topic.
    for (const item of insights.requests.filter(isRequestTopic)) {
      add(item.label, {
        en: `Viewer request: ${item.label}, ${item.comments} comments.`,
        vi: `Yêu cầu người xem: ${item.label}, ${item.comments} bình luận.`,
      });
    }
    for (const item of insights.questions) {
      add(item.label, {
        en: `Viewer question: ${item.label}, ${item.comments} comments.`,
        vi: `Câu hỏi người xem: ${item.label}, ${item.comments} bình luận.`,
      });
    }
  }
  return slots;
}

function promptOf(blueprint: Omit<ChannelBlueprint, "prompt">): ChannelBlueprintLine {
  const positioning = blueprint.positioning.map((line) => line.en).join(" ");
  const positioningVi = blueprint.positioning.map((line) => line.vi).join(" ");
  const pattern = blueprint.system.find((part) => part.id === "titles")?.text.en.split(",")[0];
  const systemParts = blueprint.system.filter((part) => part.id !== "titles" || !pattern || !positioning.includes(pattern));
  const system = systemParts.map((part) => `${part.label.en}: ${part.text.en}`).join(" ");
  const systemVi = systemParts.map((part) => `${part.label.vi}: ${part.text.vi}`).join(" ");
  const roadmap = blueprint.roadmap.map((slot, index) => `${index + 1}. ${slot.workingTitle} — ${slot.why.en}`).join(" ");
  const roadmapVi = blueprint.roadmap.map((slot, index) => `${index + 1}. ${slot.workingTitle} — ${slot.why.vi}`).join(" ");
  const missingEn = [
    blueprint.system.some((part) => part.id === "thumbnail") ? "" : " Thumbnail measures were not available, so do not invent a brightness, contrast, or colour number.",
    blueprint.system.some((part) => part.id === "visual") ? "" : " Visual style was not measured, so do not invent a pace, framing, or footage type.",
    blueprint.system.some((part) => part.id === "opening") ? "" : " Openings were not compared, so do not invent a hook count.",
  ].join("");
  const missingVi = [
    blueprint.system.some((part) => part.id === "thumbnail") ? "" : " Chưa đo ảnh thu nhỏ, đừng bịa số độ sáng, độ tương phản hay màu.",
    blueprint.system.some((part) => part.id === "visual") ? "" : " Chưa đo phong cách hình, đừng bịa nhịp cắt, khung hình hay loại cảnh.",
    blueprint.system.some((part) => part.id === "opening") ? "" : " Chưa so mở đầu, đừng bịa số lần mở đầu.",
  ].join("");
  return {
    en: `Write a launch plan for one original channel. Positioning already measured: ${positioning} Propose original naming and branding ideas. Launch sequence: ${roadmap || "No launch slot had enough measured evidence."} Production system, including title templates, 30-second opening rules, script structure, thumbnail rules, and visual style: ${system || "No production measure was available."}${missingEn} Use the creator's own words, titles, and shots. Do not predict views.`,
    vi: `Viết kế hoạch mở một kênh gốc. Định vị đã đo: ${positioningVi} Đề xuất ý tưởng đặt tên và thương hiệu gốc. Chuỗi mở kênh: ${roadmapVi || "Chưa có ô mở kênh đủ bằng chứng đã đo."} Hệ sản xuất: ${systemVi || "Chưa có số đo sản xuất."}${missingVi} Dùng lời, tiêu đề và cảnh của chính người làm. Không dự đoán lượt xem.`,
  };
}

/** Channel-wide launch plan. Empty only when nothing channel-level was measured. */
export function buildChannelBlueprint(input: ChannelBlueprintInput): ChannelBlueprint {
  const positioning = positioningOf(input.teardown);
  const system = systemOf(input);
  const roadmap = roadmapOf(input);
  const draft = { positioning, system, roadmap };
  return { ...draft, prompt: promptOf(draft) };
}

const FALLBACK = new Set([
  "No clear topic group was measured.",
  "Comments were not measured, so no viewer gap is named.",
  "No recurring viewer question, request, or critique was measured.",
]);

export function channelBlueprintHasContent(blueprint: ChannelBlueprint): boolean {
  const measured = blueprint.positioning.some((line) => !FALLBACK.has(line.en));
  return measured || blueprint.system.length > 0 || blueprint.roadmap.length > 0;
}

/** Markdown for the channel blueprint. */
export function channelBlueprintMarkdown(blueprint: ChannelBlueprint, lang: "en" | "vi" = "en"): string[] {
  if (!channelBlueprintHasContent(blueprint)) return [];
  const vi = lang === "vi";
  const lines = [vi ? "## Bản thiết kế xây kênh" : "## Build Your Channel Blueprint", ""];
  lines.push(vi ? "### Định vị" : "### Positioning", "");
  for (const line of blueprint.positioning) lines.push(`- ${vi ? line.vi : line.en}`);
  lines.push("");
  if (blueprint.system.length > 0) {
    lines.push(vi ? "### Hệ sản xuất" : "### Production system", "");
    for (const part of blueprint.system) lines.push(`- ${vi ? part.label.vi : part.label.en}: ${vi ? part.text.vi : part.text.en}`);
    lines.push("");
  }
  lines.push(vi ? "### Chuỗi video mở kênh" : "### Launch sequence", "");
  if (blueprint.roadmap.length === 0) {
    lines.push(vi ? "Chưa có ô mở kênh đủ bằng chứng đã đo." : "No launch slot had enough measured evidence.", "");
  } else {
    blueprint.roadmap.forEach((slot, index) => {
      lines.push(`${index + 1}. ${slot.workingTitle}. ${vi ? slot.why.vi : slot.why.en}`);
    });
    lines.push("");
  }
  lines.push(vi ? "### Prompt bản thiết kế kênh" : "### Channel blueprint prompt", "", vi ? blueprint.prompt.vi : blueprint.prompt.en, "");
  return lines;
}
