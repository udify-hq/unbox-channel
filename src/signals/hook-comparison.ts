import { NEW_VIDEO, VIDEO_TEARDOWN } from "../config.ts";
import { usableFileTranscript } from "../ingest/transcripts.ts";
import { ratioShown } from "../stats.ts";
import { sentences, words } from "../text.ts";
import type { ChannelTeardown } from "../teardown.ts";
import type { ChannelSnapshot, TranscriptSegment, Video } from "../types.ts";
import { isShortVideo } from "../shorts.ts";

/**
 * Top vs bottom opening hooks (issue #209).
 * Spec: design/specs/2026-12-19-hook-comparison.md.
 * Snapshot and teardown in. No network, no clock, no model.
 * The printed quote is the opening of the first 30 seconds. The rest of the transcript is not stored.
 */

export type HookMark = "question" | "greeting" | "intro" | "throat" | "promise" | "stakes" | "scene" | "setting" | "tension";

export interface HookVideo {
  id: string;
  title: string;
  views: number;
  ratio?: number;
  quote: string;
  startSeconds?: number;
  estimatedFromWordCount?: true;
  marks: HookMark[];
}

export interface HookComparison {
  measured: boolean;
  readable: number;
  heading: { en: string; vi: string };
  top: HookVideo[];
  bottom: HookVideo[];
  marks: { top: Record<HookMark, number>; bottom: Record<HookMark, number> };
  callout: { en: string; vi: string };
  estimate?: { en: string; vi: string };
  note?: { en: string; vi: string };
}

const MARKS: readonly HookMark[] = ["question", "greeting", "intro", "throat", "promise", "stakes", "scene", "setting", "tension"];
const LONG_SENTENCE_WORDS = 40;
const ESTIMATE_EN = "Our estimate, not YouTube's numbers.";
const ESTIMATE_VI = "Ước tính của Unbox, không phải số của YouTube.";

const GREETING = /^(hey|hi|hello|welcome|what's up|whats up|good morning|xin chào|chào các bạn|chào mừng)\b/i;
const INTRO = /\b(welcome to|my name is|in this video|today we|hôm nay|trong video này)\b/i;
const THROAT = /\b(um|uh|okay so|alright so|so yeah|ừm)\b/i;
const PROMISE = /\b(you'll|you will|by the end|i'm going to show|i will show|bạn sẽ)\b/i;
const STAKES = /\b(if you|the problem|you're losing|nếu bạn|vấn đề)\b/i;
const SCENE_PHRASE = /\b(picture this|imagine|hãy tưởng tượng|hãy hình dung)\b/i;
const SCENE_YOU = /^(you're|you are|bạn đang)\b/i;
const SETTING = /\b(?:1[0-9]{3}|20[0-9]{2}|(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+(?:of\s+)?(?:\d{1,2}|\d{4})|at dawn|at dusk|at midnight|at noon|vào năm)\b/i;
const TENSION = /\b(suddenly|until|but then|the night|đột nhiên|cho đến khi)\b/i;
const DAY_MS = 86_400_000;
const TOO_FEW_EN = "Too few videos older than 7 days remain to compare openings.";
const TOO_FEW_VI = "Chưa đủ video hơn 7 ngày để so mở đầu.";

const emptyCounts = (): Record<HookMark, number> => ({ question: 0, greeting: 0, intro: 0, throat: 0, promise: 0, stakes: 0, scene: 0, setting: 0, tension: 0 });

const quiet = (readable: number, note?: { en: string; vi: string }): HookComparison => ({
  measured: false,
  readable,
  heading: { en: "", vi: "" },
  top: [],
  bottom: [],
  marks: { top: emptyCounts(), bottom: emptyCounts() },
  callout: { en: "", vi: "" },
  ...(note ? { note } : {}),
});

function cleanOpening(text: string): string {
  return text
    .replace(/\[[^\]\[]{1,40}\]/g, " ")
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function shorten(sentence: string): string {
  const tokens = sentence.split(/\s+/).filter(Boolean);
  if (tokens.length <= LONG_SENTENCE_WORDS) return sentence;
  return `${tokens.slice(0, LONG_SENTENCE_WORDS).join(" ")}…`;
}

function quoteOf(text: string): string {
  return sentences(text)
    .slice(0, 3)
    .map(shorten)
    .join(" ");
}

function marksOf(text: string): HookMark[] {
  const found: HookMark[] = [];
  const lines = sentences(text);
  if (lines.some((line) => line.endsWith("?"))) found.push("question");
  if (lines[0] && GREETING.test(lines[0])) found.push("greeting");
  if (INTRO.test(text)) found.push("intro");
  if (THROAT.test(text)) found.push("throat");
  if (PROMISE.test(text)) found.push("promise");
  if (STAKES.test(text)) found.push("stakes");
  if (SCENE_PHRASE.test(text) || lines.some((line) => SCENE_YOU.test(line))) found.push("scene");
  if (SETTING.test(text)) found.push("setting");
  if (TENSION.test(text)) found.push("tension");
  return found;
}

function underNewVideoAge(publishedAt: string | undefined, readAt: string | undefined): boolean {
  if (!publishedAt || !readAt) return false;
  const read = Date.parse(readAt);
  const at = Date.parse(publishedAt);
  if (!Number.isFinite(read) || !Number.isFinite(at)) return false;
  return (read - at) / DAY_MS < NEW_VIDEO.minAgeDays;
}

function openingOf(video: Video): { text: string; startSeconds?: number; estimatedFromWordCount?: true } | undefined {
  const filed = usableFileTranscript(video);
  if (!filed) return undefined;
  if (filed.kind === "segments") {
    const inHook = filed.segments.filter((segment: TranscriptSegment) => typeof segment.startSeconds === "number" && Number.isFinite(segment.startSeconds) && segment.startSeconds < VIDEO_TEARDOWN.hookSeconds);
    if (inHook.length > 0) {
      const text = cleanOpening(inHook.map((segment) => segment.text).join(" "));
      if (words(text).length === 0) return undefined;
      const start = inHook[0]?.startSeconds;
      return { text, ...(typeof start === "number" ? { startSeconds: start } : {}) };
    }
  }
  const duration = video.durationSeconds;
  const source = filed.kind === "segments" ? filed.segments.map((segment) => segment.text).join(" ") : filed.text;
  const cleaned = cleanOpening(source);
  if (duration === undefined || duration <= 0 || words(cleaned).length === 0) return undefined;
  const tokens = cleaned.split(/\s+/).filter(Boolean);
  const cut = Math.max(1, Math.ceil(tokens.length * (VIDEO_TEARDOWN.hookSeconds / duration)));
  const text = tokens.slice(0, cut).join(" ");
  if (words(text).length === 0) return undefined;
  return { text, estimatedFromWordCount: true };
}

function longForm(video: Video): boolean {
  return !(isShortVideo(video));
}

function countMarks(group: readonly HookVideo[]): Record<HookMark, number> {
  const counts = emptyCounts();
  for (const video of group) for (const mark of video.marks) counts[mark] += 1;
  return counts;
}

function calloutFor(top: Record<HookMark, number>, bottom: Record<HookMark, number>, topN: number, bottomN: number): { en: string; vi: string } {
  const linesEn: string[] = [];
  const linesVi: string[] = [];
  const say = (mark: HookMark, enTop: string, enBottom: string, viTop: string, viBottom: string) => {
    if (top[mark] === bottom[mark]) return;
    if (top[mark] > 0) linesEn.push(`Top openings ${enTop}, seen in ${top[mark]} of ${topN}.`);
    if (bottom[mark] > 0) linesEn.push(`Bottom openings ${enBottom}, seen in ${bottom[mark]} of ${bottomN}.`);
    if (top[mark] > 0) linesVi.push(`Mở đầu nhóm cao ${viTop}, thấy ở ${top[mark]} trên ${topN} video.`);
    if (bottom[mark] > 0) linesVi.push(`Mở đầu nhóm thấp ${viBottom}, thấy ở ${bottom[mark]} trên ${bottomN} video.`);
  };
  say("question", "ask a question", "ask a question", "đặt câu hỏi", "đặt câu hỏi");
  say("greeting", "greet the viewer", "greet the viewer", "chào người xem", "chào người xem");
  say("intro", "introduce the channel or the video", "introduce the channel or the video", "giới thiệu kênh hoặc video", "giới thiệu kênh hoặc video");
  say("throat", "start with a filler phrase", "start with a filler phrase", "mở bằng cụm đệm", "mở bằng cụm đệm");
  say("promise", "promise what the viewer will see", "promise what the viewer will see", "hứa điều người xem sẽ thấy", "hứa điều người xem sẽ thấy");
  say("stakes", "name a problem or a stake", "name a problem or a stake", "nêu một vấn đề", "nêu một vấn đề");
  say("scene", "open on a scene", "open on a scene", "mở bằng một cảnh", "mở bằng một cảnh");
  say("setting", "name a time or a place", "name a time or a place", "nêu thời gian hoặc nơi chốn", "nêu thời gian hoặc nơi chốn");
  say("tension", "open on tension", "open on tension", "mở bằng sự căng", "mở bằng sự căng");
  if (linesEn.length === 0) {
    return {
      en: "The openings that were read do not show a clear difference on these checks.",
      vi: "Các đoạn mở đầu đã đọc không cho thấy khác biệt rõ trên các điểm kiểm này.",
    };
  }
  return { en: linesEn.join(" "), vi: linesVi.join(" ") };
}

/** Rank readable openings and compare the top group with the bottom group. */
export function hookComparison(snapshot: ChannelSnapshot, teardown: ChannelTeardown): HookComparison {
  const ratios = new Map(teardown.usualLevel.videos.map((video) => [video.id, video.ratio] as const));
  const readAt = teardown.readAt ?? snapshot.fetchedAt;
  const pool: Array<HookVideo & { tooNew: boolean }> = [];
  for (const video of snapshot.videos) {
    if (!longForm(video) || video.views === undefined) continue;
    const opening = openingOf(video);
    if (!opening) continue;
    const quote = quoteOf(opening.text);
    if (!quote) continue;
    const ratio = teardown.usualLevel.measured ? ratios.get(video.id) : undefined;
    pool.push({
      id: video.id,
      title: video.title,
      views: video.views,
      ...(ratio !== undefined ? { ratio } : {}),
      quote,
      ...(opening.startSeconds !== undefined ? { startSeconds: opening.startSeconds } : {}),
      ...(opening.estimatedFromWordCount ? { estimatedFromWordCount: true as const } : {}),
      marks: marksOf(opening.text),
      tooNew: underNewVideoAge(video.publishedAt, readAt),
    });
  }
  if (pool.length < 2) return quiet(pool.length);

  const rankedByRatio = teardown.usualLevel.measured && pool.filter((video) => video.ratio !== undefined).length >= 2;
  pool.sort((a, b) => {
    if (rankedByRatio) {
      const ar = a.ratio ?? -1;
      const br = b.ratio ?? -1;
      if (br !== ar) return br - ar;
    }
    if (b.views !== a.views) return b.views - a.views;
    return a.id.localeCompare(b.id);
  });

  const size = Math.min(3, Math.floor(pool.length / 2));
  const top = pool.slice(0, size).map(({ tooNew: _tooNew, ...video }) => video);
  const topIds = new Set(top.map((video) => video.id));
  const mature = pool.filter((video) => !video.tooNew && !topIds.has(video.id));
  if (mature.length < size) {
    // Say how many openings were left after the top ones, so a channel with years of uploads does not read as new.
    const rest = pool.length - size;
    return quiet(pool.length, {
      en: `${TOO_FEW_EN.replace(/\.$/, "")}: outside the top ${size}, ${mature.length} of ${rest} readable ${rest === 1 ? "opening is" : "openings are"} from videos older than 7 days, ${size} needed.`,
      vi: `${TOO_FEW_VI.replace(/\.$/, "")}: cần ${size} mở đầu đọc được từ video đăng hơn 7 ngày ngoài nhóm đầu, mới có ${mature.length} (trong ${rest} mở đầu còn lại).`,
    });
  }
  const bottom = mature.slice(mature.length - size).reverse().map(({ tooNew: _tooNew, ...video }) => video);
  const topMarks = countMarks(top);
  const bottomMarks = countMarks(bottom);
  const hasRatio = [...top, ...bottom].some((video) => video.ratio !== undefined);
  return {
    measured: true,
    readable: pool.length,
    heading: {
      en: `Top ${size} vs Bottom ${size}`,
      vi: `Top ${size} so với ${size} video thấp nhất`,
    },
    top,
    bottom,
    marks: { top: topMarks, bottom: bottomMarks },
    callout: calloutFor(topMarks, bottomMarks, top.length, bottom.length),
    ...(hasRatio ? { estimate: { en: ESTIMATE_EN, vi: ESTIMATE_VI } } : {}),
  };
}

function ratioText(ratio: number): string {
  return `${ratioShown(ratio).toFixed(1)}×`;
}

function videoLine(video: HookVideo, lang: "en" | "vi"): string {
  const views = video.views.toLocaleString("en-US");
  const ratio = video.ratio !== undefined ? (lang === "vi" ? `, ${ratioText(video.ratio)} mức thường ngày` : `, ${ratioText(video.ratio)} the usual level`) : "";
  const viewsText = lang === "vi" ? `${views} lượt xem` : `${views} views`;
  const estimated = video.estimatedFromWordCount ? (lang === "vi" ? " Ước tính từ số từ." : " Estimated from word count.") : "";
  return `${video.title} (${viewsText}${ratio}): ${video.quote}${estimated}`;
}

/** Markdown lines for a measured comparison. Empty when the section is omitted. */
export function hookComparisonMarkdown(comparison: HookComparison | undefined, lang: "en" | "vi" = "en"): string[] {
  if (comparison?.note && !comparison.measured) {
    const vi = lang === "vi";
    return [vi ? "## Mở đầu video" : "## Opening hooks", "", vi ? comparison.note.vi : comparison.note.en, ""];
  }
  if (!comparison?.measured) return [];
  const vi = lang === "vi";
  const lines = [
    vi ? "## Mở đầu video" : "## Opening hooks",
    "",
    vi ? comparison.heading.vi : comparison.heading.en,
    "",
    vi ? comparison.callout.vi : comparison.callout.en,
    "",
    vi ? "### Nhóm cao" : "### Top",
    "",
    ...comparison.top.map((video) => `- ${videoLine(video, lang)}`),
    "",
    vi ? "### Nhóm thấp" : "### Bottom",
    "",
    ...comparison.bottom.map((video) => `- ${videoLine(video, lang)}`),
    "",
  ];
  if (comparison.estimate) lines.push(vi ? comparison.estimate.vi : comparison.estimate.en, "");
  lines.push(vi ? "Tương quan, không phải nguyên nhân." : "Correlation, not cause.", "");
  return lines;
}

export { MARKS as HOOK_MARKS };
