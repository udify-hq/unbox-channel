import { cadenceBigVi, lineLabel, traitContext } from "../report/wording.ts";
import { ratioShown } from "../stats.ts";
import type { ChannelTeardown } from "../teardown.ts";
import type { HookMark } from "./hook-comparison.ts";

/**
 * "In short": three lines at the top of the report (spec: design/specs/2026-12-21-patterns-summary-script-structure.md, part B).
 * Each line copies a number the teardown already computed. No new number, no threshold, no network, no model.
 * The lines describe what was measured. They do not say what to copy or avoid.
 */

export interface InShortLine {
  id: "top" | "pattern" | "viewers";
  en: string;
  vi: string;
}

const NONE_EN = "no clear pattern yet.";
const NONE_VI = "chưa thấy mẫu rõ.";
const ESTIMATE_EN = "Our estimate, not YouTube's numbers.";
const ESTIMATE_VI = "Ước tính của Unbox, không phải số của YouTube.";

const MARKS: Array<[HookMark, string, string]> = [
  ["question", "ask a question", "đặt câu hỏi"],
  ["greeting", "greet the viewer", "chào người xem"],
  ["intro", "introduce the channel or the video", "giới thiệu kênh hoặc video"],
  ["throat", "start with a filler phrase", "mở bằng cụm đệm"],
  ["promise", "promise what the viewer will see", "hứa điều người xem sẽ thấy"],
  ["stakes", "name a problem or a stake", "nêu một vấn đề"],
  ["scene", "open on a scene", "mở bằng một cảnh"],
  ["setting", "name a time or a place", "nêu thời gian hoặc nơi chốn"],
  ["tension", "open on tension", "mở bằng sự căng"],
];

function clock(s: number): string {
  const r = Math.round(s);
  const h = Math.floor(r / 3600);
  const m = Math.floor((r % 3600) / 60);
  const sec = String(r % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

function traitVi(t: ChannelTeardown, id: string): string {
  try {
    return lineLabel(id, traitContext(t, id));
  } catch {
    return "một đặc điểm tiêu đề";
  }
}

function topLine(t: ChannelTeardown): InShortLine {
  const lead = { en: "What the top videos share: ", vi: "Điểm chung của các video đứng đầu: " };
  const trait = t.topVsRest.measured
    ? [...t.topVsRest.traits].filter((item) => item.reported).sort((a, b) => b.differencePoints - a.differencePoints)[0]
    : undefined;
  if (trait) {
    return {
      id: "top",
      en: `${lead.en}${trait.label}, ${trait.top[0]} of ${trait.top[1]} top videos vs ${trait.rest[0]} of ${trait.rest[1]} others.`,
      vi: `${lead.vi}${traitVi(t, trait.id)}, ${trait.top[0]} trên ${trait.top[1]} video đứng đầu so với ${trait.rest[0]} trên ${trait.rest[1]} video còn lại.`,
    };
  }
  const hooks = t.hookComparison;
  if (hooks?.measured) {
    let best: { en: string; vi: string; top: number; bottom: number } | undefined;
    for (const [mark, en, vi] of MARKS) {
      const top = hooks.marks.top[mark];
      const bottom = hooks.marks.bottom[mark];
      if (top <= bottom || top <= 0) continue;
      if (!best || top > best.top) best = { en, vi, top, bottom };
    }
    if (best) {
      const topN = hooks.top.length;
      const bottomN = hooks.bottom.length;
      return {
        id: "top",
        en: `${lead.en}top openings ${best.en} in the first 30 seconds, ${best.top} of ${topN} vs ${best.bottom} of ${bottomN} bottom openings.`,
        vi: `${lead.vi}trong 30 giây đầu, mở đầu nhóm cao ${best.vi}, ${best.top} trên ${topN} so với ${best.bottom} trên ${bottomN} ở nhóm thấp.`,
      };
    }
  }
  const breakout = t.channelDna?.breakout;
  if (breakout?.ratio !== undefined) {
    const ratio = `${ratioShown(breakout.ratio).toFixed(1)}×`;
    return {
      id: "top",
      en: `${lead.en}${NONE_EN} One video reached ${ratio} the channel's usual views ("${breakout.title}"). ${ESTIMATE_EN}`,
      vi: `${lead.vi}${NONE_VI} Một video đạt ${ratio} mức lượt xem thường ngày của kênh ("${breakout.title}"). ${ESTIMATE_VI}`,
    };
  }
  return {
    id: "top",
    en: `${lead.en}${NONE_EN} Top videos and the rest could not be compared.`,
    vi: `${lead.vi}${NONE_VI} Chưa so được video đứng đầu với phần còn lại.`,
  };
}

function formulaLine(t: ChannelTeardown): InShortLine {
  const dna = t.channelDna ?? {};
  const en: string[] = [];
  const vi: string[] = [];
  if (dna.titlePattern) {
    en.push(`titles like ${dna.titlePattern.pattern} (seen in ${dna.titlePattern.seen} of ${dna.titlePattern.of} titles)`);
    vi.push(`tiêu đề kiểu ${dna.titlePattern.pattern} (thấy ở ${dna.titlePattern.seen} trên ${dna.titlePattern.of} tiêu đề)`);
  }
  if (dna.length) {
    en.push(`most videos ${clock(dna.length.q25)} to ${clock(dna.length.q75)} long`);
    vi.push(`phần lớn video dài ${clock(dna.length.q25)} đến ${clock(dna.length.q75)}`);
  }
  if (dna.cadence) {
    const days = Math.round(dna.cadence.medianGapDays);
    en.push(`uploads ${dna.cadence.wording.toLowerCase()}, about ${days} ${days === 1 ? "day" : "days"} apart`);
    vi.push(`nhịp đăng ${cadenceBigVi(dna.cadence.wording, days).toLowerCase()}, cách nhau khoảng ${days} ngày`);
  }
  if (en.length === 0) {
    return {
      id: "pattern",
      en: `Repeated pattern: ${NONE_EN} No repeated title frame, length range or upload cadence was measured.`,
      vi: `Khuôn lặp lại của kênh: ${NONE_VI} Chưa đo được khung tiêu đề lặp lại, khoảng độ dài hay nhịp đăng.`,
    };
  }
  return { id: "pattern", en: `Repeated pattern: ${en.join(", ")}.`, vi: `Khuôn lặp lại của kênh: ${vi.join(", ")}.` };
}

function viewersLine(t: ChannelTeardown): InShortLine {
  const part = t.viewerInsights;
  const lead = { en: "What viewers ask most: ", vi: "Người xem hỏi nhiều nhất: " };
  if (!part?.measured) {
    const off = (part?.notMeasured ?? "").includes("turned off");
    return {
      id: "viewers",
      en: `${lead.en}${off ? "comments are turned off." : "comments were not read."}`,
      vi: `${lead.vi}${off ? "bình luận đã tắt." : "chưa đọc bình luận."}`,
    };
  }
  const item = [...part.questions, ...part.requests].sort((a, b) => b.comments - a.comments)[0];
  if (!item) {
    return {
      id: "viewers",
      en: `${lead.en}${NONE_EN} No question or request repeats in the comments read.`,
      vi: `${lead.vi}${NONE_VI} Không câu hỏi hay yêu cầu nào lặp lại trong các bình luận đã đọc.`,
    };
  }
  const example = item.excerpts[0]?.text;
  return {
    id: "viewers",
    en: `${lead.en}${item.label} (${item.comments} comments)${example ? `, for example "${example}"` : "."}`,
    vi: `${lead.vi}${item.label} (${item.comments} bình luận)${example ? `, ví dụ "${example}"` : "."}`,
  };
}

/** A Keep line the report already prints: its sentence in each language and its count. */
export interface InShortKeep {
  en: string;
  vi: string;
  count: [number, number];
}

/**
 * The first line. With no measured difference between top videos and the rest, a Keep line the report
 * prints below is named, so the summary does not say "no clear pattern" above a list of patterns.
 */
function topOrKeepLine(t: ChannelTeardown, keep: InShortKeep | undefined): InShortLine {
  const top = topLine(t);
  if (!keep || !top.en.includes(NONE_EN)) return top;
  const [n, m] = keep.count;
  const en = keep.en.replace(/\.$/, "");
  const vi = keep.vi.replace(/\.$/, "");
  return {
    id: "top",
    en: `What the videos read share: ${en}, ${n} of ${m}. Top videos and the rest show no clear difference yet.`,
    vi: `Điểm chung của các video đã đọc: ${vi}, ${n} trên ${m}. Chưa thấy khác biệt rõ giữa video đứng đầu và phần còn lại.`,
  };
}

/** Always three lines, in this order. A line with nothing measured says so and why. */
export function inShort(t: ChannelTeardown, keep?: InShortKeep): InShortLine[] {
  return [topOrKeepLine(t, keep), formulaLine(t), viewersLine(t)];
}

export function inShortMarkdown(t: ChannelTeardown): string[] {
  return ["## In short", "", ...inShort(t).map((line) => `- ${line.en}`), ""];
}
