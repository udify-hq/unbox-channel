import { SHORTS_MAX_SECONDS, TOPICS, VIEWER_INSIGHTS } from "../config.ts";
import { STOPWORDS, sentences, words } from "../text.ts";
import type { ChannelSnapshot, Video } from "../types.ts";
import { GENERIC_WORDS } from "./topics.ts";

/**
 * Viewer Insights (issue #215). Spec: design/specs/2026-12-19-viewer-insights.md.
 * Public comments already on the snapshot. No author name. No network and no model.
 * Each kept comment joins at most one group: request, question, friction, then praise.
 */

export type FrictionGap = "audio" | "pacing" | "examples" | "depth" | "clarity" | "other";

export interface ViewerInsightExcerpt {
  videoId: string;
  title: string;
  text: string;
}

export interface ViewerInsightItem {
  id: string;
  label: string;
  comments: number;
  videos: number;
  excerpts: ViewerInsightExcerpt[];
  gap?: FrictionGap;
}

export interface ViewerInsights {
  measured: boolean;
  /** The 2-comment cut stays provisional until calibration. The printed sentence does not add the word. */
  provisional: boolean;
  notMeasured?: string;
  questions: ViewerInsightItem[];
  requests: ViewerInsightItem[];
  praise: ViewerInsightItem[];
  friction: ViewerInsightItem[];
}

type Group = "requests" | "questions" | "friction" | "praise";

const REQUESTS = ["can you cover", "part 2", "part two", "make a video", "please cover", "follow up", "follow-up", "làm thêm", "phần 2", "làm video", "làm tiếp"] as const;
const PRAISE = ["love", "clear", "easy to follow", "well explained", "helpful", "great explanation", "dễ hiểu", "rõ ràng", "hay quá"] as const;
const FRICTION = ["too fast", "too slow", "hard to hear", "can't hear", "cannot hear", "audio", "confusing", "missing example", "not enough detail", "too quiet", "not clear", "isn't clear", "is not clear", "unclear", "not helpful", "isn't helpful", "nhanh quá", "chậm quá", "khó nghe", "không rõ", "không dễ hiểu", "thiếu ví dụ"] as const;
const QUESTION_START = ["what", "why", "how", "when", "where", "who", "which", "tại sao", "thế nào", "làm sao"] as const;

const OFF = "Not measured: comments are turned off.";
const UNREAD = "Not measured: no comments were read.";
const QUIET = "No recurring viewer question, request, praise, or critique showed up in the comments that were read.";
const INTRO = "Comments are what some viewers wrote, not the audience. Correlation, not cause.";

const HEADINGS = {
  questions: "Top viewer questions",
  requests: "Viewer video requests",
  praise: "What viewers love",
  friction: "Friction, critiques and gaps",
} as const;

const HEADINGS_VI = {
  questions: "Khán giả đang hỏi gì nhiều nhất",
  requests: "Khán giả đang đòi làm chủ đề nào",
  praise: "Khán giả khen gì nhất",
  friction: "Khán giả chê / góp ý gì",
} as const;

const REDACTED = "@\u2026";

/** An @handle, or a URL to a user's channel. A watch, Shorts, or youtu.be URL stays. */
export function redactIdentifiers(text: string): string {
  const channelUrl = /(?:https?:\/\/)?(?:www\.)?youtube\.com\/(?:@|channel\/|user\/)\S+/gi;
  const handle = /(^|[\s(])@(?!\u2026)\S+/g;
  return text.replace(channelUrl, REDACTED).replace(handle, `$1${REDACTED}`);
}

const isLongForm = (video: Video): boolean => !(video.durationSeconds !== undefined && video.durationSeconds <= SHORTS_MAX_SECONDS);

const keptComments = (video: Video): string[] | undefined => (video.comments && !video.commentsOff ? video.comments : undefined);

/** Long-form videos whose first comment page a live channel read takes. Shorts stay out. */
export function insightCommentVideoIds(snapshot: ChannelSnapshot): string[] {
  return snapshot.videos.filter(isLongForm).map((video) => video.id);
}

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function phraseIndex(text: string, phrase: string): number {
  const hay = text.toLowerCase();
  const needle = escapeRegExp(phrase.toLowerCase()).replace(/ /g, "\\s+");
  const match = new RegExp(`(?:^|[^\\p{L}\\p{N}])(${needle})(?=$|[^\\p{L}\\p{N}])`, "u").exec(hay);
  if (!match || match.index === undefined || match[1] === undefined) return -1;
  return match.index + match[0].length - match[1].length;
}

function hasPhrase(text: string, phrase: string): boolean {
  return phraseIndex(text, phrase) >= 0;
}

function negatedBefore(text: string, index: number): boolean {
  const before = text.toLowerCase().slice(0, index);
  return /(?:^|[^\p{L}\p{N}])(?:not|never|no|isn't|aren't|wasn't|weren't|cannot|can't|don't|doesn't|didn't|không|chưa|chẳng)(?:\s+[\p{L}']+){0,2}\s*$/u.test(before);
}

function firstPhrase(text: string, phrases: readonly string[]): string | undefined {
  return phrases.find((phrase) => hasPhrase(text, phrase));
}

function praisePhrase(text: string): string | undefined {
  return PRAISE.find((phrase) => {
    const index = phraseIndex(text, phrase);
    return index >= 0 && !negatedBefore(text, index);
  });
}

function isQuestion(text: string): boolean {
  if (text.includes("?")) return true;
  const start = text.trim().toLowerCase();
  return QUESTION_START.some((word) => start === word || start.startsWith(`${word} `) || start.startsWith(`${word}?`));
}

function groupOf(comment: string): Group | undefined {
  if (firstPhrase(comment, REQUESTS)) return "requests";
  if (isQuestion(comment)) return "questions";
  if (firstPhrase(comment, FRICTION)) return "friction";
  if (praisePhrase(comment)) return "praise";
  return undefined;
}

function contentWords(comment: string): string[] {
  return words(comment.toLowerCase()).filter((token) => !STOPWORDS.has(token) && !GENERIC_WORDS.has(token) && !/^\d+$/.test(token) && token.length >= TOPICS.minKeywordLetters);
}

function gapOf(phrase: string): FrictionGap {
  switch (phrase) {
    case "too fast":
    case "too slow":
    case "nhanh quá":
    case "chậm quá":
      return "pacing";
    case "hard to hear":
    case "can't hear":
    case "cannot hear":
    case "audio":
    case "too quiet":
    case "khó nghe":
      return "audio";
    case "missing example":
    case "thiếu ví dụ":
      return "examples";
    case "not enough detail":
      return "depth";
    case "confusing":
    case "không rõ":
    case "not clear":
    case "isn't clear":
    case "is not clear":
    case "unclear":
    case "không dễ hiểu":
      return "clarity";
    default:
      return "other";
  }
}

function labelsOf(comment: string, group: Group): { label: string; gap?: FrictionGap }[] {
  switch (group) {
    case "requests": {
      const phrase = firstPhrase(comment, REQUESTS);
      return phrase ? [{ label: phrase }] : [];
    }
    case "friction": {
      const phrase = firstPhrase(comment, FRICTION);
      return phrase ? [{ label: phrase, gap: gapOf(phrase) }] : [];
    }
    case "questions":
    case "praise":
      return [...new Set(contentWords(comment))].map((label) => ({ label }));
    default: {
      const never: never = group;
      return never;
    }
  }
}

function excerptSentence(comment: string, label: string): string {
  const sentence = sentences(comment).find((item) => item.toLowerCase().includes(label.toLowerCase()) || contentWords(item).includes(label));
  return redactIdentifiers(sentence ?? comment);
}

interface Hit {
  videoId: string;
  title: string;
  comment: string;
  gap?: FrictionGap;
}

function itemsFor(group: Group, hits: Hit[]): ViewerInsightItem[] {
  const byLabel = new Map<string, { comments: number; videoIds: string[]; excerpts: ViewerInsightExcerpt[]; gap?: FrictionGap }>();
  for (const hit of hits) {
    for (const found of labelsOf(hit.comment, group)) {
      const stat = byLabel.get(found.label) ?? { comments: 0, videoIds: [], excerpts: [], ...(found.gap ? { gap: found.gap } : {}) };
      stat.comments += 1;
      if (!stat.videoIds.includes(hit.videoId)) stat.videoIds.push(hit.videoId);
      if (stat.excerpts.length < VIEWER_INSIGHTS.maxExcerpts && !stat.excerpts.some((excerpt) => excerpt.videoId === hit.videoId && excerpt.text === excerptSentence(hit.comment, found.label))) {
        stat.excerpts.push({ videoId: hit.videoId, title: hit.title, text: excerptSentence(hit.comment, found.label) });
      }
      byLabel.set(found.label, stat);
    }
  }
  return [...byLabel.entries()]
    .filter(([, stat]) => stat.comments >= VIEWER_INSIGHTS.minComments)
    .sort((a, b) => b[1].comments - a[1].comments || a[0].localeCompare(b[0]))
    .map(([label, stat]) => ({
      id: `${group}:${label}`,
      label,
      comments: stat.comments,
      videos: stat.videoIds.length,
      excerpts: stat.excerpts,
      ...(stat.gap ? { gap: stat.gap } : {}),
    }));
}

const empty = (notMeasured: string): ViewerInsights => ({
  measured: false,
  provisional: VIEWER_INSIGHTS.provisional,
  notMeasured,
  questions: [],
  requests: [],
  praise: [],
  friction: [],
});

/** Four insight groups from the comments already on the snapshot. */
export function viewerInsights(snapshot: ChannelSnapshot): ViewerInsights {
  const long = snapshot.videos.filter(isLongForm);
  const read = long.flatMap((video) => {
    const comments = keptComments(video);
    return comments ? [{ video, comments }] : [];
  });
  if (read.length === 0) {
    const allOff = long.length > 0 && long.every((video) => video.commentsOff === true);
    return empty(allOff ? OFF : UNREAD);
  }
  const buckets: Record<Group, Hit[]> = { requests: [], questions: [], friction: [], praise: [] };
  for (const { video, comments } of read) {
    for (const comment of comments) {
      const group = groupOf(comment);
      if (!group) continue;
      buckets[group].push({ videoId: video.id, title: video.title, comment });
    }
  }
  return {
    measured: true,
    provisional: VIEWER_INSIGHTS.provisional,
    questions: itemsFor("questions", buckets.questions),
    requests: itemsFor("requests", buckets.requests),
    praise: itemsFor("praise", buckets.praise),
    friction: itemsFor("friction", buckets.friction),
  };
}

function groupLines(heading: string, items: ViewerInsightItem[], excerpts: boolean): string[] {
  if (items.length === 0) return [];
  const out = [`### ${heading}`, ""];
  for (const item of items) {
    out.push(`- ${item.label}: ${item.comments} comments on ${item.videos} ${item.videos === 1 ? "video" : "videos"}.`);
    if (excerpts) {
      for (const excerpt of item.excerpts) out.push(`  Excerpt: "${excerpt.text}" — ${excerpt.title} (${excerpt.videoId})`);
    }
  }
  out.push("");
  return out;
}

function quietOrMissing(part: ViewerInsights): string | undefined {
  if (!part.measured) return part.notMeasured ?? UNREAD;
  if (part.questions.length + part.requests.length + part.praise.length + part.friction.length === 0) return QUIET;
  return undefined;
}

/** Markdown lines for the printed section, including its heading. */
export function viewerInsightLines(part: ViewerInsights): string[] {
  const out = ["## Viewer insights", "", INTRO, ""];
  const quiet = quietOrMissing(part);
  if (quiet) return [...out, quiet];
  out.push(
    ...groupLines(HEADINGS.questions, part.questions, true),
    ...groupLines(HEADINGS.requests, part.requests, true),
    ...groupLines(HEADINGS.praise, part.praise, true),
    ...groupLines(HEADINGS.friction, part.friction, true),
  );
  return out;
}

/** Vietnamese lines for the HTML evidence block. */
export function viewerInsightLinesVi(part: ViewerInsights): string[] {
  const out = ["## Góc nhìn người xem", "", "Bình luận là điều một số người xem đã viết, không phải cả khán giả. Đây là tương quan, không phải nguyên nhân.", ""];
  if (!part.measured) {
    const sentence = part.notMeasured === OFF ? "Chưa đo được: bình luận đã tắt." : "Chưa đo được: chưa đọc bình luận.";
    return [...out, sentence];
  }
  if (part.questions.length + part.requests.length + part.praise.length + part.friction.length === 0) {
    return [...out, "Không thấy câu hỏi, yêu cầu, lời khen hay góp ý lặp lại trong các bình luận đã đọc."];
  }
  const viGroup = (heading: string, items: ViewerInsightItem[]): string[] => {
    if (items.length === 0) return [];
    const lines = [`### ${heading}`, ""];
    for (const item of items) {
      lines.push(`- ${item.label}: ${item.comments} bình luận trên ${item.videos} video.`);
      for (const excerpt of item.excerpts) lines.push(`  Đoạn: "${excerpt.text}" — ${excerpt.title} (${excerpt.videoId})`);
    }
    lines.push("");
    return lines;
  };
  out.push(
    ...viGroup(HEADINGS_VI.questions, part.questions),
    ...viGroup(HEADINGS_VI.requests, part.requests),
    ...viGroup(HEADINGS_VI.praise, part.praise),
    ...viGroup(HEADINGS_VI.friction, part.friction),
  );
  return out;
}

export interface ViewerInsightGroupView {
  heading: string;
  items: { line: string; excerpts: string[] }[];
}

export interface ViewerInsightView {
  heading: string;
  intro: string;
  quiet?: string;
  groups: ViewerInsightGroupView[];
}

function itemLine(item: ViewerInsightItem, lang: "en" | "vi"): string {
  if (lang === "vi") return `${item.label}: ${item.comments} bình luận trên ${item.videos} video.`;
  return `${item.label}: ${item.comments} comments on ${item.videos} ${item.videos === 1 ? "video" : "videos"}.`;
}

function excerptLine(excerpt: ViewerInsightExcerpt, lang: "en" | "vi"): string {
  const label = lang === "vi" ? "Đoạn" : "Excerpt";
  return `${label}: "${excerpt.text}" — ${excerpt.title} (${excerpt.videoId})`;
}

/** Structured copy for the HTML section. Markdown keeps viewerInsightLines. */
export function viewerInsightView(part: ViewerInsights, lang: "en" | "vi"): ViewerInsightView {
  const vi = lang === "vi";
  const heading = vi ? "Góc nhìn người xem" : "Viewer insights";
  const intro = vi
    ? "Bình luận là điều một số người xem đã viết, không phải cả khán giả. Đây là tương quan, không phải nguyên nhân."
    : INTRO;
  if (!part.measured) {
    const quiet = vi
      ? part.notMeasured === OFF
        ? "Chưa đo được: bình luận đã tắt."
        : "Chưa đo được: chưa đọc bình luận."
      : (part.notMeasured ?? UNREAD);
    return { heading, intro, quiet, groups: [] };
  }
  if (part.questions.length + part.requests.length + part.praise.length + part.friction.length === 0) {
    const quiet = vi
      ? "Không thấy câu hỏi, yêu cầu, lời khen hay góp ý lặp lại trong các bình luận đã đọc."
      : QUIET;
    return { heading, intro, quiet, groups: [] };
  }
  const headings = vi ? HEADINGS_VI : HEADINGS;
  const groups: ViewerInsightGroupView[] = [];
  const add = (key: Group, items: ViewerInsightItem[]) => {
    if (items.length === 0) return;
    groups.push({
      heading: headings[key],
      items: items.map((item) => ({
        line: itemLine(item, lang),
        excerpts: item.excerpts.map((excerpt) => excerptLine(excerpt, lang)),
      })),
    });
  };
  add("questions", part.questions);
  add("requests", part.requests);
  add("praise", part.praise);
  add("friction", part.friction);
  return { heading, intro, groups };
}
