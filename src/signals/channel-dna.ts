import { NEW_VIDEO, REPORT, USUAL_LEVEL, VIEWS_DROP } from "../config.ts";
import { median, ratioShown } from "../stats.ts";
import { cadenceBigVi } from "../report/wording.ts";

/**
 * Channel DNA summary (issue #208). Spec: design/specs/2026-12-19-channel-dna.md.
 * Copies numbers the teardown already computed. No network, no clock, no model.
 */

export interface ChannelDna {
  titlePattern?: { pattern: string; seen: number; of: number };
  length?: { q25: number; q75: number };
  breakout?: { id: string; title: string; views?: number; ratio?: number };
  cadence?: { medianGapDays: number; wording: string };
  viewsDrop?: { en: string; vi: string };
}

export interface ChannelDnaSource {
  titleForms: { titles: number; frames: Array<{ pattern: string; titles: string[] }> };
  length: { distribution?: { q25: number; q75: number } };
  cadence: { measured: boolean; medianGapDays?: number };
  usualLevel: { measured: boolean; videos: Array<{ id: string; title: string; views: number; ratio: number }> };
  mostViewed: Array<{ id: string; title: string; views?: number }>;
  newest: Array<{ views?: number; publishedAt?: string }>;
  readAt?: string;
}

const DAY_MS = 86_400_000;
const count = (n: number) => n.toLocaleString("en-US");

/** Same clock as the teardown, so a length prints the same digits. */
function clock(s: number): string {
  const r = Math.round(s);
  const h = Math.floor(r / 3600);
  const m = Math.floor((r % 3600) / 60);
  const sec = String(r % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/** The first cadence band that matches the median gap, in days. */
export function cadenceWording(g: number): string {
  if (g <= REPORT.cadenceDailyMax) return "Daily";
  if (g <= REPORT.cadenceFewPerWeekMax) return "2–3 a week";
  if (g >= REPORT.cadenceWeeklyMin && g <= REPORT.cadenceWeeklyMax) return "Weekly";
  if (g >= REPORT.cadenceBiweeklyMin && g <= REPORT.cadenceBiweeklyMax) return "Every 2 weeks";
  if (g >= REPORT.cadenceMonthlyMin && g <= REPORT.cadenceMonthlyMax) return "Monthly";
  return `Every ${Math.round(g)} days`;
}

/**
 * One factual note when the newest long-form videos have markedly fewer views than the top hit.
 * Quiet when fewer than VIEWS_DROP.minNewest newest videos have views, or the newest median
 * is above VIEWS_DROP.maxShareOfTop of the most-viewed video.
 */
export function viewsDropNote(t: Pick<ChannelDnaSource, "newest" | "mostViewed" | "readAt">): { en: string; vi: string } | undefined {
  const read = t.readAt !== undefined ? Date.parse(t.readAt) : NaN;
  const young = (video: { publishedAt?: string }) => {
    if (video.publishedAt === undefined || !Number.isFinite(read)) return false;
    const at = Date.parse(video.publishedAt);
    if (!Number.isFinite(at)) return false;
    return (read - at) / DAY_MS < NEW_VIDEO.minAgeDays;
  };
  const withViews = t.newest.filter((video) => video.views !== undefined);
  const excluded = withViews.filter((video) => young(video)).length;
  const newest = withViews.filter((video) => !young(video));
  if (excluded > 0 && newest.length < VIEWS_DROP.minNewest) {
    return {
      en: `Videos under ${NEW_VIDEO.minAgeDays} days old are left out of this note. Too few older videos remain to compare views.`,
      vi: `Video chưa đủ ${NEW_VIDEO.minAgeDays} ngày được để ngoài ghi chú này. Chưa đủ video cũ hơn để so lượt xem.`,
    };
  }
  if (newest.length < VIEWS_DROP.minNewest) return undefined;
  const top = t.mostViewed[0]?.views;
  if (top === undefined || top <= 0) return undefined;
  const views = newest.map((video) => video.views!);
  const mid = median(views);
  if (mid === undefined || mid > top * VIEWS_DROP.maxShareOfTop) return undefined;
  const low = Math.min(...views);
  const high = Math.max(...views);
  const early = newest.some((video) => {
    if (video.publishedAt === undefined || !Number.isFinite(read)) return true;
    const at = Date.parse(video.publishedAt);
    if (!Number.isFinite(at)) return true;
    return (read - at) / DAY_MS < USUAL_LEVEL.minAgeDays;
  });
  const n = newest.length;
  const left = excluded > 0 ? ` ${excluded} ${excluded === 1 ? "video" : "videos"} under ${NEW_VIDEO.minAgeDays} days old ${excluded === 1 ? "was" : "were"} left out.` : "";
  const leftVi = excluded > 0 ? ` ${excluded} video chưa đủ ${NEW_VIDEO.minAgeDays} ngày được để ngoài.` : "";
  const en = `The ${n} newest videos have ${count(low)} to ${count(high)} views. The most viewed video has ${count(top)} views.${left}${early ? ` Videos under ${USUAL_LEVEL.minAgeDays} days old are marked early.` : ""}`;
  const vi = `${n} video mới nhất có từ ${count(low)} đến ${count(high)} lượt xem. Video nhiều lượt xem nhất có ${count(top)} lượt xem.${leftVi}${early ? ` Video chưa đủ ${USUAL_LEVEL.minAgeDays} ngày được ghi là còn sớm.` : ""}`;
  return { en, vi };
}

/** Slots that exist on this teardown. A missing slot is omitted. */
export function channelDna(t: ChannelDnaSource): ChannelDna {
  const dna: ChannelDna = {};
  const frame = t.titleForms.frames[0];
  if (frame) dna.titlePattern = { pattern: frame.pattern, seen: frame.titles.length, of: t.titleForms.titles };
  const distribution = t.length.distribution;
  if (distribution) dna.length = { q25: distribution.q25, q75: distribution.q75 };
  if (t.usualLevel.measured && t.usualLevel.videos[0]) {
    const top = t.usualLevel.videos[0];
    dna.breakout = { id: top.id, title: top.title, views: top.views, ratio: top.ratio };
  } else if (t.mostViewed[0]) {
    const top = t.mostViewed[0];
    dna.breakout = { id: top.id, title: top.title, ...(top.views !== undefined ? { views: top.views } : {}) };
  }
  if (t.cadence.measured && t.cadence.medianGapDays !== undefined) {
    dna.cadence = { medianGapDays: t.cadence.medianGapDays, wording: cadenceWording(t.cadence.medianGapDays) };
  }
  const drop = viewsDropNote(t);
  if (drop) dna.viewsDrop = drop;
  return dna;
}

function ratioText(ratio: number): string {
  return `${ratioShown(ratio).toFixed(1)}×`;
}

const ESTIMATE_EN = "Our estimate, not YouTube's numbers.";
const ESTIMATE_VI = "Ước tính của Unbox, không phải số của YouTube.";

/** One line per present slot. */
export function channelDnaLines(dna: ChannelDna, lang: "en" | "vi"): string[] {
  const lines: string[] = [];
  if (dna.titlePattern) {
    lines.push(
      lang === "vi"
        ? `Mẫu tiêu đề lặp lại nhiều nhất: ${dna.titlePattern.pattern} (thấy ở ${dna.titlePattern.seen} trên ${dna.titlePattern.of} tiêu đề)`
        : `Strongest title pattern: ${dna.titlePattern.pattern} (seen in ${dna.titlePattern.seen} of ${dna.titlePattern.of} titles)`,
    );
  }
  if (dna.length) {
    lines.push(
      lang === "vi"
        ? `Độ dài thường gặp: phần lớn nằm giữa ${clock(dna.length.q25)} và ${clock(dna.length.q75)}`
        : `Usual video length: most are between ${clock(dna.length.q25)} and ${clock(dna.length.q75)}`,
    );
  }
  if (dna.breakout) {
    if (dna.breakout.ratio !== undefined) {
      lines.push(
        lang === "vi"
          ? `Video có lượt xem cao nhất so với mức thường ngày: ${dna.breakout.title}, ${ratioText(dna.breakout.ratio)} mức thường ngày (gấp ${ratioText(dna.breakout.ratio).replace("×", "")} lần lượt xem của một video bình thường trên kênh). ${ESTIMATE_VI}`
          : `Highest views against the usual level: ${dna.breakout.title}, ${ratioText(dna.breakout.ratio)} the usual level (${ratioText(dna.breakout.ratio).replace("×", "")} times the views of a typical video on this channel). ${ESTIMATE_EN}`,
      );
    } else {
      const views = dna.breakout.views !== undefined ? (lang === "vi" ? `, ${count(dna.breakout.views)} lượt xem` : `, ${count(dna.breakout.views)} views`) : "";
      lines.push(lang === "vi" ? `Video nhiều lượt xem nhất: ${dna.breakout.title}${views}` : `Most viewed video: ${dna.breakout.title}${views}`);
    }
  }
  if (dna.cadence) {
    const days = Math.round(dna.cadence.medianGapDays);
    lines.push(
      lang === "vi"
        ? `Nhịp đăng: ${cadenceBigVi(dna.cadence.wording, days)}, cách nhau khoảng ${days} ngày`
        : `Upload cadence: ${dna.cadence.wording}, about ${days} ${days === 1 ? "day" : "days"} apart`,
    );
  }
  if (dna.viewsDrop) {
    lines.push(lang === "vi" ? `Điểm nghẽn / tụt view cần lưu ý: ${dna.viewsDrop.vi}` : `Views drop to note: ${dna.viewsDrop.en}`);
  }
  return lines;
}

/** Plain-text summary for copy and share. */
export function shareSummary(dna: ChannelDna, lang: "en" | "vi"): string {
  const heading = lang === "vi" ? "DNA kênh" : "Channel DNA";
  return [heading, ...channelDnaLines(dna, lang)].join("\n");
}

/** Share-intent URLs. Text and the channel page are URL-encoded. */
export function shareIntents(text: string, url?: string): { x: string; facebook: string; linkedin: string } {
  const encoded = encodeURIComponent(text);
  const page = url ? encodeURIComponent(url) : "";
  return {
    x: url ? `https://twitter.com/intent/tweet?text=${encoded}&url=${page}` : `https://twitter.com/intent/tweet?text=${encoded}`,
    facebook: url ? `https://www.facebook.com/sharer/sharer.php?u=${page}&quote=${encoded}` : `https://www.facebook.com/sharer/sharer.php?quote=${encoded}`,
    linkedin: url ? `https://www.linkedin.com/sharing/share-offsite/?url=${page}` : "https://www.linkedin.com/sharing/share-offsite/",
  };
}

export function channelDnaMarkdown(dna: ChannelDna): string[] {
  const lines = channelDnaLines(dna, "en");
  if (lines.length === 0) return [];
  return ["## Channel DNA", "", ...lines.map((line) => `- ${line}`), ""];
}
