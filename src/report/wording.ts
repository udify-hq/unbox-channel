import { CHANNEL_TIER, INFLECTION, LENGTH, REPORT, THUMBNAILS, TOP_VS_REST, TOPICS, USUAL_LEVEL } from "../config.ts";
import type { ChannelTeardown } from "../teardown.ts";
import type { NotMeasuredCode } from "./unlock.ts";

/**
 * Vietnamese glossary for the HTML report (spec: design/specs/2026-12-08-vietnamese-report.md).
 * Keyed by the ids the report already stores. An id with no line throws: English is not a fallback.
 * H3_PHRASE is the H3-phrase column. LINE_LABEL is the Keep/Change label column.
 * The length-below-q25 label starts with a capital on purpose; its H3 phrase does not.
 */

/** The one escaping function for every string that comes from a snapshot. */
export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export const WEEKDAYS_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
export const WEEKDAYS_VI = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"] as const;

/** H3 phrases. Each one continues "{a} video {phrase}", so each starts with a lowercase letter. */
export const H3_PHRASE = {
  "words-short": "có tiêu đề từ 6 từ trở xuống",
  "words-long": "có tiêu đề từ 11 từ trở lên",
  number: "có một số trong tiêu đề",
  question: "có câu hỏi trong tiêu đề",
  you: 'nói với người xem ("you") trong tiêu đề',
  "caps-word": "có chữ viết hoa trong tiêu đề",
  brackets: "có ngoặc trong tiêu đề",
  "colon-or-dash": "có dấu hai chấm hoặc gạch ngang trong tiêu đề",
  "length-above-median": "dài hơn thời lượng đứng giữa của kênh",
  "length-below-q25": "nằm trong một phần tư video ngắn nhất của kênh",
  "thumb-bright": "có thumbnail sáng hơn mức thường của kênh",
  "thumb-dark": "có thumbnail tối hơn mức thường của kênh",
  "thumb-contrast": "có thumbnail tương phản cao so với kênh này",
  "thumb-hue": "có thumbnail chủ yếu {name}",
  "thumb-text": "dùng chữ lớn trên thumbnail (ước tính)",
  "thumb-big-shape": "có một mảng lớn trên thumbnail",
  "thumb-family": "có thumbnail trong nhóm {id} (cùng bố cục, perceptual hash)",
  "thumb-label": "có thumbnail cho thấy: {token}",
  topic: "nằm trong nhóm '{name}'",
  frame: 'dùng khung tiêu đề "{pattern}"',
} as const;

/** Keep and Change labels. Each one names the surface the pattern repeats on. */
export const LINE_LABEL = {
  "words-short": "Tiêu đề: 6 từ trở xuống",
  "words-long": "Tiêu đề: 11 từ trở lên",
  number: "Tiêu đề: Có chứa con số",
  question: "Tiêu đề: Dạng câu hỏi",
  you: 'Tiêu đề: Gọi thẳng người xem ("you")',
  "caps-word": "Tiêu đề: Có từ viết hoa",
  brackets: "Tiêu đề: Có ngoặc",
  "colon-or-dash": "Tiêu đề: Dấu hai chấm hoặc gạch ngang",
  "length-above-median": "Thời lượng: Dài hơn mức giữa của kênh",
  "length-below-q25": "Thời lượng: Thuộc nhóm 25% video ngắn nhất",
  "thumb-bright": "Thumbnail: Sáng hơn mức thường",
  "thumb-dark": "Thumbnail: Tối hơn mức thường",
  "thumb-contrast": "Thumbnail: Tương phản cao hơn mức thường",
  "thumb-text": "Thumbnail: Chữ lớn (ước tính)",
  "thumb-big-shape": "Thumbnail: Một mảng lớn",
  "thumb-family-line": "Thumbnail: Cùng bố cục (perceptual hash)",
  frame: 'Tiêu đề: Dùng khung "{pattern}"',
} as const;

export type LineSurface = "title" | "thumbnail" | "length" | "topic" | "script" | "cadence" | "visual";

const TITLE_TRAIT = /^(words-short|words-long|number|question|you|caps-word|brackets|colon-or-dash|frame:)/;
const EN_SURFACED = /^(Title|Thumbnail|Length|Topic|Transcript|Script|Cadence|Visual): /;
const VI_SURFACED = /^(Tiêu đề|Thumbnail|Thời lượng|Chủ đề|Kịch bản \/ Mở đầu|Lịch đăng|Hình ảnh): /;

const EN_TRAIT: Record<string, string> = {
  "words-short": "Title: 6 words or fewer",
  "words-long": "Title: 11 words or more",
  number: "Title: Contains a number",
  question: "Title: Question",
  you: 'Title: Direct "you"',
  "caps-word": "Title: All-caps word",
  brackets: "Title: Brackets",
  "colon-or-dash": "Title: Colon or dash",
  "length-above-median": "Length: Longer than channel median",
  "length-below-q25": "Length: Shortest 25% of channel",
  "thumb-bright": "Thumbnail: Brighter than usual",
  "thumb-dark": "Thumbnail: Darker than usual",
  "thumb-contrast": "Thumbnail: Higher contrast than usual",
  "thumb-text": "Thumbnail: Large text (estimated)",
  "thumb-big-shape": "Thumbnail: One big shape",
};

const BADGE_EN: Record<LineSurface, string> = {
  title: "Title",
  thumbnail: "Thumbnail",
  length: "Length",
  topic: "Topic",
  script: "Script",
  cadence: "Cadence",
  visual: "Visual",
};

const BADGE_VI: Record<LineSurface, string> = {
  title: "Tiêu đề",
  thumbnail: "Thumbnail",
  length: "Thời lượng",
  topic: "Chủ đề",
  script: "Kịch bản",
  cadence: "Lịch đăng",
  visual: "Hình ảnh",
};

export interface PhraseContext {
  pattern?: string;
  topicName?: string;
}

function missing(id: string): never {
  throw new Error(`no Vietnamese line for ${id}`);
}

const hueVi = (name: string) => (name === "dark" ? "tối" : name === "light grey" ? "xám nhạt" : name);

const fill = (template: string, vars: Record<string, string | undefined>, id: string): string =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => vars[key] ?? missing(id));

/** The H3 phrase for a trait id. Dynamic ids take the published name, the family id, or the measured pattern. */
export function h3Phrase(id: string, ctx: PhraseContext = {}): string {
  if (id.startsWith("thumb-hue:")) return fill(H3_PHRASE["thumb-hue"], { name: hueVi(id.slice("thumb-hue:".length)) }, id);
  if (id.startsWith("thumb-family:")) return fill(H3_PHRASE["thumb-family"], { id: id.slice("thumb-family:".length) }, id);
  if (id.startsWith("thumb-label:")) return fill(H3_PHRASE["thumb-label"], { token: id.slice("thumb-label:".length) }, id);
  if (id.startsWith("topic:")) return fill(H3_PHRASE.topic, { name: ctx.topicName }, id);
  if (id.startsWith("frame:")) return fill(H3_PHRASE.frame, { pattern: ctx.pattern }, id);
  if (Object.prototype.hasOwnProperty.call(H3_PHRASE, id)) {
    const phrase = H3_PHRASE[id as keyof typeof H3_PHRASE];
    if (!phrase.includes("{")) return phrase;
  }
  return missing(id);
}

/** The Keep or Change label for a trait id. */
export function lineLabel(id: string, ctx: PhraseContext = {}): string {
  if (id.startsWith("thumb-hue:")) return `Thumbnail: Chủ yếu ${hueVi(id.slice("thumb-hue:".length))}`;
  if (id.startsWith("thumb-family:")) return `Thumbnail: Trong nhóm ${id.slice("thumb-family:".length)} (cùng bố cục, perceptual hash)`;
  if (id.startsWith("thumb-label:")) return `Thumbnail: Cho thấy ${id.slice("thumb-label:".length)}`;
  if (id.startsWith("topic:")) return fill("Chủ đề: {name}", { name: ctx.topicName }, id);
  if (id.startsWith("frame:") || id === "frame") return fill(LINE_LABEL.frame, { pattern: ctx.pattern }, id);
  if (Object.prototype.hasOwnProperty.call(LINE_LABEL, id)) return LINE_LABEL[id as keyof typeof LINE_LABEL];
  return missing(id);
}

/** Where a Keep or Change line repeats. An id with no mapping has no surface. */
export function lineSurface(id: string, note?: string): LineSurface | undefined {
  const trait = id.startsWith("trait:") ? id.slice("trait:".length) : id;
  if (trait === "title-you" || trait === "frame" || trait === "title-frame" || TITLE_TRAIT.test(trait)) return "title";
  if (trait.startsWith("length-")) return "length";
  if (trait.startsWith("thumb-") || trait === "thumb-family" || trait === "thumbnail-family") return "thumbnail";
  if (trait.startsWith("topic:")) return "topic";
  if (trait.startsWith("visual-") || trait.startsWith("signature-") || trait.startsWith("layout-")) return "visual";
  if (trait.includes("cadence")) return "cadence";
  if (trait.startsWith("series-")) return note === "titles" || note === "tiêu đề" ? "title" : "script";
  if (trait.startsWith("keep:") || trait.startsWith("catchphrase-") || trait.startsWith("script-skeleton-") || trait.startsWith("premise-") || trait === "reads-out" || trait.startsWith("r3:")) return "script";
  return undefined;
}

export function surfaceBadge(id: string, lang: "en" | "vi", note?: string): string {
  const surface = lineSurface(id, note);
  if (!surface) return "";
  return lang === "vi" ? BADGE_VI[surface] : BADGE_EN[surface];
}

function quoted(text: string, pattern: RegExp): string | undefined {
  return pattern.exec(text)?.[1];
}

function englishTrait(id: string, text: string, t: ChannelTeardown | undefined): string | undefined {
  const trait = id.startsWith("trait:") ? id.slice("trait:".length) : id;
  if (EN_TRAIT[trait]) return EN_TRAIT[trait];
  if (trait.startsWith("thumb-hue:")) return `Thumbnail: Mostly ${trait.slice("thumb-hue:".length)}`;
  if (trait.startsWith("thumb-family:")) return `Thumbnail: In family ${trait.slice("thumb-family:".length)}`;
  if (trait.startsWith("thumb-label:")) return `Thumbnail: Shows ${trait.slice("thumb-label:".length)}`;
  if (trait.startsWith("topic:")) {
    const name = t ? traitContext(t, trait).topicName : undefined;
    const fromText = quoted(text, /^Group '(.+)'$/);
    return `Topic: ${name ?? fromText ?? trait.slice("topic:".length)}`;
  }
  if (trait.startsWith("frame:") || trait === "frame" || id === "title-frame" || id === "frame") {
    const pattern = quoted(text, /"([^"]*)"/) ?? (t && trait.startsWith("frame:") ? traitContext(t, trait).pattern : undefined);
    const rest = text.includes(", seen in") ? text.slice(text.indexOf(", seen in")) : "";
    return pattern ? `Title: Uses frame "${pattern}"${rest}` : `Title: ${text}`;
  }
  return undefined;
}

function withSurface(id: string, text: string, lang: "en" | "vi", note?: string): string {
  if ((lang === "en" ? EN_SURFACED : VI_SURFACED).test(text)) return text;
  const surface = lineSurface(id, note);
  if (!surface) return text;
  const prefix = lang === "vi"
    ? surface === "script" ? "Kịch bản / Mở đầu" : BADGE_VI[surface]
    : surface === "script" ? "Transcript" : BADGE_EN[surface];
  return `${prefix}: ${text}`;
}

/**
 * The printed Keep or Change line. Stored report text stays unchanged; this is the sentence a creator reads.
 * English names the surface. Vietnamese uses the glossary, which already names it.
 */
export function printedLine(id: string, text: string, lang: "en" | "vi", t?: ChannelTeardown, note?: string): string {
  if (lang === "vi") {
    if (VI_SURFACED.test(text)) return text;
    if (t) {
      try {
        return lineText(id, text, t);
      } catch {
        return withSurface(id, text, "vi", note);
      }
    }
    return withSurface(id, text, "vi", note);
  }
  if (EN_SURFACED.test(text)) return text;
  const trait = englishTrait(id, text, t);
  if (trait) return trait;
  if (id === "title-you") {
    const rest = text.includes("(") ? ` ${text.slice(text.indexOf("("))}` : "";
    return `Title: Direct "you"${rest}`;
  }
  if (id === "thumb-family" || id === "thumbnail-family") {
    const rest = text.includes(", seen in") ? text.slice(text.indexOf(", seen in")) : "";
    return `Thumbnail: Same layout family${rest}`;
  }
  if (id.startsWith("visual-")) return `Visual: ${text}`;
  if (id.startsWith("series-")) return withSurface(id, text, "en", note);
  if (id.startsWith("catchphrase-") || id.startsWith("keep:") || id.startsWith("script-skeleton-") || id.startsWith("premise-") || id === "reads-out" || id.startsWith("signature-") || id.startsWith("layout-") || id.startsWith("r3:")) {
    return withSurface(id, text, "en", note);
  }
  return withSurface(id, text, "en", note);
}

/** Topic keywords and the title-frame pattern already stored on the teardown. */
export function traitContext(t: ChannelTeardown, id: string): PhraseContext {
  if (id.startsWith("topic:")) {
    const group = t.topics.groups.find((g) => id === `topic:${g.id}`);
    return { topicName: group?.keywords.join(" · ") };
  }
  if (id.startsWith("frame:")) {
    const frame = t.titleForms.frames.find((f) => f.id === `frame-${id.slice("frame:".length)}`);
    return { pattern: frame?.pattern };
  }
  return {};
}

const FOOTAGE_VI: Record<string, string> = {
  stock: "Video chủ yếu dùng cảnh quay có sẵn",
  animation: "Video chủ yếu dùng hoạt hình",
  "ai-generated-look": "Video chủ yếu có vẻ ngoài kiểu AI, một vẻ ngoài",
  "screen-recording": "Video chủ yếu quay màn hình",
  "talking-head": "Video chủ yếu có người nói trước máy",
  maps: "Video chủ yếu hiện bản đồ",
  "text-cards": "Video chủ yếu dùng thẻ chữ",
};

const FRAMING_KEEP_VI: Record<string, string> = {
  "close-up": "Video chủ yếu quay cận cảnh",
  "wide-shot": "Video chủ yếu quay toàn cảnh",
  "split-screen": "Video chủ yếu chia đôi màn hình",
  "picture-in-picture": "Video chủ yếu dùng hình trong hình",
  "full-screen-text": "Video chủ yếu dùng chữ toàn màn hình",
};

const FRAMING_CHANGE_VI: Record<string, string> = {
  "close-up": "Khung hình cận cảnh",
  "wide-shot": "Khung hình toàn cảnh",
  "split-screen": "Khung hình chia đôi màn hình",
  "picture-in-picture": "Khung hình trong hình",
  "full-screen-text": "Khung hình chữ toàn màn hình",
};

const TEXT_VI: Record<string, string> = {
  "title-card": "Chữ trên hình chủ yếu là thẻ tiêu đề",
  caption: "Chữ trên hình chủ yếu là phụ đề",
  label: "Chữ trên hình chủ yếu là nhãn",
};

function hueNameFromSlug(slug: string): string {
  if (slug === "light-grey") return "light grey";
  if (slug === "dark") return "dark";
  const range = /^(\d+)-(\d+)$/.exec(slug);
  if (range) return `${range[1]}°–${range[2]}°`;
  return slug.replace(/-/g, " ");
}

function hueChangeVi(slug: string): string {
  const name = hueNameFromSlug(slug);
  if (/^\d+°–\d+°$/.test(name)) return `Hầu hết khung hình xem trước dùng dải màu ${name}`;
  return `Hầu hết khung hình xem trước trông ${hueVi(name)}`;
}

/** Vietnamese for a visual keep or change line. Unknown visual ids still fail closed. */
function visualLineText(id: string): string | undefined {
  if (id.startsWith("visual-keep-footage-")) return FOOTAGE_VI[id.slice("visual-keep-footage-".length)];
  if (id.startsWith("visual-keep-framing-")) return FRAMING_KEEP_VI[id.slice("visual-keep-framing-".length)];
  if (id.startsWith("visual-change-framing-")) return FRAMING_CHANGE_VI[id.slice("visual-change-framing-".length)];
  if (id.startsWith("visual-keep-text-")) return TEXT_VI[id.slice("visual-keep-text-".length)];
  if (id.startsWith("visual-change-hue-")) return hueChangeVi(id.slice("visual-change-hue-".length));
  return undefined;
}

/** How many thumbnails carry large text, in Vietnamese: the count first, never "chữ lớn trên 0 trên 15". */
export function largeTextVi(count: number, of: number): string {
  return count === 0 ? `không ảnh thu nhỏ nào có chữ lớn (0 trên ${of})` : `${count} trên ${of} ảnh thu nhỏ có chữ lớn`;
}

/** Vietnamese for a measured visual line printed in a blueprint ("Most frames look dark, seen in 6 of 10 videos."). */
export function visualLineVi(line: { id: string; text: string; seen?: number; of?: number }): string {
  const text = visualLineText(line.id);
  if (!text) return line.text;
  return typeof line.seen === "number" && typeof line.of === "number" ? `${text}, thấy ở ${line.seen} trên ${line.of} video.` : `${text}.`;
}

/** Vietnamese text of one Keep or Change line, from its id. */
export function lineText(id: string, english: string, t: ChannelTeardown): string {
  if (id === "title-you") return 'Tiêu đề: Gọi thẳng người xem ("you")';
  if (id.startsWith("catchphrase-")) {
    const match = /^Repeated in (\d+) videos: "([^"]+)"\.?$/.exec(english.replace(/, seen in [\s\S]*$/, ""));
    if (!match) return missing(id);
    return `Kịch bản / Mở đầu: Lặp lại trong ${match[1]} video: "${match[2]}".`;
  }
  if (id === "thumb-family" || id === "thumbnail-family") return LINE_LABEL["thumb-family-line"];
  if (id === "frame" || id === "title-frame") {
    const pattern = quoted(english, /"([^"]*)"/);
    if (!pattern) return missing(id);
    return lineLabel("frame", { pattern });
  }
  if (id.startsWith("trait:")) {
    const traitId = id.slice("trait:".length);
    return lineLabel(traitId, traitContext(t, traitId));
  }
  const visual = visualLineText(id);
  if (visual) return `Hình ảnh: ${visual}`;
  if (id.startsWith("series-")) {
    const name = quoted(english, /^Series name "([^"]+)"/);
    if (!name) return missing(id);
    const title = / titles\b/.test(english) || english.endsWith("titles.");
    return title ? `Tiêu đề: Tên series "${name}"` : `Kịch bản / Mở đầu: Tên series "${name}"`;
  }
  if (id.startsWith("script-skeleton-")) {
    const name = quoted(english, /^Script skeleton "([^"]+)"/);
    if (!name) return missing(id);
    return `Kịch bản / Mở đầu: Khung "${name}"`;
  }
  if (id.startsWith("premise-")) {
    const name = quoted(english, /^Emotional premise "([^"]+)"/);
    if (!name) return missing(id);
    return `Kịch bản / Mở đầu: Tiền đề cảm xúc "${name}"`;
  }
  if (id === "reads-out") return "Kịch bản / Mở đầu: Đọc tài liệu kênh không tự viết";
  if (id.startsWith("layout-")) {
    const name = quoted(english, /^Layout "([^"]+)"/);
    if (!name) return missing(id);
    return `Hình ảnh: Bố cục "${name}"`;
  }
  if (id.startsWith("signature-")) {
    const name = english.replace(/, seen in [\s\S]*$/, "").replace(/\.$/, "");
    if (!name) return missing(id);
    return `Hình ảnh: ${name}`;
  }
  return missing(id);
}

export function cadenceBigVi(big: string, gapDays: number): string {
  switch (big) {
    case "Daily":
      return "Hằng ngày";
    case "2–3 a week":
      return "2–3 lần một tuần";
    case "Weekly":
      return "Hằng tuần";
    case "Every 2 weeks":
      return "Hai tuần một lần";
    case "Monthly":
      return "Hằng tháng";
    default:
      if (big === `Every ${gapDays} days`) return `Mỗi ${gapDays} ngày`;
      return missing(big);
  }
}

export function cadenceSmallVi(detail: { weekday?: number; sameGaps: number; gaps: number; gapDays: number }): string {
  const day = detail.weekday !== undefined ? `${WEEKDAYS_VI[detail.weekday]}, ` : "";
  const apart = detail.gapDays === 1 ? "1 ngày" : `${detail.gapDays} ngày`;
  return `${day}${detail.sameGaps} trên ${detail.gaps} lần đăng gần nhất cách nhau ${apart}`;
}

/** The two cadence Not measured sentences, from the dated counts already on the teardown. */
export function cadenceMissingVi(t: ChannelTeardown): string {
  if (t.dated < REPORT.minDatedForCadence) return `${t.dated} video có ngày chính xác, cần ${REPORT.minDatedForCadence}`;
  const p = Math.round(REPORT.datedShareForCadence * 100);
  return `chưa tới ${p}% video dài có ngày chính xác (${t.dated} trên ${t.videos})`;
}

const PARTS: Record<string, string> = {
  "Views relative to the usual level": "Lượt xem so với mức thường ngày",
  "Recent videos": "Video mới",
  "Top videos vs the rest": "Video đứng đầu so với phần còn lại",
  "Title traits that depend on language": "Dạng tiêu đề phụ thuộc ngôn ngữ",
  "Topic groups": "Nhóm chủ đề",
  Thumbnails: "Thumbnail",
  "What thumbnails show": "Thumbnail cho thấy gì",
  "Length per period": "Thời lượng theo từng giai đoạn",
  Cadence: "Nhịp đăng",
  "Inflection point": "Điểm chuyển",
  "Labels and levels": "Nhãn và mức",
};

export function partVi(part: string): string {
  const vi = PARTS[part];
  if (!vi) return missing(part);
  return vi;
}

const strippedUsual = (t: ChannelTeardown) => (t.usualLevel.notMeasured ?? "").replace(/^Not measured: /, "");

/** The Not measured reason under a part, using counts already stored. No digit is read out of the English sentence. */
export function reasonVi(part: string, code: NotMeasuredCode, t: ChannelTeardown): string {
  if (code === "not-english") return 'tiêu đề không phải tiếng Anh, nên câu hỏi, chữ "you" và chữ viết hoa chưa được đo';
  if (code === "needs-agent") return "thumbnail chưa được gắn nhãn";
  if (code === "calibration") return 'mốc "gấp 3 lần" có thể được tinh chỉnh sau';
  if (code === "few-dated") return cadenceMissingVi(t);
  if (code === "too-recent") return `${t.usualLevel.excluded.tooRecentOrAgeUnknown} video chưa đủ ${USUAL_LEVEL.minAgeDays} ngày, hoặc chưa rõ tuổi, nên chưa được so`;
  if (code === "few-top") {
    const minTop = t.tier === "small" ? CHANNEL_TIER.smallMinTop : TOP_VS_REST.minTop;
    const minRest = t.tier === "small" ? CHANNEL_TIER.smallMinRest : TOP_VS_REST.minRest;
    return `${t.topVsRest.top} video đứng đầu và ${t.topVsRest.rest} video còn lại, cần ${minTop} và ${minRest}`;
  }
  if (code === "few-thumbnails") return `đọc được ${t.thumbnails.read} thumbnail, cần ${THUMBNAILS.minMeasured}`;
  if (code === "no-dates" || (part === "Views relative to the usual level" && code === "no-reference-time") || (part === "Views relative to the usual level" && code === "channel-small"))
    return usualReasonVi(t);
  if (part === "Topic groups") return `${t.videos} video dài, cần ${TOPICS.minLongForm}`;
  if (part === "Length per period") return `${t.length.videos} video dài có thời lượng đã biết, cần ${LENGTH.minVideos} để chia giai đoạn và so video đứng đầu với phần còn lại`;
  if (part === "Inflection point") return `${t.inflection.of} video đủ điều kiện, cần ${INFLECTION.minEligible}`;
  return missing(`${part}:${code}`);
}

/** Usual-level reason with the "Not measured:" prefix removed, for H7 and the Not measured list. */
export function usualReasonVi(t: ChannelTeardown): string {
  const msg = strippedUsual(t);
  if (msg.includes("no video has a known date"))
    return `không video nào có ngày đã biết, nên không tách được video chưa đủ ${USUAL_LEVEL.minAgeDays} ngày. Đặt YOUTUBE_API_KEY để đọc ngày chính xác`;
  if (msg.includes("no reference time")) return "không có mốc thời gian tham chiếu, nên không rõ video đã bao nhiêu ngày";
  if (msg.includes("no long-form videos")) return "không có video dài";
  if (msg.includes("listed on its own")) return `${t.videos} video dài, nên từng video được liệt kê riêng`;
  if (msg.includes("with views")) return `${t.videos - t.usualLevel.excluded.viewsUnknown - t.usualLevel.excluded.lengthUnknown} video dài có lượt xem, cần 3`;
  if (msg.includes("eligible long-form")) return `${t.usualLevel.eligible} video dài đủ điều kiện và cũ hơn ${USUAL_LEVEL.minAgeDays} ngày, cần ${USUAL_LEVEL.minEligible}`;
  if (msg === "" || msg.includes("no part could be measured")) return "không phần nào đo được";
  return missing(msg);
}

export const NEXT_VI: Record<string, string> = {
  "Check your draft titles against this channel.": "So tiêu đề nháp của bạn với kênh này.",
  "Tear down the video furthest above the usual level.": "Mổ xẻ video đứng xa nhất trên mức thường ngày.",
  "Add 2–4 channels from your niche to see what the niche shares, not one channel.": "Thêm 2–4 kênh cùng ngách để thấy các kênh đó giống nhau ở điểm nào, chứ không chỉ một kênh.",
  "Put your own channel next to this one.": "Đặt kênh của bạn cạnh kênh này.",
};

export const EMPTY_VI = {
  keep: "Chưa thấy mẫu rõ ở các video đứng đầu.",
  change: "Chưa thấy khuôn mẫu.",
  next: "Quay lại khi kênh có thêm video.",
};

export const ONE_CHANNEL_VI = "Đây là mẫu của riêng kênh này, có thể chỉ là phong cách của kênh. Thêm 2–4 kênh cùng ngách để thấy chúng giống nhau ở điểm nào.";

export const FOOTER_VI = "Số đếm lấy từ dữ liệu công khai. Ước tính của Unbox, không phải số của YouTube. Một số cách gọi có thể được chỉnh khi chúng tôi biết thêm. Các mẫu là tương quan, không phải nguyên nhân. Không dự đoán lượt xem hay doanh thu.";

export const NOT_IN_THIS_VERSION_VI: Record<string, string> = {
  "channel breakdown from transcripts (What drives views, Channel playbook)": "phân tích kênh từ bản chép lời (Công thức kéo view, Khuôn mẫu & dấu ấn kênh)",
  "channel breakdown from transcripts (Keep, Change, What not to copy)": "phân tích kênh từ bản chép lời (Công thức kéo view, Khuôn mẫu & dấu ấn kênh)",
  "video teardown": "mổ xẻ video",
  "title check": "kiểm tra tiêu đề",
  "next video ideas": "ý tưởng video tiếp theo",
  "several channels side by side": "nhiều kênh cạnh nhau",
  "your channel next to the reference": "kênh của bạn cạnh kênh tham khảo",
};

export const COL_VI = {
  keep: { title: "Công thức kéo view", sub: "" },
  change: { title: "Khuôn mẫu & dấu ấn kênh", sub: "Các đặc điểm lặp lại đều đặn ở tiêu đề, thumbnail, thời lượng và chủ đề của kênh này." },
  next: { title: "Mẫu cho video tiếp theo", sub: "" },
  channel: { title: "Bản thiết kế kênh", sub: "" },
};

/** Timeline captions. The same points are drawn once per language. */
export const TIMELINE_VI = {
  empty: "Không có video nào có lượt xem để vẽ.",
  titleDate: "Lượt xem từng video, theo ngày đăng; đường: mức thường ngày",
  titleOrder: "Lượt xem từng video, theo thứ tự đăng; đường: mức thường ngày",
  headingDate: "Lượt xem từng video, theo ngày đăng",
  headingOrder: "Lượt xem từng video, theo thứ tự đăng",
  log: "thang log",
  upload1: "đăng 1",
  uploadN: (n: number) => `đăng ${n}`,
  inflection: (_provisional: boolean) => "điểm bứt lên",
  legend: (ratio: string, _provisional: boolean) => `đường: lượt xem thường · chấm rỗng: không có tỷ lệ · tô đậm: từ ${ratio}× trở lên`,
  point: (title: string, views: string, ratio: string | undefined) => `${title}: ${views} lượt xem${ratio !== undefined ? `, ${ratio}×` : ", không có tỷ lệ"}`,
};

export const TIMELINE_EN = {
  empty: "No videos with views to plot",
  titleDate: "Views per video by upload date; the line is the usual level",
  titleOrder: "Views per video by upload order; the line is the usual level",
  headingDate: "Views per video, by upload date",
  headingOrder: "Views per video, by upload order",
  log: "log scale",
  upload1: "upload 1",
  uploadN: (n: number) => `upload ${n}`,
  inflection: (provisional: boolean) => `inflection${provisional ? " (provisional)" : ""}`,
  legend: (ratio: string, _provisional: boolean) => `line: usual level · hollow: no ratio · highlighted: ${ratio}× or more`,
  point: (title: string, views: string, ratio: string | undefined) => `${title}: ${views} views${ratio !== undefined ? `, ${ratio}×` : ", no ratio"}`,
};
