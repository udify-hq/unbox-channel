import { CHANNEL_TIER, OUTPERFORMER, REPORT, SHORTS_MAX_SECONDS, TOP_VS_REST, USUAL_LEVEL, VIEWS_DROP } from "./config.ts";
import { channelTier, confidenceBadge, type ChannelTier, type ConfidenceBadge } from "./signals/channel-tier.ts";
import { cadenceLines, cadencePart, type Cadence } from "./signals/cadence.ts";
import { commentThemes, type CommentThemes } from "./signals/comment-themes.ts";
import { viewerInsightLines, viewerInsights, type ViewerInsights } from "./signals/viewer-insights.ts";
import { inflection, inflectionLines, type Inflection } from "./signals/inflection.ts";
import { lengthPart, lengthTraits, type LengthPart } from "./signals/length.ts";
import { thumbnailLines, thumbnailPart, type ThumbnailLabels, type ThumbnailPart } from "./signals/thumbnails.ts";
import { topicGroups, topicLines, topicTraits, type TopicGroups } from "./signals/topics.ts";
import { titleForms, titleTraits, type TitleFormsResult } from "./signals/title-forms.ts";
import { topVsRest, topVsRestLines, type TopVsRest } from "./signals/top-vs-rest.ts";
import { notMeasuredUsualLevel, usualLevel, type RatioLine, type UsualLevel } from "./signals/usual-level.ts";
import { usableFileTranscript } from "./ingest/transcripts.ts";
import { median, ratioShown } from "./stats.ts";
import { channelMarkdown } from "./channel-link.ts";
import { STOPWORDS, words } from "./text.ts";
import type { ChannelSnapshot, Video } from "./types.ts";

/**
 * A first, minimal channel teardown (PRD R1): what can be counted from public data alone.
 * Pure: snapshot and reference time in, numbers out. No network, no model. Signals live in
 * src/signals/ and are added one spec at a time.
 */

export { SHORTS_MAX_SECONDS } from "./config.ts";
export { median } from "./stats.ts";

export interface VideoLine {
  id: string;
  title: string;
  views?: number;
  durationSeconds?: number;
  publishedAt?: string;
}

/** One ultra-new video, listed without a comparison. */
export interface VideoNote {
  id: string;
  title: string;
  titleStructure: string;
  hook: string;
  topic: string;
  thumbnail: string;
}

export interface ChannelTeardown {
  channel: { id: string; title: string; handle?: string; url?: string };
  source: string;
  /** Long-form videos counted. */
  videos: number;
  /** Videos left out, with the reason. */
  excluded: { shorts: number; unknownLength: number };
  /** Exact date of the oldest long-form video, when that video has one. */
  firstUpload?: string;
  /** How many of the counted videos have an exact date. */
  dated: number;
  medianDurationSeconds?: number;
  newest: VideoLine[];
  /** Every long-form video, newest first (for the report's timeline and evidence). */
  longVideos: VideoLine[];
  /** When the snapshot was read, if known. */
  readAt?: string;
  mostViewed: VideoLine[];
  /** Confidence tier (src/signals/channel-tier.ts). */
  tier: ChannelTier;
  /** Badge at the top of the report. Absent on an established channel. */
  confidence?: ConfidenceBadge;
  /** Per-video lines for an ultra-new channel. */
  videoNotes?: VideoNote[];
  /** Views relative to the channel's usual level (src/signals/usual-level.ts). */
  usualLevel: UsualLevel;
  /** Length distribution, per period, top vs rest (src/signals/length.ts). */
  length: LengthPart;
  /** Upload cadence and first upload (src/signals/cadence.ts). */
  cadence: Cadence;
  /** Title traits and repeated title frames (src/signals/title-forms.ts). */
  titleForms: TitleFormsResult;
  /** Topic groups by shared title keywords (src/signals/topics.ts). */
  topics: TopicGroups;
  /** Thumbnail families and measures (src/signals/thumbnails.ts). Numbers only, never a picture. */
  thumbnails: ThumbnailPart;
  /** Traits more common among top videos (src/signals/top-vs-rest.ts). */
  topVsRest: TopVsRest;
  /** Viewer comment themes (src/signals/comment-themes.ts). Comment text beyond the excerpts is not stored. */
  commentThemes: CommentThemes;
  /** Viewer Insights (src/signals/viewer-insights.ts). Comment text beyond the excerpts is not stored. */
  viewerInsights: ViewerInsights;
  /** Where the usual level rose and stayed (src/signals/inflection.ts). */
  inflection: Inflection;
  /** Readable transcripts already on the snapshot, and how many of those videos were part of the read. Absent when none were looked for. */
  transcriptsRead?: { read: number; of: number };
  /** How many rows of each list are shown. */
  top: number;
  /** Parts that could not be measured, and what the reader could not get, in plain words. */
  limits: string[];
}

/** "1 Short", "3 Shorts". Used wherever Shorts are counted so the wording stays the same. */
const shorts = (n: number) => `${n} ${n === 1 ? "Short" : "Shorts"}`;

/** "1 long-form video", "2 long-form videos". */
export const longFormVideos = (n: number) => `${n} ${n === 1 ? "long-form video" : "long-form videos"}`;

/** "1 long-form title", "2 long-form titles". */
export const longFormTitles = (n: number) => `${n} ${n === 1 ? "long-form title" : "long-form titles"}`;

/**
 * Count line for a report header. In few-video mode, Shorts that were left out
 * are named so an established Shorts-heavy channel is not described as having
 * only the long-form count.
 */
export function longFormCountLine(videos: number, shortsN: number, few: boolean): string {
  const base = longFormVideos(videos);
  if (!few || shortsN === 0) return base;
  return `${base} (${shortsN} ${shortsN === 1 ? "Short is" : "Shorts are"} not counted)`;
}

/** Same count line in Vietnamese. The noun "video dài" does not change with the count. */
export function longFormCountLineVi(videos: number, shortsN: number, few: boolean): string {
  const base = `${videos} video dài`;
  if (!few || shortsN === 0) return base;
  return `${base} (${shorts(shortsN)} không được tính)`;
}

const fewVideoMode = (t: ChannelTeardown) => !t.usualLevel.measured && t.usualLevel.eligible < USUAL_LEVEL.minEligible;

const REASONS: [keyof UsualLevel["excluded"], string][] = [
  ["short", "Shorts"],
  ["lengthUnknown", "length unknown"],
  ["viewsUnknown", "views hidden or unknown"],
  ["tooRecentOrAgeUnknown", `under ${USUAL_LEVEL.minAgeDays} days old or age unknown`],
  ["channelBelowMinimum", "while the channel is below the minimum"],
  ["tooCloseToEdge", "too close to the start or end of the history"],
  ["usualLevelUnder100", `usual level under ${USUAL_LEVEL.minUsualLevel} views`],
];

function usualLevelLimits(u: UsualLevel, snapshot: ChannelSnapshot): string[] {
  const out: string[] = [];
  const left = REASONS.filter(([k]) => u.excluded[k] > 0).map(([k, label]) => {
    if (k === "short") return shorts(u.excluded[k]);
    if (k === "channelBelowMinimum") {
      const n = u.excluded[k];
      return `${n} ${n === 1 ? "video" : "videos"} ${label}`;
    }
    return `${u.excluded[k]} ${label}`;
  });
  if (left.length) out.push(`Views relative to the usual level: left out ${left.join(", ")}.`);
  if (!u.measured) return out;
  if (snapshot.source !== "youtube-data-api") out.push("Views read without an API key are rounded by YouTube, so ratios are approximate.");
  out.push("Livestreams and premieres are not told apart from other videos, and a premiere's first days can move a usual level.");
  return out;
}

const line = (v: Video): VideoLine => ({
  id: v.id,
  title: v.title,
  ...(v.views !== undefined ? { views: v.views } : {}),
  ...(v.durationSeconds !== undefined ? { durationSeconds: v.durationSeconds } : {}),
  ...(v.publishedAt !== undefined ? { publishedAt: v.publishedAt } : {}),
});

/**
 * The snapshot lists videos newest first (feed, then upload history). Order is kept as the upload order.
 * A video with no length is counted, and the count of such videos is reported.
 *
 * `now` is the reference time for the minimum-age rule. Without it, the snapshot's fetchedAt is used;
 * with neither, views relative to the usual level are not measured. This function never reads the clock.
 */
export function teardownChannel(snapshot: ChannelSnapshot, opts: { top?: number; now?: number; thumbnailLabels?: ThumbnailLabels; commentThemeNames?: Readonly<Record<string, string>> } = {}): ChannelTeardown {
  const top = opts.top ?? 5;
  const shorts = snapshot.videos.filter((v) => v.durationSeconds !== undefined && v.durationSeconds <= SHORTS_MAX_SECONDS);
  const long = snapshot.videos.filter((v) => !shorts.includes(v));
  const unknownLength = long.filter((v) => v.durationSeconds === undefined).length;
  const dates = long.map((v) => v.publishedAt).filter((d): d is string => !!d && !Number.isNaN(Date.parse(d)));
  const withViews = long.filter((v) => typeof v.views === "number");
  const mostViewed = [...withViews].sort((a, b) => b.views! - a.views! || a.id.localeCompare(b.id)).slice(0, top);
  const now = opts.now ?? (snapshot.fetchedAt !== undefined && !Number.isNaN(Date.parse(snapshot.fetchedAt)) ? Date.parse(snapshot.fetchedAt) : undefined);
  const cadence = cadencePart(snapshot, now);
  const firstUpload = cadence.firstUpload ? long.find((v) => v.id === cadence.firstUpload?.videoId)?.publishedAt : undefined;
  const limits: string[] = [];
  if (long.length === 0) limits.push("No long-form videos were found.");
  if (withViews.length < long.length) limits.push(`${long.length - withViews.length} of ${long.length} videos have no public view count.`);
  if (dates.length < long.length) {
    const reason = cadence.firstUploadNotMeasured ?? cadence.notMeasured;
    if (reason) limits.push(reason);
  }
  if (cadence.longForm > 0) limits.push("Livestreams and premieres are not told apart. One that is long-form and dated is counted as an upload.");
  const ratio: UsualLevel =
    now !== undefined
      ? usualLevel(snapshot, now)
      : notMeasuredUsualLevel("Not measured: no reference time was given, so video ages are unknown.");
  const tier = channelTier(snapshot, now);
  const confidence = confidenceBadge(tier, long.length);
  const compare = tier === "small"
    ? { ...TOP_VS_REST, minTop: CHANNEL_TIER.smallMinTop, minRest: CHANNEL_TIER.smallMinRest, minTopWithTrait: CHANNEL_TIER.smallMinTopWithTrait }
    : TOP_VS_REST;
  const length = lengthPart(snapshot, ratio, undefined, compare);
  const titles = titleForms(snapshot);
  const thumbs = thumbnailPart(snapshot, opts.thumbnailLabels);
  const topics = topicGroups(snapshot, { ratios: new Map(ratio.videos.map((v) => [v.id, v.ratio] as const)) });
  const traits = [...lengthTraits(length), ...titleTraits(titles), ...topicTraits(topics), ...thumbs.traits];
  const comparison = topVsRest(snapshot, ratio, traits, compare);
  const videoNotes = tier === "ultra" ? long.map(videoNote) : undefined;
  const themes = commentThemes(snapshot, ratio, opts.commentThemeNames);
  const insights = viewerInsights(snapshot);
  const point: Inflection =
    now !== undefined ? inflection(snapshot, now, traits) : { found: false, notMeasured: "no reference time was given, so video ages are unknown.", of: 0, otherRises: [], changes: [] };
  const medianDurationSeconds = median(long.map((v) => v.durationSeconds).filter((d): d is number => d !== undefined));
  const looked = long.filter((v) => v.transcript !== undefined || v.transcriptSegments !== undefined || v.transcriptSource !== undefined || v.transcriptStatus !== undefined);
  const transcriptsRead = looked.length === 0 ? undefined : { read: looked.filter((v) => usableFileTranscript(v) !== undefined).length, of: looked.length };
  return {
    channel: {
      id: snapshot.channel.id,
      title: snapshot.channel.title,
      ...(snapshot.channel.handle ? { handle: snapshot.channel.handle } : {}),
      ...(snapshot.channel.url ? { url: snapshot.channel.url } : {}),
    },
    source: snapshot.source,
    videos: long.length,
    excluded: { shorts: shorts.length, unknownLength },
    ...(firstUpload ? { firstUpload } : {}),
    dated: dates.length,
    ...(medianDurationSeconds !== undefined ? { medianDurationSeconds } : {}),
    newest: long.slice(0, top).map(line),
    longVideos: long.map(line),
    ...(snapshot.fetchedAt ? { readAt: snapshot.fetchedAt } : {}),
    mostViewed: mostViewed.map(line),
    tier,
    ...(confidence ? { confidence } : {}),
    ...(videoNotes ? { videoNotes } : {}),
    usualLevel: ratio,
    length,
    cadence,
    titleForms: titles,
    topics,
    thumbnails: thumbs.part,
    topVsRest: comparison,
    commentThemes: themes,
    viewerInsights: insights,
    inflection: point,
    ...(transcriptsRead ? { transcriptsRead } : {}),
    top,
    limits: [...limits, ...(tier === "ultra" ? [] : usualLevelLimits(ratio, snapshot)), ...(snapshot.notes ?? [])],
  };
}

/** Clock time for a duration or a transcript timestamp. Under an hour: m:ss. An hour or more: h:mm:ss. */
export function clock(s: number): string {
  const r = Math.round(s);
  const h = Math.floor(r / 3600);
  const m = Math.floor((r % 3600) / 60);
  const sec = String(r % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}
const count = (n: number | undefined) => (n === undefined ? "n/a" : n.toLocaleString("en-US"));
const row = (v: VideoLine) => `| ${v.title.replace(/\|/g, "\\|")} | ${count(v.views)} | ${v.durationSeconds !== undefined ? clock(v.durationSeconds) : "n/a"} | ${v.publishedAt?.slice(0, 10) ?? "n/a"} |`;

/** The label as printed: "(provisional)" comes from the config flag, never typed into a template. */
export const outperformerLabel = () => (OUTPERFORMER.provisional ? "outperformer (provisional)" : "outperformer");
const ratioRow = (v: RatioLine) => `| ${v.title.replace(/\|/g, "\\|")} | ${count(v.views)} | ${count(Math.round(v.usualLevel))} | ${ratioShown(v.ratio).toFixed(1)}× | ${v.outperformer ? outperformerLabel() : ""} | ${v.publishedAt?.slice(0, 10) ?? "n/a"}${v.earlyViews ? " · early views" : ""} |`;

function usualLevelLead(t: ChannelTeardown): string {
  if (t.tier === "early") return "Usual level: median views of the other long-form videos.";
  if (t.tier === "small") return `Usual level: median views of up to ${CHANNEL_TIER.smallWindow} videos before and ${CHANNEL_TIER.smallWindow} after, or of the other videos when a video sits near the start or end.`;
  return `Usual level: median views of up to ${USUAL_LEVEL.window} videos before and ${USUAL_LEVEL.window} after, by upload order.`;
}

function videoNote(v: Video): VideoNote {
  const titleWords = words(v.title);
  const bits = [`${titleWords.length} ${titleWords.length === 1 ? "word" : "words"}`];
  if (v.title.includes("?")) bits.push("a question");
  if (titleWords.some((word) => /^\p{N}/u.test(word))) bits.push("contains a number");
  const hookSegments = (v.transcriptSegments ?? []).filter((segment) => segment.startSeconds !== null && segment.startSeconds < 30);
  const hookWords = hookSegments.flatMap((segment) => words(segment.text)).length;
  const topic = [...new Set(titleWords.map((word) => word.toLowerCase()).filter((word) => word.length >= 3 && !STOPWORDS.has(word) && !/^\d+$/.test(word)))];
  return {
    id: v.id,
    title: v.title,
    titleStructure: bits.join(", "),
    hook: hookSegments.length ? `first 30 seconds: ${hookWords} ${hookWords === 1 ? "word" : "words"}` : "Not measured: no transcript for the first 30 seconds.",
    topic: topic.length ? topic.join(", ") : "Not measured: no topic word in the title.",
    thumbnail: v.thumbnail ? `brightness ${v.thumbnail.brightness}, contrast ${v.thumbnail.contrast}` : "Not measured: thumbnail not read.",
  };
}

function videoNoteSection(t: ChannelTeardown): string[] {
  if (!t.videoNotes?.length) return [];
  const lines = ["## Each video", ""];
  for (const note of t.videoNotes) {
    lines.push(`### ${note.title}`, "", `- Title structure: ${note.titleStructure}`, `- ${note.hook.startsWith("Not measured") ? note.hook : `Hook, ${note.hook}`}`, `- Topic: ${note.topic}`, `- Thumbnail: ${note.thumbnail}`, "");
  }
  if (!t.usualLevel.measured && t.usualLevel.notMeasured) lines.push(t.usualLevel.notMeasured, "");
  return lines;
}

function usualLevelSection(t: ChannelTeardown): string[] {
  const u = t.usualLevel;
  const head = ["## Views relative to the channel's usual level", ""];
  if (!u.measured) return [...head, `Unbox estimate · not YouTube data. ${u.notMeasured}`];
  const long = t.videos;
  return [
    ...head,
    `Unbox estimate · not YouTube data. ${usualLevelLead(t)} ${u.measuredCount} of ${long} long-form videos measured.`,
    "",
    `${u.outperformer.count} of ${u.measuredCount} measured videos are at ${OUTPERFORMER.ratio.toFixed(1)}× or more${u.outperformer.count ? ` (outperformer${OUTPERFORMER.provisional ? ", provisional threshold" : ""})` : ""}.`,
    "",
    "| Title | Views | Usual level | Ratio | Label | Date |",
    "|---|---|---|---|---|---|",
    ...u.videos.slice(0, t.top).map(ratioRow),
  ];
}

const DAY_MS = 86_400_000;

/**
 * One factual note when the newest long-form videos have markedly fewer views than the top hit.
 * Quiet when fewer than VIEWS_DROP.minNewest newest videos have views, or the newest median
 * is above VIEWS_DROP.maxShareOfTop of the most-viewed video. Correlation is not claimed.
 */
export function viewsDropNote(t: ChannelTeardown): { en: string; vi: string } | undefined {
  const newest = t.newest.filter((video) => video.views !== undefined);
  if (newest.length < VIEWS_DROP.minNewest) return undefined;
  const top = t.mostViewed[0]?.views;
  if (top === undefined || top <= 0) return undefined;
  const views = newest.map((video) => video.views!);
  const mid = median(views);
  if (mid === undefined || mid > top * VIEWS_DROP.maxShareOfTop) return undefined;
  const low = Math.min(...views);
  const high = Math.max(...views);
  const read = t.readAt !== undefined ? Date.parse(t.readAt) : NaN;
  const early = newest.some((video) => {
    if (video.publishedAt === undefined || !Number.isFinite(read)) return true;
    const at = Date.parse(video.publishedAt);
    if (!Number.isFinite(at)) return true;
    return (read - at) / DAY_MS < USUAL_LEVEL.minAgeDays;
  });
  const n = newest.length;
  const en = `The ${n} newest videos have ${count(low)} to ${count(high)} views. The most viewed video has ${count(top)} views.${early ? ` Videos under ${USUAL_LEVEL.minAgeDays} days old are marked early.` : ""}`;
  const vi = `${n} video mới nhất có từ ${count(low)} đến ${count(high)} lượt xem. Video nhiều lượt xem nhất có ${count(top)} lượt xem.${early ? ` Video chưa đủ ${USUAL_LEVEL.minAgeDays} ngày được ghi là còn sớm.` : ""}`;
  return { en, vi };
}

function lengthSection(t: ChannelTeardown): string[] {
  const l = t.length;
  const out = ["## Length", ""];
  if (!l.distribution) return [...out, "Not measured: no long-form video has a known length."];
  const d = l.distribution;
  out.push(`${longFormVideos(l.videos)}. Shortest ${clock(d.shortest)}, most are between ${clock(d.q25)} and ${clock(d.q75)}, median ${clock(d.median)}, longest ${clock(d.longest)}.`);
  if (l.notMeasured) return [...out, "", l.notMeasured];
  out.push("", `Median length ${l.periodKind === "quarters" ? "per quarter" : "per block of 10 videos by upload order (most videos have no date without an API key)"}:`, "", "| Period | Videos | Median length |", "|---|---|---|");
  out.push(...l.periods.map((p) => `| ${p.label} | ${p.videos} | ${p.medianSeconds !== undefined ? clock(p.medianSeconds) : "n/a"} |`));
  const tv = l.topVsRest;
  if (tv && tv.top && tv.rest) out.push("", `Median length of top videos (${tv.top}, ${outperformerLabel()}): ${clock(tv.topMedianSeconds!)}; of the others (${tv.rest}): ${clock(tv.restMedianSeconds!)}.`);
  return out;
}

/** Up to REPORT.maxEvidence titles, then "and N more". */
export const evidenceList = (titles: string[]) =>
  titles.slice(0, REPORT.maxEvidence).join("; ") + (titles.length > REPORT.maxEvidence ? ` and ${titles.length - REPORT.maxEvidence} more` : "");

function titleFormsSection(t: ChannelTeardown): string[] {
  const f = t.titleForms;
  const out = ["## Title forms", ""];
  if (!f.measured) return [...out, `Not measured: ${(f.notMeasured ?? "no long-form titles").replace(/\.$/, "")}.`];
  out.push(`Measured on ${longFormTitles(f.titles)}.`);
  if (f.notMeasured) out.push("", `${f.notMeasured.replace(/\.$/, "")}: only word count, numbers, brackets and separators are measured.`);
  out.push("");
  if (f.traits.length) out.push("| Trait | Seen in |", "|---|---|", ...f.traits.map((x) => `| ${x.label} | ${x.seen} of ${f.titles} |`));
  else out.push("No clear pattern.");
  out.push("");
  if (!f.frames.length) return [...out, `No repeated title frame (${f.titles} ${f.titles === 1 ? "title" : "titles"}).`];
  const titleOf = new Map(t.longVideos.map((v) => [v.id, v.title] as const));
  out.push("Repeated title frames:", "");
  for (const fr of f.frames) out.push(`- "${fr.pattern}": ${fr.titles.length} of ${f.titles} titles. Evidence: ${evidenceList(fr.titles.map((id) => titleOf.get(id) ?? id))}`);
  return out;
}

function topVsRestSection(t: ChannelTeardown): string[] {
  const titles = new Map([...t.usualLevel.videos].map((v) => [v.id, v.title] as const));
  return ["## Top videos vs the rest", "", `Top videos: ${outperformerLabel()}. Correlation, not cause. Unbox estimate · not YouTube data.`, "", ...topVsRestLines(t.topVsRest, (id) => titles.get(id) ?? id)];
}

/** Plain sentence for where the snapshot was read. The JSON source field stays as stored. */
export function sourceReadLine(source: string): string {
  switch (source) {
    case "public-pages":
      return "Read from public YouTube pages.";
    case "file":
      return "Read from a saved file.";
    case "youtube-data-api":
      return "Read from the YouTube Data API.";
    case "rss":
      return "Read from the public upload feed.";
    default:
      return "Read from the saved snapshot.";
  }
}

/** Vietnamese form of sourceReadLine. */
export function sourceReadLineVi(source: string): string {
  switch (source) {
    case "public-pages":
      return "Đọc từ trang YouTube công khai.";
    case "file":
      return "Đọc từ tệp đã lưu.";
    case "youtube-data-api":
      return "Đọc từ YouTube Data API.";
    case "rss":
      return "Đọc từ nguồn tải lên công khai.";
    default:
      return "Đọc từ bản lưu đã có.";
  }
}

export function renderMarkdown(t: ChannelTeardown): string {
  const drop = viewsDropNote(t);
  const out = [
    `# Channel teardown: ${channelMarkdown(t.channel)}`,
    "",
    ...(t.confidence ? [t.confidence.en, ""] : []),
    fewVideoMode(t) && t.excluded.shorts > 0
      ? `${sourceReadLine(t.source)} ${longFormCountLine(t.videos, t.excluded.shorts, true)}.`
      : `${sourceReadLine(t.source)} ${t.videos === 1 ? "Long-form video counted" : "Long-form videos counted"}: ${t.videos} (left out: ${shorts(t.excluded.shorts)}).`,
    `Median length: ${t.medianDurationSeconds !== undefined ? clock(t.medianDurationSeconds) : "Not measured"}.`,
    "",
    "## Most viewed",
    "",
    "| Title | Views | Length | Date |",
    "|---|---|---|---|",
    ...t.mostViewed.map(row),
    "",
    "## Newest",
    "",
    "| Title | Views | Length | Date |",
    "|---|---|---|---|",
    ...t.newest.map(row),
    "",
    ...(drop ? [drop.en, ""] : []),
    ...(t.tier === "ultra" ? videoNoteSection(t) : usualLevelSection(t)),
    "",
    ...titleFormsSection(t),
    "",
    "## Topic groups",
    "",
    ...topicLines(t.topics, t.videos),
    "",
    "## Inflection point (provisional)",
    "",
    ...inflectionLines(t.inflection),
    "",
    ...lengthSection(t),
    "",
    ...cadenceLines(t.cadence, t.longVideos),
    "",
    "## Thumbnails",
    "",
    ...thumbnailLines(t.thumbnails, (id) => t.longVideos.find((v) => v.id === id)?.title ?? id),
    "",
    ...topVsRestSection(t),
    "",
    ...viewerInsightLines(t.viewerInsights),
  ];
  if (t.limits.length) out.push("", "## Limits", "", ...t.limits.map((n) => `- ${n}`));
  out.push("", "Counts from public data. Unbox estimate · not YouTube data.");
  return out.join("\n") + "\n";
}
