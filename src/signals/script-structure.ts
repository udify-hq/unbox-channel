import { SCRIPT_STRUCTURE as S, SHORTS_MAX_SECONDS } from "../config.ts";
import { usableFileTranscript } from "../ingest/transcripts.ts";
import { median } from "../stats.ts";
import { words } from "../text.ts";
import type { ChannelTeardown } from "../teardown.ts";
import type { ChannelSnapshot, TranscriptSegment, Video } from "../types.ts";

/**
 * Script structure (spec: design/specs/2026-12-21-patterns-summary-script-structure.md, part C).
 * Snapshot and teardown in. No network, no clock, no model. Every number is a count, a median or a share.
 * It describes how the channel's scripts are built. It does not say what to copy or avoid, and it quotes nothing.
 */

export type ScriptFormat = "list" | "chapters" | "story";
export type ScriptEnding = "tease" | "summary" | "cut";

export interface ScriptVideo {
  id: string;
  title: string;
  ratio?: number;
  format: ScriptFormat;
  /** Where the sections came from: the description's chapter lines or markers in the transcript. */
  source: "chapters" | "transcript";
  sections: number;
  /** Median minutes between section starts, one decimal. Absent with fewer than 2 sections. */
  sectionMinutes?: number;
  promiseSeconds?: number;
  rehooksPer5?: number;
  /** Where the first call to subscribe, like or comment falls, as a share of the runtime (0 to 1). */
  ctaShare?: number;
  ending: ScriptEnding;
  wordsPerMinute: number;
}

export interface ScriptStructure {
  measured: boolean;
  /** The 3-transcript and 3-chapter floors stay provisional until calibration. Printed sentences do not add the word. */
  provisional: boolean;
  readable: number;
  notMeasured?: { en: string; vi: string };
  videos: ScriptVideo[];
  lines: { id: string; en: string; vi: string }[];
  /** Top vs bottom by views relative to the usual level. Only measures where the two sides differ. */
  comparison: { id: string; en: string; vi: string }[];
}

type Timed = { startSeconds: number; text: string };

const CHAPTER = /^\s*\(?((?:\d{1,2}:)?\d{1,2}:\d{2})\)?\s*[-–—:]?\s+\S/;
const NUMBERED = /(?:\bnumber|#)\s?(?:\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)\b|\bthe (?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth) (?:one|thing|part|reason|step|tip|mistake)\b|\b(?:số|thứ) (?:\d{1,2}|một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười)\b/i;
const TURN = /^(?:next\b|but here's|but here is|finally\b|so what\b|tiếp theo|nhưng mà|cuối cùng)/i;
const PROMISE = /\b(?:in this video|by the end|here's why|here is why|i'm going to show|i will show|you'll learn|you will learn|you will know|you'll know|trong video này|đến cuối video)\b/i;
const CTA = /\b(?:subscribe|hit (?:the )?like|like (?:this|the) video|comment below|in the comments|đăng ký|bấm thích|bình luận bên dưới)\b/i;
const TEASE = /\b(?:next video|next week|see you|on screen|watch this one|another video|video tiếp theo|hẹn gặp)\b/i;
const SUMMARY = /\b(?:to recap|in summary|to sum up|in short|recap|tóm lại)\b/i;

const FORMAT_EN: Record<ScriptFormat, string> = { list: "list", chapters: "chapters", story: "story" };
const FORMAT_VI: Record<ScriptFormat, string> = { list: "danh sách", chapters: "chương", story: "kể liền một mạch" };

function clock(seconds: number): string {
  const r = Math.round(seconds);
  return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, "0")}`;
}

function oneDecimal(x: number): number {
  return Math.round(x * 10) / 10;
}

function seconds(stamp: string): number {
  return stamp.split(":").reduce((total, part) => total * 60 + Number(part), 0);
}

/** Chapter starts from the description, when it lists at least S.minChapters lines that start at 0:00. */
function chapterStarts(description: string | undefined): number[] | undefined {
  if (!description) return undefined;
  const starts = description
    .split(/\r?\n/)
    .map((line) => CHAPTER.exec(line)?.[1])
    .filter((stamp): stamp is string => stamp !== undefined)
    .map(seconds);
  if (starts.length < S.minChapters || starts[0] !== 0) return undefined;
  for (let i = 1; i < starts.length; i += 1) if (starts[i]! <= starts[i - 1]!) return undefined;
  return starts;
}

/** Marker starts, keeping one per S.markerGapSeconds. */
function starts(segments: readonly Timed[], pattern: RegExp): number[] {
  const out: number[] = [];
  for (const segment of segments) {
    if (!pattern.test(segment.text)) continue;
    const at = segment.startSeconds;
    if (out.length > 0 && at - out[out.length - 1]! < S.markerGapSeconds) continue;
    out.push(at);
  }
  return out;
}

function gapMinutes(list: readonly number[]): number | undefined {
  if (list.length < 2) return undefined;
  const gaps = list.slice(1).map((at, i) => at - list[i]!);
  const mid = median(gaps);
  return mid === undefined ? undefined : oneDecimal(mid / 60);
}

function measureVideo(video: Video, ratio: number | undefined): ScriptVideo | undefined {
  if (video.durationSeconds === undefined || video.durationSeconds <= SHORTS_MAX_SECONDS) return undefined;
  const filed = usableFileTranscript(video);
  if (!filed || filed.kind !== "segments") return undefined;
  const segments: Timed[] = filed.segments.flatMap((segment: TranscriptSegment) =>
    typeof segment.startSeconds === "number" && Number.isFinite(segment.startSeconds) ? [{ startSeconds: segment.startSeconds, text: segment.text }] : [],
  );
  if (segments.length === 0) return undefined;
  const duration = video.durationSeconds;
  const chapters = chapterStarts(video.description);
  const numbered = starts(segments, NUMBERED);
  const turns = starts(segments, TURN);
  let format: ScriptFormat;
  let source: ScriptVideo["source"];
  let sectionStarts: number[];
  if (chapters) {
    format = "chapters";
    source = "chapters";
    sectionStarts = chapters;
  } else if (numbered.length >= S.minListItems) {
    format = "list";
    source = "transcript";
    sectionStarts = numbered;
  } else {
    format = "story";
    source = "transcript";
    sectionStarts = turns;
  }
  const promise = segments.find((segment) => PROMISE.test(segment.text));
  const after = segments.filter((segment) => segment.startSeconds >= S.rehookAfterSeconds && (segment.text.includes("?") || TURN.test(segment.text)));
  const cta = segments.find((segment) => CTA.test(segment.text));
  const tail = segments
    .filter((segment) => segment.startSeconds >= duration - S.endingSeconds)
    .map((segment) => segment.text)
    .join(" ");
  const ending: ScriptEnding = TEASE.test(tail) ? "tease" : SUMMARY.test(tail) ? "summary" : "cut";
  const totalWords = segments.reduce((sum, segment) => sum + words(segment.text).length, 0);
  const sectionMinutes = gapMinutes(sectionStarts);
  return {
    id: video.id,
    title: video.title,
    ...(ratio !== undefined ? { ratio } : {}),
    format,
    source,
    sections: sectionStarts.length,
    ...(sectionMinutes !== undefined ? { sectionMinutes } : {}),
    ...(promise ? { promiseSeconds: promise.startSeconds } : {}),
    rehooksPer5: oneDecimal(after.length / (duration / 300)),
    ...(cta ? { ctaShare: Math.round((cta.startSeconds / duration) * 100) / 100 } : {}),
    ending,
    wordsPerMinute: Math.round(totalWords / (duration / 60)),
  };
}

function formatCounts(videos: readonly ScriptVideo[], lang: "en" | "vi"): string {
  const names = lang === "vi" ? FORMAT_VI : FORMAT_EN;
  return (["list", "chapters", "story"] as const)
    .map((format) => [format, videos.filter((item) => item.format === format).length] as const)
    .filter(([, n]) => n > 0)
    .map(([format, n]) => (lang === "vi" ? `${names[format]} ở ${n} trên ${videos.length}` : `${names[format]} in ${n} of ${videos.length}`))
    .join(", ");
}

function channelLines(videos: readonly ScriptVideo[]): ScriptStructure["lines"] {
  const m = videos.length;
  const lines: ScriptStructure["lines"] = [];
  lines.push({ id: "format", en: `Format: ${formatCounts(videos, "en")}.`, vi: `Dạng kịch bản: ${formatCounts(videos, "vi")}.` });
  const sectioned = videos.filter((item) => item.sections >= 2);
  if (sectioned.length > 0) {
    const sections = median(sectioned.map((item) => item.sections))!;
    const fromChapters = sectioned.filter((item) => item.source === "chapters").length;
    const fromMarkers = sectioned.length - fromChapters;
    lines.push({
      id: "sections",
      en: `Sections: median ${oneDecimal(sections)} per video (from description chapters in ${fromChapters}, transcript markers in ${fromMarkers}), seen in ${sectioned.length} of ${m}.`,
      vi: `Số đoạn: trung vị ${oneDecimal(sections)} đoạn mỗi video (từ chương trong mô tả ở ${fromChapters}, từ dấu hiệu trong bản chép lời ở ${fromMarkers}), thấy ở ${sectioned.length} trên ${m}.`,
    });
    const length = median(sectioned.flatMap((item) => (item.sectionMinutes !== undefined ? [item.sectionMinutes] : [])));
    if (length !== undefined) {
      lines.push({ id: "section-length", en: `Section length: median ${oneDecimal(length)} minutes.`, vi: `Độ dài mỗi đoạn: trung vị ${oneDecimal(length)} phút.` });
    }
  }
  const promised = videos.filter((item) => item.promiseSeconds !== undefined);
  lines.push(
    promised.length > 0
      ? {
          id: "promise",
          en: `Promise of what the video covers: seen in ${promised.length} of ${m}, median at ${clock(median(promised.map((item) => item.promiseSeconds!))!)}.`,
          vi: `Lời hứa về nội dung video: thấy ở ${promised.length} trên ${m}, trung vị ở mốc ${clock(median(promised.map((item) => item.promiseSeconds!))!)}.`,
        }
      : { id: "promise", en: `Promise of what the video covers: seen in 0 of ${m}.`, vi: `Lời hứa về nội dung video: thấy ở 0 trên ${m}.` },
  );
  const rehooks = median(videos.map((item) => item.rehooksPer5 ?? 0))!;
  lines.push({
    id: "rehooks",
    en: `Re-hooks (a question or a turn after the first ${S.rehookAfterSeconds} seconds): median ${oneDecimal(rehooks)} per 5 minutes.`,
    vi: `Móc giữ chân (câu hỏi hoặc câu chuyển ý sau ${S.rehookAfterSeconds} giây đầu): trung vị ${oneDecimal(rehooks)} lần mỗi 5 phút.`,
  });
  const asked = videos.filter((item) => item.ctaShare !== undefined);
  lines.push(
    asked.length > 0
      ? {
          id: "cta",
          en: `Call to subscribe, like or comment: seen in ${asked.length} of ${m}, the first one at a median of ${Math.round(median(asked.map((item) => item.ctaShare!))! * 100)}% of the runtime.`,
          vi: `Lời kêu gọi đăng ký, thích hoặc bình luận: thấy ở ${asked.length} trên ${m}, lần đầu ở trung vị ${Math.round(median(asked.map((item) => item.ctaShare!))! * 100)}% thời lượng.`,
        }
      : { id: "cta", en: `Call to subscribe, like or comment: seen in 0 of ${m}.`, vi: `Lời kêu gọi đăng ký, thích hoặc bình luận: thấy ở 0 trên ${m}.` },
  );
  const ends = (kind: ScriptEnding) => videos.filter((item) => item.ending === kind).length;
  lines.push({
    id: "ending",
    en: `Ending (last ${S.endingSeconds} seconds): next-video tease in ${ends("tease")} of ${m}, summary in ${ends("summary")} of ${m}, plain cut in ${ends("cut")} of ${m}.`,
    vi: `Kết thúc (${S.endingSeconds} giây cuối): nhắc video tiếp theo ở ${ends("tease")} trên ${m}, tóm tắt ở ${ends("summary")} trên ${m}, dừng thẳng ở ${ends("cut")} trên ${m}.`,
  });
  const pace = median(videos.map((item) => item.wordsPerMinute))!;
  lines.push({ id: "pace", en: `Narration pace: median ${Math.round(pace)} words per minute.`, vi: `Tốc độ lời dẫn: trung vị ${Math.round(pace)} từ mỗi phút.` });
  return lines;
}

function compare(videos: readonly ScriptVideo[]): ScriptStructure["comparison"] {
  const size = Math.min(3, Math.floor(videos.length / 2));
  if (size < 1) return [];
  const ranked = [...videos].sort((a, b) => (b.ratio ?? -1) - (a.ratio ?? -1));
  const top = ranked.slice(0, size);
  const bottom = ranked.slice(ranked.length - size);
  const checks: Array<[string, string, string, (item: ScriptVideo) => boolean]> = [
    ["list", "List format", "Dạng danh sách", (item) => item.format === "list"],
    ["chapters", "Chapters in the description", "Chương trong mô tả", (item) => item.format === "chapters"],
    ["promise", "Promise in the script", "Lời hứa nội dung", (item) => item.promiseSeconds !== undefined],
    ["cta", "Call to subscribe, like or comment", "Lời kêu gọi đăng ký, thích hoặc bình luận", (item) => item.ctaShare !== undefined],
    ["tease", "Next-video tease at the end", "Nhắc video tiếp theo ở cuối", (item) => item.ending === "tease"],
  ];
  const out: ScriptStructure["comparison"] = [];
  for (const [id, en, vi, has] of checks) {
    const a = top.filter(has).length;
    const b = bottom.filter(has).length;
    if (a === b) continue;
    out.push({
      id,
      en: `${en}: top ${size} videos ${a} of ${size}, bottom ${size} videos ${b} of ${size}.`,
      vi: `${vi}: ${size} video đứng đầu ${a} trên ${size}, ${size} video thấp nhất ${b} trên ${size}.`,
    });
  }
  if (out.length === 0) {
    out.push({ id: "none", en: "The top and bottom videos do not differ on these checks.", vi: "Các video đứng đầu và thấp nhất không khác nhau trên các điểm kiểm này." });
  }
  return out;
}

export function scriptStructure(snapshot: ChannelSnapshot, teardown: ChannelTeardown): ScriptStructure {
  const ratios = new Map(teardown.usualLevel.measured ? teardown.usualLevel.videos.map((video) => [video.id, video.ratio] as const) : []);
  const videos = snapshot.videos.flatMap((video) => {
    const measured = measureVideo(video, ratios.get(video.id));
    return measured ? [measured] : [];
  });
  if (videos.length < S.minTranscripts) {
    return {
      measured: false,
      provisional: S.provisional,
      readable: videos.length,
      notMeasured: {
        en: `Not measured: ${videos.length} readable transcripts, at least ${S.minTranscripts} needed.`,
        vi: `Chưa đo được: ${videos.length} bản chép lời đọc được, cần ít nhất ${S.minTranscripts}.`,
      },
      videos: [],
      lines: [],
      comparison: [],
    };
  }
  // Without ratios the comparison would rank by nothing measured, so it is left out.
  const comparison = videos.some((item) => item.ratio !== undefined) ? compare(videos) : [];
  return { measured: true, provisional: S.provisional, readable: videos.length, videos, lines: channelLines(videos), comparison };
}

/** One clause for the script prompt: the most common format, the section length and the promise time. */
export function scriptStructureNote(part: ScriptStructure | undefined): { en: string; vi: string } | undefined {
  if (!part?.measured) return undefined;
  const m = part.videos.length;
  const counts = (["list", "chapters", "story"] as const).map((format) => [format, part.videos.filter((item) => item.format === format).length] as const);
  const [format, n] = counts.reduce((best, item) => (item[1] > best[1] ? item : best));
  const en = [`${FORMAT_EN[format]} in ${n} of ${m} videos`];
  const vi = [`dạng ${FORMAT_VI[format]} ở ${n} trên ${m} video`];
  const length = median(part.videos.flatMap((item) => (item.sectionMinutes !== undefined ? [item.sectionMinutes] : [])));
  if (length !== undefined) {
    en.push(`a section about every ${oneDecimal(length)} minutes`);
    vi.push(`khoảng ${oneDecimal(length)} phút một đoạn`);
  }
  const promised = part.videos.flatMap((item) => (item.promiseSeconds !== undefined ? [item.promiseSeconds] : []));
  if (promised.length > 0) {
    en.push(`a promise of what the video covers at a median of ${clock(median(promised)!)}`);
    vi.push(`lời hứa nội dung ở mốc trung vị ${clock(median(promised)!)}`);
  }
  return { en: `Measured structure of this channel's scripts: ${en.join(", ")}.`, vi: `Cấu trúc kịch bản đã đo của kênh: ${vi.join(", ")}.` };
}

export function scriptStructureMarkdown(part: ScriptStructure | undefined, lang: "en" | "vi" = "en"): string[] {
  // A run that read no transcript at all has nothing to say about scripts, so the section is left out.
  if (!part || part.readable === 0) return [];
  const vi = lang === "vi";
  const head = vi ? "## Cấu trúc kịch bản" : "## Script structure";
  if (!part.measured) return [head, "", vi ? part.notMeasured!.vi : part.notMeasured!.en, ""];
  const out = [head, "", vi ? `Đo trên ${part.readable} bản chép lời đọc được.` : `Measured on ${part.readable} readable transcripts.`, ""];
  out.push(...part.lines.map((line) => `- ${vi ? line.vi : line.en}`), "");
  if (part.comparison.length > 0) {
    out.push(vi ? "So video đứng đầu với video thấp nhất, xếp theo lượt xem so với mức thường ngày." : "Top vs bottom videos, ranked by views relative to the usual level.", "");
    out.push(...part.comparison.map((line) => `- ${vi ? line.vi : line.en}`), "");
  }
  out.push(vi ? "Tương quan, không phải nguyên nhân." : "Correlation, not cause.", "");
  return out;
}
