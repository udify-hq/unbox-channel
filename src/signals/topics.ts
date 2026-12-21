import { OUTPERFORMER, SHORTS_MAX_SECONDS, TOPICS } from "../config.ts";
import { median, ratioShown } from "../stats.ts";
import { STOPWORDS, words } from "../text.ts";
import type { ChannelSnapshot } from "../types.ts";
import type { Trait } from "./traits.ts";
import { isShortVideo } from "../shorts.ts";

/**
 * Topic groups by shared title keywords (PRD R1, R7, R8).
 * Spec: design/specs/2026-12-07-topic-groups.md. Pure: snapshot and ratios in, groups out.
 */

export interface TopicGroup {
  id: string;
  keywords: string[];
  /**
   * The group's name in a sentence: the run of title words that holds every keyword when at least half of the
   * group's titles share it ("ghi chép sau 1.000 giờ nấu cơm"), otherwise the keywords in the order the titles
   * use them. The keywords themselves stay sorted, which scrambles a phrase. Set when there are 2 or more keywords.
   */
  phrase?: string;
  videos: string[];
  /** Undefined when no video in the group has a public view count. */
  medianViews?: number;
  medianRatio?: number;
  withRatio: number;
  outperformers?: number;
  newest: string;
  oldest: string;
}

export interface TopicGroups {
  measured: boolean;
  groups: TopicGroup[];
  other: number;
  /** Outperformer counts use OUTPERFORMER.ratio and must be labelled provisional while this is true. */
  provisional: boolean;
  notMeasured?: string;
}

/**
 * Common verbs and filler words that say nothing about a topic ("How to make…", "Why it works"). Like stopwords,
 * they are never keywords. Added after a live run where "work", "make" and "get" formed groups.
 */
export const GENERIC_WORDS = new Set(
  `make makes made making get gets got getting work works worked working use uses used using know knows knew known
  go goes going went gone see sees saw seen look looks looking way ways thing things new best good better great real
  need needs want wants find finds found try tries tried take takes took taken give gives gave come comes came
  keep keeps let lets put say says said tell tells think thinks thought feel feels show shows start starts stop stops
  happen happens happened time times day days year years people everything something nothing anything one two first last
  big little right wrong part video videos watch like`
    .split(/\s+/)
    .filter(Boolean),
);

/** Strip a trailing contraction so "here's" is checked as "here". Catchphrases keep the original words() token. */
function topicStem(word: string): string {
  const normalized = word.replace(/’/g, "'");
  if (normalized.endsWith("n't")) return normalized.slice(0, -3);
  return normalized.replace(/'(?:s|re|ve|ll|d|m)$/i, "");
}

/** Words kept as keywords: no stopwords, no generic words, no numbers, no words shorter than TOPICS.minKeywordLetters. */
function contentWords(text: string): string[] {
  const kept: string[] = [];
  for (const word of words(text.toLowerCase())) {
    const stem = topicStem(word);
    if (STOPWORDS.has(word) || STOPWORDS.has(stem) || GENERIC_WORDS.has(word) || GENERIC_WORDS.has(stem)) continue;
    if (/^\d+$/.test(stem) || stem.length < TOPICS.minKeywordLetters) continue;
    kept.push(stem);
  }
  return kept;
}

/** The shortest run of title words that holds every keyword, lower-cased, or undefined. At most 8 words. */
function keywordWindow(title: string, keywords: readonly string[]): string | undefined {
  const tokens = words(title.toLowerCase());
  const stems = tokens.map(topicStem);
  let best: [number, number] | undefined;
  for (let start = 0; start < tokens.length; start++) {
    if (!keywords.includes(stems[start]!)) continue;
    const missing = new Set(keywords);
    for (let end = start; end < tokens.length && end - start < 8; end++) {
      missing.delete(stems[end]!);
      if (missing.size === 0) {
        if (!best || end - start < best[1] - best[0]) best = [start, end];
        break;
      }
    }
  }
  return best ? tokens.slice(best[0], best[1] + 1).join(" ") : undefined;
}

/** A phrase shared by at least half of the group's titles, or undefined. */
function groupPhrase(titles: readonly string[], keywords: readonly string[]): string | undefined {
  if (keywords.length < 2) return undefined;
  const counts = new Map<string, number>();
  for (const title of titles) {
    const window = keywordWindow(title, keywords);
    if (window) counts.set(window, (counts.get(window) ?? 0) + 1);
  }
  const [phrase, seen] = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0] ?? [];
  if (phrase && seen !== undefined && seen * 2 >= titles.length) return phrase;
  // No shared run of words: the keywords in the order the titles use them, not in alphabetical order.
  const place = new Map<string, number[]>();
  for (const title of titles) {
    const stems = words(title.toLowerCase()).map(topicStem);
    stems.forEach((stem, index) => {
      if (keywords.includes(stem)) place.set(stem, [...(place.get(stem) ?? []), index / Math.max(1, stems.length)]);
    });
  }
  const at = (word: string): number => median(place.get(word) ?? [1]) ?? 1;
  return [...keywords].sort((a, b) => at(a) - at(b) || a.localeCompare(b)).join(" ");
}

/** Extract keywords from title and description according to spec rules. */
function extractKeywords(
  title: string,
  description: string | undefined,
  titleKeywordsInChannel: Set<string>,
  allTitleWords: Set<string>,
  descriptionWordCounts: Map<string, number>,
  totalVideos: number,
  cfg: typeof TOPICS = TOPICS,
): Set<string> {
  const result = new Set<string>();

  const titleWords = contentWords(title);

  // Handle plurals by checking against all words in the channel
  for (const w of titleWords) {
    if (w.endsWith("es") && allTitleWords.has(w.slice(0, -2))) {
      result.add(w.slice(0, -2));
    } else if (w.endsWith("s") && allTitleWords.has(w.slice(0, -1))) {
      result.add(w.slice(0, -1));
    } else {
      result.add(w);
    }
  }

  // Description keywords: first 300 chars only
  if (description) {
    const descWords = contentWords(description.slice(0, cfg.descriptionChars));

    for (const w of descWords) {
      // Must be a title keyword somewhere in the channel
      if (!titleKeywordsInChannel.has(w)) continue;

      // Must appear in fewer than 30% of descriptions
      const descCount = descriptionWordCounts.get(w) ?? 0;
      if (descCount / totalVideos >= cfg.descriptionMaxShare) continue;

      result.add(w);
    }
  }

  return result;
}

/** Compute Jaccard similarity between two video sets. */
function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function notMeasuredTopicGroups(reason: string): TopicGroups {
  return { measured: false, groups: [], other: 0, provisional: OUTPERFORMER.provisional, notMeasured: reason };
}

interface TopicGroupsOptions {
  ratios: Map<string, number>;
  cfg?: typeof TOPICS;
}

export function topicGroups(
  snapshot: ChannelSnapshot,
  opts: TopicGroupsOptions,
): TopicGroups {
  const cfg = opts.cfg ?? TOPICS;
  const { ratios } = opts;

  // Filter to long-form videos only
  const longFormVideos = snapshot.videos.filter(
    (v) => !isShortVideo(v),
  );

  if (longFormVideos.length < cfg.minLongForm) {
    return notMeasuredTopicGroups(
      `Not measured: ${longFormVideos.length} ${longFormVideos.length === 1 ? "long-form video" : "long-form videos"}, ${cfg.minLongForm} needed.`,
    );
  }

  // First pass: collect all title keywords across the channel
  const allTitleWords = new Set<string>();
  const descriptionWordCounts = new Map<string, number>();

  // Collect all words from all titles first
  for (const video of longFormVideos) {
    const titleWords = contentWords(video.title);
    titleWords.forEach((w) => allTitleWords.add(w));
  }

  // Handle plurals by looking across the entire channel
  const titleKeywordsInChannel = new Set<string>();
  for (const w of allTitleWords) {
    if (w.endsWith("es") && allTitleWords.has(w.slice(0, -2))) {
      titleKeywordsInChannel.add(w.slice(0, -2));
    } else if (w.endsWith("s") && allTitleWords.has(w.slice(0, -1))) {
      titleKeywordsInChannel.add(w.slice(0, -1));
    } else {
      titleKeywordsInChannel.add(w);
    }
  }

  // Count description words
  for (const video of longFormVideos) {

    if (video.description) {
      const descWords = contentWords(video.description.slice(0, cfg.descriptionChars));
      for (const w of descWords) {
        descriptionWordCounts.set(w, (descriptionWordCounts.get(w) ?? 0) + 1);
      }
    }
  }

  // Second pass: extract keywords for each video
  const videoKeywords = new Map<string, Set<string>>();
  for (const video of longFormVideos) {
    const keywords = extractKeywords(
      video.title,
      video.description,
      titleKeywordsInChannel,
      allTitleWords,
      descriptionWordCounts,
      longFormVideos.length,
      cfg,
    );
    videoKeywords.set(video.id, keywords);
  }

  // Find candidate keywords: in at least minVideos videos, at most maxShare of channel
  const keywordCounts = new Map<string, Set<string>>();
  for (const [videoId, keywords] of videoKeywords) {
    for (const keyword of keywords) {
      if (!keywordCounts.has(keyword)) {
        keywordCounts.set(keyword, new Set());
      }
      keywordCounts.get(keyword)!.add(videoId);
    }
  }

  const candidates: Array<{ keyword: string; videos: Set<string> }> = [];
  for (const [keyword, videoIds] of keywordCounts) {
    if (
      videoIds.size >= cfg.minVideos &&
      videoIds.size / longFormVideos.length <= cfg.maxShare
    ) {
      candidates.push({ keyword, videos: videoIds });
    }
  }

  // Merge candidates with Jaccard >= mergeJaccard
  // Sort by video count desc, then alphabetically for determinism
  candidates.sort((a, b) => {
    if (b.videos.size !== a.videos.size) {
      return b.videos.size - a.videos.size;
    }
    return a.keyword.localeCompare(b.keyword);
  });

  const topics: Array<{ keywords: string[]; videos: Set<string> }> = [];
  const merged = new Set<number>();

  for (let i = 0; i < candidates.length; i++) {
    if (merged.has(i)) continue;

    const topic = {
      keywords: [candidates[i]!.keyword],
      videos: new Set(candidates[i]!.videos),
    };

    // Try to merge with later candidates
    let didMerge = true;
    while (didMerge) {
      didMerge = false;
      for (let j = i + 1; j < candidates.length; j++) {
        if (merged.has(j)) continue;

        const j_similarity = jaccard(topic.videos, candidates[j]!.videos);
        if (j_similarity >= cfg.mergeJaccard) {
          topic.keywords.push(candidates[j]!.keyword);
          for (const vid of candidates[j]!.videos) {
            topic.videos.add(vid);
          }
          merged.add(j);
          didMerge = true;
        }
      }
    }

    topics.push(topic);
  }

  // Sort topics by video count desc, then first keyword alphabetically
  topics.sort((a, b) => {
    if (b.videos.size !== a.videos.size) {
      return b.videos.size - a.videos.size;
    }
    return a.keywords[0]!.localeCompare(b.keywords[0]!);
  });

  // Assign videos to groups (each video in at most one group)
  const assignedVideos = new Set<string>();
  const groups: TopicGroup[] = [];

  for (const topic of topics) {
    // Collect unassigned videos first
    const topicVideos: string[] = [];
    for (const videoId of topic.videos) {
      if (!assignedVideos.has(videoId)) {
        topicVideos.push(videoId);
      }
    }

    // Drop groups with fewer than minVideos; their videos return to the pool
    if (topicVideos.length < cfg.minVideos) continue;

    // Mark videos as assigned only after the length check passes
    for (const videoId of topicVideos) {
      assignedVideos.add(videoId);
    }

    // Compute group statistics
    const groupVideoObjs = longFormVideos.filter((v) => topicVideos.includes(v.id));
    const views = groupVideoObjs.map((v) => v.views).filter((v): v is number => v !== undefined);
    const medianViews = median(views);

    const groupRatios = topicVideos.map((id) => ratios.get(id)).filter((r): r is number => r !== undefined);
    const withRatio = groupRatios.length;
    const medianRatio = withRatio >= cfg.minRatios ? median(groupRatios) : undefined;
    const outperformers = groupRatios.filter((r) => r >= OUTPERFORMER.ratio).length;

    // Find newest and oldest by upload order (videos are newest first in snapshot)
    const indices = topicVideos.map((id) => longFormVideos.findIndex((v) => v.id === id));
    const newest = topicVideos[indices.indexOf(Math.min(...indices))]!;
    const oldest = topicVideos[indices.indexOf(Math.max(...indices))]!;

    // Sort keywords alphabetically for display
    topic.keywords.sort();

    const groupId = `topic-${topic.keywords.join("-")}`;
    const phrase = groupPhrase(
      topicVideos.map((id) => longFormVideos.find((v) => v.id === id)?.title ?? ""),
      topic.keywords,
    );
    groups.push({
      id: groupId,
      keywords: topic.keywords,
      ...(phrase ? { phrase } : {}),
      videos: topicVideos,
      medianViews,
      medianRatio,
      withRatio,
      outperformers: withRatio >= cfg.minRatios ? outperformers : undefined,
      newest,
      oldest,
    });

    // Limit to maxGroups
    if (groups.length >= cfg.maxGroups) break;
  }

  const other = longFormVideos.length - assignedVideos.size;

  return {
    measured: true,
    groups,
    other,
    provisional: OUTPERFORMER.provisional,
  };
}

/** One `topic:<id>` trait per group for the top-vs-rest comparison (spec section "Traits sent to top vs rest"). */
export function topicTraits(r: TopicGroups): Trait[] {
  if (!r.measured) return [];
  return r.groups.map((g) => {
    const ids = new Set(g.videos);
    const name = g.keywords.join(" · ");
    return { id: `topic:${g.id}`, label: `Group '${name}'`, phrase: `are in the group '${name}'`, has: (v) => ids.has(v.id) };
  });
}

/** Markdown lines for the Topic groups section. */
export function topicLines(r: TopicGroups, longForm: number): string[] {
  if (!r.measured) return [`Not measured: ${(r.notMeasured ?? "").replace(/^Not measured: /, "").replace(/\.$/, "")}.`];
  if (!r.groups.length) return [`No clear group: titles share no keyword in ${TOPICS.minVideos} or more videos.`];
  const inGroups = longForm - r.other;
  const prov = r.provisional ? " (provisional)" : "";
  return [
    `Groups by shared title keywords. ${longForm} long-form videos: ${inGroups} in ${r.groups.length} ${r.groups.length === 1 ? "group" : "groups"}, ${r.other} other.`,
    "Median ratio: Unbox estimate · not YouTube data.",
    "",
    `| Group (keywords) | Videos | Median views | Median ratio | Outperformers${prov} |`,
    "|---|---|---|---|---|",
    ...r.groups.map(
      (g) =>
        `| ${g.keywords.join(" · ")} | ${g.videos.length} | ${g.medianViews !== undefined ? Math.round(g.medianViews).toLocaleString("en-US") : "n/a"} | ${g.medianRatio !== undefined ? `${ratioShown(g.medianRatio).toFixed(1)}×` : `n/a (${g.withRatio} with a ratio)`} | ${g.outperformers !== undefined ? `${g.outperformers} of ${g.withRatio}` : "n/a"} |`,
    ),
  ];
}
