import { COMMENT_THEMES, TOPICS, TOP_VS_REST } from "../config.ts";
import { STOPWORDS, sentences, words } from "../text.ts";
import type { ChannelSnapshot, Video } from "../types.ts";
import { GENERIC_WORDS } from "./topics.ts";
import { topVsRest } from "./top-vs-rest.ts";
import type { Trait } from "./traits.ts";
import type { RatioLine, UsualLevel } from "./usual-level.ts";

/**
 * Viewer comment themes (PRD R10). Spec: design/specs/2026-12-09-comment-themes.md.
 * One keyword is one theme. Pure: snapshot, usual level and an optional names map in, numbers out.
 * No network and no model. The comparison is top-vs-rest with minRest 5 for this call only.
 */

export interface CommentThemeExcerpt {
  videoId: string;
  title: string;
  text: string;
}

export interface CommentTheme {
  id: string;
  keyword: string;
  name?: string;
  comments: number;
  videos: number;
  top: [number, number];
  rest: [number, number];
  differencePoints: number;
  p: number;
  reported: boolean;
  excerpts: CommentThemeExcerpt[];
}

export interface CommentThemes {
  measured: boolean;
  notMeasured?: string;
  topWithComments: number;
  restWithComments: number;
  tried: number;
  shuffles: number;
  themes: CommentTheme[];
}

const NOT_USUAL = "Not measured: views relative to the usual level are not measured, so top videos are not known.";

const keywordTokens = (comment: string): string[] =>
  words(comment.toLowerCase()).filter((token) => !STOPWORDS.has(token) && !GENERIC_WORDS.has(token) && !/^\d+$/.test(token) && token.length >= TOPICS.minKeywordLetters);

/** Measured videos whose comments a live run reads: top by ratio descending, then the rest. None when the usual level is not measured. */
export function measuredCommentVideoIds(usual: UsualLevel): string[] {
  if (!usual.measured) return [];
  return [...usual.videos.filter((line) => line.outperformer), ...usual.videos.filter((line) => !line.outperformer)].map((line) => line.id);
}

const known = (video: Video | undefined): string[] | undefined => (video?.comments && !video.commentsOff ? video.comments : undefined);

const quotesKept = (nameTokens: string[], kept: string[]): boolean => {
  const windows = new Set<string>();
  for (let i = 0; i + 4 <= nameTokens.length; i++) windows.add(nameTokens.slice(i, i + 4).join(" "));
  if (windows.size === 0) return false;
  for (const comment of kept) {
    const tokens = words(comment.toLowerCase());
    for (let i = 0; i + 4 <= tokens.length; i++) if (windows.has(tokens.slice(i, i + 4).join(" "))) return true;
  }
  return false;
};

/** A caller's name, or undefined when it is empty, too long, broken across lines, or four consecutive words of a kept comment. */
function acceptedName(raw: string | undefined, kept: string[]): string | undefined {
  if (raw === undefined) return undefined;
  const name = raw.trim();
  if (!name || /[\r\n]/.test(name)) return undefined;
  const tokens = words(name);
  if (tokens.length < 1 || tokens.length > 10) return undefined;
  if (quotesKept(tokens.map((token) => token.toLowerCase()), kept)) return undefined;
  return name;
}

const REDACTED = "@\u2026";

/** An @handle, or a URL to a user's channel. A watch, Shorts, or youtu.be URL stays. */
function redactIdentifiers(text: string): string {
  const channelUrl = /(?:https?:\/\/)?(?:www\.)?youtube\.com\/(?:@|channel\/|user\/)\S+/gi;
  const handle = /(^|[\s(])@(?!\u2026)\S+/g;
  return text.replace(channelUrl, REDACTED).replace(handle, `$1${REDACTED}`);
}

function excerptText(comment: string, keyword: string): string | undefined {
  const sentence = sentences(comment).find((item) => words(item).some((token) => token.toLowerCase() === keyword));
  if (sentence === undefined) return undefined;
  return redactIdentifiers(sentence);
}

function excerptsFor(keyword: string, lines: { id: string; title: string; isTop: boolean; comments: string[] }[]): CommentThemeExcerpt[] {
  const candidates: { videoId: string; title: string; isTop: boolean; index: number; text: string }[] = [];
  for (const line of lines) {
    line.comments.forEach((comment, index) => {
      const text = excerptText(comment, keyword);
      if (text) candidates.push({ videoId: line.id, title: line.title, isTop: line.isTop, index, text });
    });
  }
  candidates.sort((a, b) => Number(b.isTop) - Number(a.isTop) || a.index - b.index || a.videoId.localeCompare(b.videoId));
  return candidates.map(({ videoId, title, text }) => ({ videoId, title, text }));
}

const unmeasured = (notMeasured: string, topWithComments = 0, restWithComments = 0): CommentThemes => ({
  measured: false,
  notMeasured,
  topWithComments,
  restWithComments,
  tried: 0,
  shuffles: 0,
  themes: [],
});

/**
 * Group kept comments by one shared keyword and test which keywords are more common among top videos.
 * A keyword on more than TOPICS.maxShare of the videos whose comments were read is not a theme.
 */
export function commentThemes(snapshot: ChannelSnapshot, usual: UsualLevel, names?: Readonly<Record<string, string>>): CommentThemes {
  if (!usual.measured) return unmeasured(usual.notMeasured?.includes("listed on its own") ? usual.notMeasured : NOT_USUAL);
  const byId = new Map(snapshot.videos.map((video) => [video.id, video] as const));
  const topLines = usual.videos.filter((line) => line.outperformer);
  const restLines = usual.videos.filter((line) => !line.outperformer);
  const enough = (lines: RatioLine[]) => lines.filter((line) => (known(byId.get(line.id))?.length ?? 0) >= COMMENT_THEMES.minComments).length;
  const topWithComments = enough(topLines);
  const restWithComments = enough(restLines);
  if (topWithComments < COMMENT_THEMES.minTop || restWithComments < COMMENT_THEMES.minRest) {
    return unmeasured(
      `Not measured: ${topWithComments} top videos and ${restWithComments} others have ${COMMENT_THEMES.minComments} comments, ${COMMENT_THEMES.minTop} and ${COMMENT_THEMES.minRest} needed.`,
      topWithComments,
      restWithComments,
    );
  }

  const read = [...topLines, ...restLines].flatMap((line) => {
    const comments = known(byId.get(line.id));
    return comments ? [{ id: line.id, title: line.title, isTop: line.outperformer, comments }] : [];
  });
  const kept = read.flatMap((line) => line.comments);
  const stats = new Map<string, { comments: number; videoIds: string[] }>();
  for (const line of read) {
    const seen = new Set<string>();
    for (const comment of line.comments) {
      for (const token of new Set(keywordTokens(comment))) {
        const stat = stats.get(token) ?? { comments: 0, videoIds: [] };
        stat.comments += 1;
        if (!seen.has(token)) {
          seen.add(token);
          stat.videoIds.push(line.id);
        }
        stats.set(token, stat);
      }
    }
  }
  const sorted = [...stats.entries()]
    .filter(([, stat]) => stat.comments >= COMMENT_THEMES.minSharedComments && stat.videoIds.length >= COMMENT_THEMES.minVideos && stat.videoIds.length / read.length <= TOPICS.maxShare)
    .sort((a, b) => b[1].comments - a[1].comments || a[0].localeCompare(b[0]));
  const traits: Trait[] = sorted.map(([keyword, stat]) => {
    const videosWithKeyword = new Set(stat.videoIds);
    return {
      id: `comment:${keyword}`,
      label: keyword,
      phrase: `mention ${keyword}`,
      has: (video) => {
        const comments = known(video);
        if (!comments) return undefined;
        return videosWithKeyword.has(video.id);
      },
    };
  });
  const comparison = topVsRest(snapshot, usual, traits, { ...TOP_VS_REST, minRest: COMMENT_THEMES.minRest });
  if (!comparison.measured) return unmeasured(comparison.notMeasured ?? NOT_USUAL, topWithComments, restWithComments);
  const byKeyword = new Map(sorted);
  const themes: CommentTheme[] = comparison.traits.map((trait) => {
    const stat = byKeyword.get(trait.label);
    const supplied = names !== undefined && Object.hasOwn(names, trait.label) ? names[trait.label] : undefined;
    const name = acceptedName(typeof supplied === "string" ? supplied : undefined, kept);
    return {
      id: trait.id,
      keyword: trait.label,
      ...(name !== undefined ? { name } : {}),
      comments: stat?.comments ?? 0,
      videos: stat?.videoIds.length ?? 0,
      top: trait.top,
      rest: trait.rest,
      differencePoints: trait.differencePoints,
      p: trait.p,
      reported: trait.reported,
      excerpts: trait.reported ? excerptsFor(trait.label, read) : [],
    };
  });
  return { measured: true, topWithComments, restWithComments, tried: comparison.tried, shuffles: comparison.shuffles, themes };
}

/** Markdown lines for the part, including its heading. A reported theme keeps "(provisional)". */
export function commentThemeLines(part: CommentThemes): string[] {
  const out = ["## Viewer comment themes", "", "Comments are what some viewers wrote, not the audience. Correlation, not cause.", ""];
  if (!part.measured) return [...out, part.notMeasured ?? NOT_USUAL];
  for (const theme of part.themes) {
    if (!theme.reported) continue;
    const name = theme.name !== undefined ? ` — "${theme.name}" (judgment)` : "";
    out.push(`- ${theme.keyword}${name}: ${theme.comments} comments on ${theme.videos} videos. ${theme.top[0]} of ${theme.top[1]} top videos vs ${theme.rest[0]} of ${theme.rest[1]} others · more common among top videos (provisional).`);
    for (const excerpt of theme.excerpts) out.push(`  Excerpt: "${excerpt.text}" — ${excerpt.title} (${excerpt.videoId})`);
  }
  const reported = part.themes.filter((theme) => theme.reported).length;
  out.push(
    reported
      ? `${part.tried} themes tried, ${reported} more common among top videos (significance corrected for ${part.tried} tries, ${part.shuffles.toLocaleString("en-US")} shuffles).`
      : `No theme is clearly more common among top videos (${part.tried} tried).`,
  );
  return out;
}
