/**
 * Every threshold Unbox uses, in one place. These are Unbox's own choices, not YouTube's,
 * and each one is printed by `explain`. Change one only with calibration numbers (AGENTS.md).
 */

/** Videos this long or shorter are treated as Shorts and left out. YouTube Shorts can be up to 3 minutes. */
export const SHORTS_MAX_SECONDS = 180;

/**
 * Channel breakdown selection (spec: design/specs/2026-12-08-channel-breakdown-selection.md).
 * The counts are the ones R2 states. The window is the definition of "the last 12 months":
 * this many days of `dayMs`, and the start instant is inside. Neither is a calibrated threshold.
 */
export const BREAKDOWN = {
  mostViewed: 5,
  newest: 5,
  windowDays: 365,
  dayMs: 86_400_000,
} as const;

/**
 * Breakdown lines (spec: design/specs/2026-12-08-breakdown-keep-change.md).
 * The floor is section 9's count of 6, whatever the selection size.
 * The cuts are the PRD's recurrence levels, compared unrounded.
 * provisional stays true until calibration (#17). These are not a new threshold.
 */
export const BREAKDOWN_LINES = {
  /** Established and small channels. A channel with 1 to 9 long-form videos uses CHANNEL_TIER.earlyReadableFloor. */
  readableFloor: 6,
  recurrenceHigh: 0.8,
  recurrenceMedium: 0.65,
  recurrenceLow: 0.5,
  provisional: true,
  /** A series name needs this many videos. Not a calibrated threshold. */
  minSeriesVideos: 3,
} as const;

/**
 * Video teardown (R4; spec: design/specs/2026-12-09-video-teardown.md).
 * hookSeconds is the first 30 seconds R4 states. minCompared is section 9's floor of 5 other videos.
 * Neither is a calibrated threshold. provisional is not set.
 */
export const VIDEO_TEARDOWN = {
  hookSeconds: 30,
  minCompared: 5,
} as const;

/** Script structure (spec 2026-12-21-patterns-summary-script-structure, part C). Provisional until calibration. */
export const SCRIPT_STRUCTURE = {
  minTranscripts: 3,
  minChapters: 3,
  minListItems: 3,
  rehookAfterSeconds: 30,
  endingSeconds: 60,
  markerGapSeconds: 20,
  provisional: true,
} as const;

/**
 * Visual style from public preview frames (R6; spec: design/specs/2026-12-09-visual-style.md).
 * maxIntervalSeconds is the 10 seconds section 9 proposes. minMeasured is the floor of 6, whatever the selection size.
 * maxSheets is the cap on sheets read in full. cacheDays is principle 8.
 * None of these is a calibrated threshold. There is no provisional mark on the 10 seconds.
 */
export const VISUAL_STYLE = {
  maxIntervalSeconds: 10,
  minMeasured: 6,
  maxSheets: 12,
  cacheDays: 7,
} as const;

/** Views relative to the channel's usual level (spec: design/specs/2026-12-07-usual-level-ratio.md). */
export const USUAL_LEVEL = {
  /** Most neighbours taken on each side of a video, by upload order. */
  window: 10,
  /** Fewest neighbours on each side for a video to get a ratio. */
  minPerSide: 5,
  /** Fewest eligible videos for the established tier. Smaller channels use CHANNEL_TIER. */
  minEligible: 20,
  /** Videos younger than this are still gathering views. Established channels leave them out. */
  minAgeDays: 28,
  /** No ratio when the usual level is below this many views (no-key views are rounded). */
  minUsualLevel: 100,
} as const;

/**
 * Small and new channels (issue #206; spec: design/specs/2026-12-19-small-channel-thresholds.md).
 * These cuts are new and stay provisional until calibration. Established channels keep USUAL_LEVEL.
 */
export const CHANNEL_TIER = {
  /** 1 or 2 long-form videos: list each video, and do not compare views. */
  ultraMax: 2,
  /** 3 to 9 long-form videos. */
  earlyMax: 9,
  /** Early tier: fewest compared videos for a ratio against the other videos. */
  earlyMinCompared: 3,
  /** Early tier: readable transcripts and measured visual styles. */
  earlyReadableFloor: 3,
  /** Small tier: most neighbours on each side. */
  smallWindow: 4,
  /** Small tier: fewest neighbours on each side before falling back to the other videos. */
  smallMinPerSide: 2,
  smallMinTop: 2,
  smallMinRest: 5,
  smallMinTopWithTrait: 2,
} as const;

/**
 * Few-video report (spec: design/specs/2026-12-17-few-video-headlines.md).
 * The mode is on when the usual level is not measured. That gate is this minimum.
 */
export const FEW_VIDEO = { minEligible: USUAL_LEVEL.minEligible } as const;

/** "Outperformer" label (spec: design/specs/2026-12-07-outperformer-label.md). Provisional until calibration (#17). */
export const OUTPERFORMER = { ratio: 3, provisional: true } as const;

/** Top videos vs the rest (spec: design/specs/2026-12-07-top-vs-rest-and-length.md). Shuffles: max(minShuffles, shufflesPerTrait × traits tried). */
export const TOP_VS_REST = { minTop: 3, minRest: 10, minTopWithTrait: 3, minDifferencePoints: 20, minShuffles: 1000, shufflesPerTrait: 40, alpha: 0.05, seed: 20261207, correction: "holm" } as const;

/**
 * Viewer comment themes (spec: design/specs/2026-12-09-comment-themes.md).
 * The comparison thresholds stay in TOP_VS_REST. This call passes minRest below.
 * The keyword share stays TOPICS.maxShare. A name is not a threshold.
 */
export const COMMENT_THEMES = { minComments: 20, minTop: 3, minRest: 5, minSharedComments: 2, minVideos: 2 } as const;

/**
 * Viewer Insights (issue #215; spec: design/specs/2026-12-19-viewer-insights.md).
 * A group item is recurring at minComments. Each item keeps at most maxExcerpts sample sentences.
 * These cuts are new and stay provisional until calibration. The printed sentence does not add "provisional".
 */
/**
 * A question theme names a channel topic: a word in at least topicMinTitles long-form titles that no measured title frame keeps.
 * A request is named after at most requestObjectMaxWords words of what it asks for.
 */
export const VIEWER_INSIGHTS = { minComments: 2, maxExcerpts: 2, provisional: true, topicMinTitles: 2, requestObjectMaxWords: 4 } as const;

/** Length (same spec, Part 2): periods are quarters when at least 80% of videos are dated, else blocks of 10 by upload order. */
export const LENGTH = { minVideos: 10, datedShareForQuarters: 0.8, blockSize: 10, minPerPeriod: 3 } as const;

/** Upload cadence (spec: design/specs/2026-12-08-upload-cadence.md). A month is this many days, and a shorter span is not a monthly rate. */
export const CADENCE = { monthDays: 30 } as const;

/** Title forms and repeated title frames (spec: design/specs/2026-12-07-title-forms.md). */
export const TITLE_FRAMES = {
  minTitles: 3,
  minShare: 0.15,
  keepWordMinTitles: 3,
  keepWordMaxShare: 0.6,
  changeLineMinShare: 0.3,
  titleCaseShare: 0.5,
  /** words-short: this many words or fewer. */
  shortWords: 6,
  /** words-long: this many words or more. */
  longWords: 11,
  /** A trait is listed only when it is seen in at least this many titles. */
  minSeen: 2,
  /** A title looks English when at least this share of its words are function words. */
  englishStopwordShare: 0.15,
  /** The channel is treated as English when at least this share of titles look English. */
  englishTitleShare: 0.5,
  /** caps-word: an all-capitals word of at least this many letters, and not a known acronym. */
  capsMinLetters: 3,
  /** A word is a proper noun when it is capitalized mid-title in at least this many titles. */
  properNounMinTitles: 2,
  /** An -ing word becomes a slot at this many letters. */
  ingMinLetters: 5,
  /** A frame needs at least this many tokens. */
  frameMinTokens: 3,
  /** Title Case looks at words of at least this many letters after the first word. */
  titleCaseWordLetters: 4,
  /** Title Case needs at least this many of those words, each starting with a capital. */
  titleCaseMinWords: 2,
} as const;

/**
 * Draft-title similarity (R5, decision 1B and 8A).
 * similarityPercent is Unbox's own threshold. provisional stays true until calibration (#17).
 */
export const TITLE_CHECK = { similarityPercent: 70, provisional: true } as const;

/** Topic groups (spec: design/specs/2026-12-07-topic-groups.md). minLongForm is the channel teardown minimum; minRatios is how many ratios a group needs before a median or an outperformer count is shown. */
export const TOPICS = {
  minVideos: 3,
  maxShare: 0.4,
  mergeJaccard: 0.6,
  descriptionMaxShare: 0.3,
  descriptionChars: 300,
  maxGroups: 12,
  minRatios: 3,
  minLongForm: 10,
  /** Words shorter than this are not keywords (words of 2 letters or fewer). */
  minKeywordLetters: 3,
} as const;

/** Thumbnail patterns (spec: design/specs/2026-12-07-thumbnail-patterns.md). */
export const THUMBNAILS = {
  minMeasured: 10,
  familyMaxDistance: 10,
  familyMinSize: 3,
  familyChangeShare: 0.5,
  textLarge: 0.15,
  bigShape: 0.35,
  cacheDays: 7,
  textEdgeDiff: 50,
  textEdgeMin: 8,
  /** Brighter or darker than the channel's median brightness by more than this. */
  brightnessMargin: 0.1,
  /** High contrast: above this quantile of the channel's thumbnails. */
  contrastQuantile: 0.75,
  /** A colour bucket is a trait only when it is one of the dominant hues in at least this many thumbnails. */
  hueMinCount: 3,
  /** Large-text estimate: two luma clusters at least this far apart (0–255). */
  textClusterGap: 100,
  /** A text region is kept when it is at least this many blocks wide. */
  textRegionMinBlocks: 3,
  /** Large-text estimate: square blocks of this many pixels. */
  textBlockSize: 8,
} as const;

/** Inflection point (spec: design/specs/2026-12-07-inflection-point.md). Provisional until calibration (#17). */
export const INFLECTION = { provisional: true, minEligible: 30, minRise: 2, heldFor: 8, before: 10, minBefore: 10, rolling: 5, minLevel: 100, compareWindow: 20, minChangePoints: 20, minChangeVideos: 3, maxChanges: 5, datedShareForCadence: 0.8 } as const;

/**
 * Several channels in one run (PRD R1).
 * maxPerRun is the maintainer's limit. A pattern is listed side by side only when it passes its own
 * rule in at least minShared channels; fewer than that stays on that channel's teardown.
 */
export const CHANNELS = { maxPerRun: 5, minShared: 2 } as const;

/**
 * Recent views-drop note (issue #204).
 * The note prints when at least minNewest newest long-form videos have views and
 * their median is at most maxShareOfTop of the most-viewed video.
 * This share is Unbox's own cut. It stays provisional until calibration.
 */
export const VIEWS_DROP = {
  minNewest: 3,
  maxShareOfTop: 0.1,
  provisional: true,
} as const;

/**
 * Newly uploaded videos (issue #234).
 * A video younger than minAgeDays is left out of the bottom opening group and the views-drop note.
 * This cut is Unbox's own. It stays provisional until calibration.
 */
export const NEW_VIDEO = {
  minAgeDays: 7,
  provisional: true,
} as const;

/**
 * Report key figures and wording.
 * Cadence needs minDatedForCadence dated long-form videos and datedShareForCadence of them dated.
 * The wording bands are on the median gap in days; the first matching band is used.
 */
export const REPORT = {
  minDatedForCadence: 10,
  datedShareForCadence: 0.8,
  maxEvidence: 3,
  /** Median gap at or below this many days: "Daily". */
  cadenceDailyMax: 1.5,
  /** Then, at or below this: "2–3 a week". */
  cadenceFewPerWeekMax: 3.5,
  /** Then, inside this range: "Weekly". */
  cadenceWeeklyMin: 6,
  cadenceWeeklyMax: 8,
  /** Then, inside this range: "Every 2 weeks". */
  cadenceBiweeklyMin: 12,
  cadenceBiweeklyMax: 16,
  /** Then, inside this range: "Monthly". Anything else: "Every N days". */
  cadenceMonthlyMin: 27,
  cadenceMonthlyMax: 33,
  /** A weekday is named when it holds at least this share of dated uploads. */
  weekdayShare: 0.5,
  /** Usual-level figure: median of this many newest measured videos. */
  usualLevelNewest: 10,
  /** Keep, Change and Do this next: at most this many lines. The share card uses the same cap. */
  maxLines: 3,
  /** The timeline uses dates when at least this share of plotted videos is dated. */
  datedShareForAxis: 0.8,
  /** Log scale when the highest views exceed this multiple of the median usual level. */
  logScaleRatio: 10,
} as const;

/**
 * What changed since the last local run (issue #218).
 * Display caps, not calibrated thresholds. The comparison itself adds no view threshold.
 */
export const SNAPSHOT_DIFF = {
  maxNewVideos: 10,
  maxRising: 5,
} as const;
