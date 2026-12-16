import { BREAKDOWN, BREAKDOWN_LINES, CADENCE, CHANNELS, COMMENT_THEMES, INFLECTION as I, LENGTH as L, OUTPERFORMER, REPORT, SHORTS_MAX_SECONDS, THUMBNAILS as TH, TITLE_CHECK, TITLE_FRAMES as TF, TOPICS, TOP_VS_REST as T, USUAL_LEVEL as U, VIDEO_TEARDOWN, VISUAL_STYLE } from "./config.ts";

/** Signals `explain` prints, in this order. Every one has an entry below. */
export const SIGNALS = ["usual-level", "top-vs-rest", "comment-themes", "length", "cadence", "inflection", "report", "topic-groups", "title-forms", "thumbnails", "several-channels", "breakdown-selection", "breakdown", "video-teardown", "diff", "visual-style", "next-video-ideas", "mine"] as const;

export type SignalId = (typeof SIGNALS)[number];

/** How each number is computed, in plain words, with its thresholds. Printed by `explain` (issue #14). */
export const EXPLAIN: Record<SignalId, string> = {
  "usual-level": [
    "Views relative to the channel's usual level. Unbox estimate · not YouTube data.",
    `Eligible videos: long-form (over ${SHORTS_MAX_SECONDS} seconds), with a public view count, and at least ${U.minAgeDays} days old. In no-key mode an undated video counts as old enough when a newer video in upload order is dated at least ${U.minAgeDays} days ago.`,
    `Usual level of a video: the median views of the same number of eligible videos uploaded just before and just after it, by upload order, up to ${U.window} on each side. A video needs at least ${U.minPerSide} on each side, so the ${U.minPerSide} newest and ${U.minPerSide} oldest eligible videos get no ratio.`,
    `Ratio: views divided by the usual level. No ratio when the usual level is under ${U.minUsualLevel} views. The channel is measured only with at least ${U.minEligible} eligible videos.`,
    `Videos are sorted by ratio. Videos with a ratio of ${OUTPERFORMER.ratio.toFixed(1)}× or more, as printed, are labelled '${OUTPERFORMER.provisional ? "outperformer (provisional)" : "outperformer"}'. The threshold is Unbox's own, not YouTube's${OUTPERFORMER.provisional ? ", and stays provisional until calibration (#17) supports it" : ""}.`,
  ].join("\n"),
  "top-vs-rest": [
    "Top videos vs the rest. Unbox estimate · not YouTube data. Correlation, not cause.",
    `Top videos: measured videos labelled 'outperformer (provisional)' (ratio ${OUTPERFORMER.ratio.toFixed(1)}× or more as printed). The rest: the other measured videos. Videos with no ratio are in neither group. At least ${T.minTop} top videos and ${T.minRest} others are needed.`,
    `A trait is 'more common among top videos (provisional)' when at least ${T.minTopWithTrait} top videos have it, its share among top videos is at least ${T.minDifferencePoints} points higher than among the others, and it passes a permutation test: the labels are shuffled ${T.minShuffles} times (or ${T.shufflesPerTrait} times the number of traits tried, whichever is more) with fixed seed ${T.seed}, and Holm's correction (${T.correction}) at ${T.alpha} is applied across all traits tried.`,
    "The report prints how many traits were tried. A trait answered the same for every video is not tried.",
  ].join("\n"),
  "comment-themes": [
    "Viewer comment themes. Comments are what some viewers wrote, not the audience. Correlation, not cause.",
    `Public comments grouped by one shared keyword. A keyword is a words() token of the lowercased comment, minus stopwords, minus generic words, minus a digit-only token, minus a token shorter than ${TOPICS.minKeywordLetters} letters. The title and the description are not read. Themes are not merged.`,
    `A keyword is a theme when it is in at least ${COMMENT_THEMES.minSharedComments} kept comments from at least ${COMMENT_THEMES.minVideos} videos in the top and rest groups, and on at most ${(TOPICS.maxShare * 100).toFixed(0)}% of the videos in those groups whose comments were read. The same <= test topic groups use.`,
    `Minimum: ${COMMENT_THEMES.minComments} comments on each of at least ${COMMENT_THEMES.minTop} top videos and ${COMMENT_THEMES.minRest} others. Below that, Not measured, and no excerpt is printed. A shorter list does not count toward that minimum. Once the part is measured, a shorter list still answers the theme. A missing list and turned-off comments are left out of the shares.`,
    `The comparison is the top-vs-rest test with minRest ${COMMENT_THEMES.minRest} for this call only. The main comparison still needs ${T.minRest} others, and its tried count does not change. Holm's correction is across the themes tried in this part only.`,
    `A theme is more common among top videos (provisional) when at least ${T.minTopWithTrait} top videos have it, its share is at least ${T.minDifferencePoints} points higher, and it passes the permutation test: the labels are shuffled ${T.minShuffles} times (or ${T.shufflesPerTrait} times the themes tried, whichever is more) with fixed seed ${T.seed}, and Holm's correction (${T.correction}) at ${T.alpha} is applied. The provisional mark stays until calibration (#17).`,
    "The name is judgment. The command does not write a name and does not call a model. A name is given with --comment-theme-names, or with the commentThemeNames map on teardown_channel. It is printed only when, after trim, it has no line break, it is 1 to 10 words, and no 4 consecutive words of it match 4 consecutive words of a kept comment. The keyword stays. The counts stay.",
    "Each kept comment that carries a reported theme contributes the sentence that contains the keyword. No author name. An @handle or a URL to a user's channel inside that sentence is shown as \"@…\". The JSON stores those sentences and not the rest of the comment.",
  ].join("\n"),
  length: [
    "Length of long-form videos: shortest, 25th percentile, median, 75th percentile, longest.",
    `Per period: calendar quarters when at least ${L.datedShareForQuarters * 100}% of videos have an exact date, otherwise blocks of ${L.blockSize} videos by upload order. A period with fewer than ${L.minPerPeriod} videos shows n/a. Periods and top vs rest need at least ${L.minVideos} videos with a known length.`,
    "Traits for the top-vs-rest comparison: longer than the channel's median length; shorter than its 25th percentile.",
  ].join("\n"),
  cadence: [
    "Upload cadence and the first long-form upload. Counts of public upload dates. Correlation, not cause.",
    `Minimum: ${REPORT.minDatedForCadence} long-form videos with an exact date. Long-form means a known length over ${SHORTS_MAX_SECONDS} seconds. Shorts and unknown lengths are left out. The HTML figure also requires at least ${Math.round(REPORT.datedShareForCadence * 100)}% of its list to be dated; this part does not apply that share.`,
    "Median gap: the median of the unrounded gaps between known long-form uploads. A gap that spans undated known long-form uploads is divided by the uploads it spans. An undated video of unknown length leaves no slot. The median is rounded only for display. The HTML figure rounds each gap first, so the two medians can differ.",
    "Day of week: each dated long-form video counts toward its UTC weekday. Days with at least one video are listed Sunday-first, each as seen in N of M. No day is named as the channel's upload day.",
    `Videos per month: dated long-form videos divided by the span from the first dated long-form upload to the latest, in days, then divided by ${CADENCE.monthDays}. No monthly rate when that span is under ${CADENCE.monthDays} days: the line is the count and the span. The span does not run through the snapshot time.`,
    `Per calendar quarter, UTC, oldest first. A quarter with fewer than ${L.minPerPeriod} dated long-form videos shows n/a for the rate, the gap and the weekday. A gap that crosses a quarter boundary stays in the whole-history median and in neither quarter.`,
    "Channel age runs from the first long-form date to the snapshot time. One dated oldest long-form video is enough; the cadence minimum does not apply. Livestreams and premieres are not told apart. One that is long-form and dated is counted as an upload.",
  ].join("\n"),
  inflection: [
    "Inflection point: where the channel's usual level rose clearly and stayed. Unbox estimate · not YouTube data. Provisional until calibration.",
    `Uses the eligible videos of the usual-level part, oldest first; at least ${I.minEligible} are needed. A position needs at least ${I.minBefore} videos before it. Level before a position: median views of the ${I.before} videos before it (at least ${I.minLevel} views).`,
    `A position passes when ${I.heldFor} rolling levels in a row (each the median of ${I.rolling} videos, starting at the position) are at least ${I.minRise}× the level before, and the median of every video from it to the newest is too. Rises only.`,
    "Of consecutive passing positions, the one that best splits views into a low and a high level is kept. With several separate rises, the largest is shown and the others are counted.",
    `Before and after: up to ${I.compareWindow} videos on each side. A trait is listed when its share differs by at least ${I.minChangePoints} points and it is in at least ${I.minChangeVideos} videos on the side where it is more common; at most ${I.maxChanges}. Not tested: correlation, not cause.`,
    `Upload gap: median days between uploads on each side, given only when at least ${Math.round(I.datedShareForCadence * 100)}% of that side is dated; a gap that spans undated uploads is divided by the uploads it spans.`,
  ].join("\n"),
  report: [
    "The HTML report: one file, no script, nothing loaded from the network, saved in Unbox's cache folder (path printed); --html <file> writes a copy.",
    `Headline: the first fixed template whose condition holds: several channels share a pattern; an inflection point; a trait more common among top videos (lowest p first); a Keep line with high recurrence; a title frame in at least ${(TF.changeLineMinShare * 100).toFixed(0)}% of titles; otherwise 'No clear pattern'. Templates fill in only numbers and fixed phrases.`,
    `Key figures: cadence from the median gap between uploads (${REPORT.minDatedForCadence} dated needed, and at least ${Math.round(REPORT.datedShareForCadence * 100)}% of long-form videos dated; a gap that spans undated uploads is divided by the uploads it spans); the usual level of the ${REPORT.usualLevelNewest} newest measured videos; the highest ratio. Figures that rest on the usual level carry 'Unbox estimate · not YouTube data'.`,
    `Cadence wording, from that median gap in days: ${REPORT.cadenceDailyMax} or less is Daily; up to ${REPORT.cadenceFewPerWeekMax} is 2–3 a week; ${REPORT.cadenceWeeklyMin} to ${REPORT.cadenceWeeklyMax} is Weekly; ${REPORT.cadenceBiweeklyMin} to ${REPORT.cadenceBiweeklyMax} is Every 2 weeks; ${REPORT.cadenceMonthlyMin} to ${REPORT.cadenceMonthlyMax} is Monthly; any other gap is Every N days. A weekday is named when it holds at least ${Math.round(REPORT.weekdayShare * 100)}% of the dated uploads.`,
    `The timeline uses dates when at least ${Math.round(REPORT.datedShareForAxis * 100)}% of the plotted videos are dated, and a log scale when the highest views are over ${REPORT.logScaleRatio}× the median usual level.`,
    `Keep: traits more common among top videos (provisional) until the transcript breakdown exists, at most ${REPORT.maxLines} lines. Change: the title frame (${(TF.changeLineMinShare * 100).toFixed(0)}% or more of titles) and other parts as they land, at most ${REPORT.maxLines} lines. Do this next: only commands this version has, an unlock action first, at most ${REPORT.maxLines} lines.`,
    `Evidence lists at most ${REPORT.maxEvidence} videos per line and says how many more.`,
    "Every Not measured line has a reason and how to unlock it, or 'Nothing for you to do'.",
  ].join("\n"),
  "topic-groups": [
    "Topic groups by shared title keywords. Reports say 'group', never 'cluster'.",
    `Title keywords: words lowercased, stopwords removed, numbers removed, words shorter than ${TOPICS.minKeywordLetters} letters removed. Plurals (-s/-es) stripped when the singular also appears in the channel's titles.`,
    `Description keywords: from the first ${TOPICS.descriptionChars} characters of the description, cleaned the same way, kept only when the word is also a title keyword somewhere in the channel and appears in fewer than ${(TOPICS.descriptionMaxShare * 100).toFixed(0)}% of descriptions.`,
    `Candidate topics: a keyword in at least ${TOPICS.minVideos} videos and in at most ${(TOPICS.maxShare * 100).toFixed(0)}% of the channel's videos.`,
    `Merging: two candidates are merged when their video sets overlap with Jaccard >= ${TOPICS.mergeJaccard}. Merging repeats until no pair passes, comparing candidates by video count descending, then alphabetically.`,
    `Groups: each video belongs to at most one group. Topics are sorted by video count descending, then by the first keyword alphabetically. Each topic takes videos not yet assigned. A topic left with fewer than ${TOPICS.minVideos} videos is dropped, and its videos return to the pool for a later topic. At most ${TOPICS.maxGroups} groups are shown; further groups are folded into 'other'.`,
    `Per group: video count, median views, newest and oldest upload. The median ratio and the outperformer count are shown when at least ${TOPICS.minRatios} videos have a ratio. An outperformer is a video at ${OUTPERFORMER.ratio.toFixed(1)}× or more${OUTPERFORMER.provisional ? ", labelled provisional until calibration" : ""}.`,
    `Minimum: ${TOPICS.minLongForm} long-form videos needed to measure.`,
    "Common verbs and filler words (make, get, work, use, know, way, thing, video and a few more) are never keywords, like function words. A group with no public view count shows n/a for median views.",
    "Every group is also tried in the top-vs-rest comparison as 'in this group'; that is the only way a group is called more common among top videos.",
  ].join("\n"),
  "title-forms": [
    "Title traits and repeated title frames.",
    `Measured on long-form titles (videos over ${SHORTS_MAX_SECONDS} seconds or of unknown duration). Title traits: word count (short: ${TF.shortWords} or fewer, long: ${TF.longWords} or more), number, question, "you/your", a capitalized word of ${TF.capsMinLetters} or more letters (not a known acronym), brackets, colon or dash separator. A trait is listed when it is seen in at least ${TF.minSeen} titles.`,
    `Repeated title frames: the main part of a title (before the first separator) is masked by replacing topic words with slots ([number], [name], [-ing word], [...]) while keeping function words and words the channel reuses. A frame is a masked pattern shared by at least ${TF.minTitles} titles and at least ${(TF.minShare * 100).toFixed(0)}% of the channel's long-form titles. It must have at least ${TF.frameMinTokens} tokens and at least one kept content word or one slot.`,
    `Reused words: words that appear in at least ${TF.keepWordMinTitles} titles but in at most ${(TF.keepWordMaxShare * 100).toFixed(0)}% of them. Proper nouns (capitalized mid-title in at least ${TF.properNounMinTitles} titles) become [name]; -ing words (${TF.ingMinLetters}+ letters, not function words) become [-ing word]; numbers become [number].`,
    `A title is English when at least ${(TF.englishStopwordShare * 100).toFixed(0)}% of its words are function words. The channel is treated as English when at least ${(TF.englishTitleShare * 100).toFixed(0)}% of its titles are. On a channel that is not, only word count, number, brackets and separators are measured; frames still work.`,
    `Function words are never names. Title Case is a title whose words of ${TF.titleCaseWordLetters} or more letters after the first, function words aside, all start with a capital, with at least ${TF.titleCaseMinWords} such words. On a channel where at least ${(TF.titleCaseShare * 100).toFixed(0)}% of titles are written in Title Case, a capital says nothing, so no word becomes [name].`,
    `Every title trait and every frame is also tried in the top-vs-rest comparison. The most used frame is a Change line in the report when it is in at least ${(TF.changeLineMinShare * 100).toFixed(0)}% of titles.`,
  ].join("\n"),
  thumbnails: [
    `Thumbnails: numbers measured from each long-form video's public thumbnail (320×180). The picture is kept only in this machine's cache, for ${TH.cacheDays} days; no report, JSON file or share card contains it.`,
    "Per thumbnail: brightness (mean luma), contrast (spread of luma), the up to 2 dominant colour buckets, the share covered by large text (estimated from edges and contrast, not read), and the share taken by the largest region of one colour.",
    `Large text is estimated in blocks of ${TH.textBlockSize} pixels: an edge is a luma step over ${TH.textEdgeDiff}, a block needs at least ${TH.textEdgeMin} edges each way, the two luma clusters are at least ${TH.textClusterGap} apart, and a region is kept when it is at least ${TH.textRegionMinBlocks} blocks wide.`,
    `Families: thumbnails whose perceptual hashes differ in at most ${TH.familyMaxDistance} of 64 bits, joined in groups (single linkage); a family needs at least ${TH.familyMinSize}. When the largest family holds at least ${TH.familyChangeShare * 100}% of measured thumbnails, it is a Change line in the report.`,
    `Traits for the top-vs-rest comparison, relative to the channel: brighter or darker than its median brightness by more than ${TH.brightnessMargin}; contrast above its ${TH.contrastQuantile * 100}th percentile; each colour bucket seen in at least ${TH.hueMinCount} thumbnails; large text (${TH.textLarge * 100}% of the image or more); one big shape (${TH.bigShape * 100}% or more); each family. At least ${TH.minMeasured} measured thumbnails are needed. A video without a measured thumbnail is left out of these counts.`,
    "What a thumbnail shows (face, product or object, before/after split, map, arrow or circle, text only, other) is labelled by an agent and given with --thumbnail-labels; lines built from those labels are marked judgment.",
  ].join("\n"),
  "several-channels": [
    "Several channels, side by side.",
    `Up to ${CHANNELS.maxPerRun} reference channels in one run. Each channel is analysed on its own, against its own videos, and only then put next to the others. The same channel given more than once is rejected.`,
    `One column per channel. A pattern is listed when it passes that signal's own rule in at least ${CHANNELS.minShared} channels. The summary row says "seen in N of M channels". A pattern that passes in fewer channels stays on that channel's own teardown and is not listed here.`,
    `Title traits pass when they are listed (seen in at least ${TF.minSeen} titles). The same masked title frame passes when it meets the frame rule on a channel. A topic group passes when it is shown, and the same keywords are the same group. A top-vs-rest trait passes when it is reported. A thumbnail family passes when the largest family holds at least ${TH.familyChangeShare * 100}% of measured thumbnails. An inflection point passes when one is found.`,
  ].join("\n"),
  "breakdown-selection": [
    `Choosing the videos for a channel breakdown. Up to ${BREAKDOWN.mostViewed} most viewed long-form videos in the last 12 months, then up to ${BREAKDOWN.newest} newest, with no repeated video id. On a duplicate, the most-viewed group keeps the video and the newest group takes the next one. The function does not read pages, the cache, the clock or a model.`,
    `Long-form means a known length over ${SHORTS_MAX_SECONDS} seconds. A known length of ${SHORTS_MAX_SECONDS} seconds or less is a Short and is left out. A video with no known length is left out and counted. Livestreams and premieres are not told apart.`,
    `Most viewed: public view count, highest first, then video id ascending. A video with no numeric view count is not ranked. A view count of 0 can rank. The window is ${BREAKDOWN.windowDays} days of ${BREAKDOWN.dayMs.toLocaleString("en-US")} ms, ending at the reference time. The start instant is inside. A video dated after the reference time is outside. The reference time is the caller's now, or the snapshot's fetchedAt when that parses. With neither, this group is not selected.`,
    "Newest: snapshot order among long-form videos, newest first. A missing date does not move a video. This group is not limited to the window.",
    "When no long-form video has an exact date, the most-viewed group is not selected. An undated video is not placed in the window. The function does not write a date the snapshot did not have.",
    `The ${BREAKDOWN.mostViewed} and the ${BREAKDOWN.newest} are the counts R2 states, and the window length is the definition of the filter, not a threshold waiting on calibration.`,
  ].join("\n"),
  breakdown: [
    "A channel breakdown in three parts: what to keep, what to change to stand apart, and what not to copy. Correlation, not cause.",
    `Keep lines state recurrence next to seen in N of M. High is at least ${BREAKDOWN_LINES.recurrenceHigh} (8 of 10). Medium is at least ${BREAKDOWN_LINES.recurrenceMedium} and below ${BREAKDOWN_LINES.recurrenceHigh} (7 of 10 is medium, 13 of 20 is medium). Low is at least ${BREAKDOWN_LINES.recurrenceLow} and below ${BREAKDOWN_LINES.recurrenceMedium} (5 of 10, 6 of 10, 64 of 100). The comparison is unrounded. Below ${BREAKDOWN_LINES.recurrenceLow} the line is not shown. ${BREAKDOWN_LINES.provisional ? "The mark stays provisional until calibration (#17)." : "The provisional mark is off."} Change lines and what-not-to-copy lines have seen in N of M and no recurrence level.`,
    `Transcript patterns need at least ${BREAKDOWN_LINES.readableFloor} readable transcripts, whatever the selection size. Below that they are not measured. A readable transcript has at least 20 words after sound tags are removed.`,
    "A repeated line is the same 5-word sequence in at least two readable transcripts. Split on whitespace, lowercase, strip punctuation from the ends, keep stopwords, keep order, and do not stem. Those five words identify the line and are not printed. A Keep line marked as the hook carries the transcript sentence that contains the hook. That sentence comes from sentences(), it is never the whole transcript, and it is not a line to reuse. A Change line and a What not to copy line carry no quote.",
    `Change lines and what-not-to-copy lines name a policy section and an evidence level. A title frame uses the title-forms share of ${(TF.changeLineMinShare * 100).toFixed(0)}% of titles. A thumbnail family uses the thumbnail share of ${TH.familyChangeShare * 100}% of measured thumbnails, and thumbnails are measured only with at least ${TH.minMeasured}. Other change rows need at least half of the readable videos. One channel is not a trend. Series names are not measured. This breakdown does not take --mine. Visual style does not label characters, mascots, art style, logo or palette.`,
    "The function does not read pages, the cache or the clock, and it does not call a model. The command reads the selected videos' transcripts after the list, with the existing reader, one video at a time, and stops when YouTube refuses. It then reads those videos' preview frames, unless that walk stopped on a refusal. --confirm prints the list and exits before either read. The JSON file is breakdowns/<channel id>.json in the cache directory, and it contains no transcript and no image.",
  ].join("\n"),
  "video-teardown": [
    "Video teardown: hook, structure and pace for one video. Correlation, not cause. Counts are counts.",
    `Hook: the first ${VIDEO_TEARDOWN.hookSeconds} seconds. A segment counts when its start is a finite number strictly below ${VIDEO_TEARDOWN.hookSeconds}. The whole segment counts. A start of exactly ${VIDEO_TEARDOWN.hookSeconds} is outside. A missing start is outside. The function does not split a segment.`,
    "A question is a sentence from sentences() that ends with ?. You/your counts words() tokens equal to you or your. A number in the hook is a words() token that starts with a digit.",
    "With no segment in that window, and with a duration, the hook is the words whose index share is below the hook length divided by the duration, labelled estimated from word count. A question counts only when the whole sentence is inside that cut. No speaking rate is assumed. With no timestamps and no duration, the hook is not measured.",
    "The main question's second is the read start of the beat the caller named main question. The function does not choose which question that is.",
    "Structure: one row per kept beat, in the caller's order. The accepted names are opening, main question, body, turn and ending, one of each. A position with no read time is startWord divided by the transcript's words, labelled estimated from word count. A timestamp is that share times the duration when the duration is known.",
    "A beat ends at the next kept beat's start, or at the duration for the last beat. A read start and an estimated next start do not make a length in seconds. Length is reported for body and ending. Words per minute need a measured length in seconds. Questions per 1,000 words and you/your per 1,000 words are counted on each kept beat.",
    "A late turn is not measured: no share is defined. The turn's own share is still printed. The wording examples from the breakdown are not encoded as cuts.",
    `Against the channel: the median of other videos of the same channel, when at least ${VIDEO_TEARDOWN.minCompared} of them already have analysis results for that field. This video is not part of its own median. Below that floor, only this video's numbers. The ${VIDEO_TEARDOWN.hookSeconds}-second hook and the floor of ${VIDEO_TEARDOWN.minCompared} are the numbers R4 and section 9 state. They are not a calibrated threshold.`,
    "Quotes come only from selectQuotes. The function does not set a second cap. When the hook was placed by word count, that candidate is omitted. A beat with no read time is passed with a null start. An estimated second is not passed. No video id: the counts are still computed, and no quote is attached.",
    "The function does not read pages, the cache or the clock, and it does not call a model. The command reads one video with the existing reader and stops when YouTube refuses. Saved number files hold no transcript and no quote text. They stay until the next run of that video overwrites them.",
  ].join("\n"),
  diff: [
    "Differentiation check for a draft title. Titles only. Correlation, not cause.",
    "Three parts: how close the draft is to a title already in the breakdown, which stored title traits more common among top videos the draft has, and directions an agent wrote. This function writes no direction and does not call a model.",
    `Closeness: function words are removed, then the longest common subsequence is taken. The percentage is that length divided by the longer token list, times 100, rounded. When the longer list is empty, the percentage is 0. The line is printed only at or above ${TITLE_CHECK.similarityPercent}%. ${TITLE_CHECK.provisional ? "The threshold stays provisional until calibration (#17)." : "The threshold is not marked provisional."}`,
    `A title frame is one the title-forms rules already report: at least ${TF.minTitles} titles and at least ${(TF.minShare * 100).toFixed(0)}% of that breakdown's long-form titles. The draft matches when its masked main part equals the pattern. A frame below the ${(TF.changeLineMinShare * 100).toFixed(0)}% change line still counts. A phrase is that pattern on at least 2 breakdowns. One breakdown never produces a phrase line. Frame lines and phrase lines do not gain a provisional mark.`,
    "Title traits are copied from the breakdown, per channel, and are not added together. They stay provisional. When a trait line is printed, the part carries Unbox estimate · not YouTube data once.",
    "When nothing in the first part is found, the line is: No overlap found with the channels you broke down.",
    "The function does not read pages, the cache, the clock or a transcript, and it does not call a model. The command reads saved breakdown JSON only.",
  ].join("\n"),
  "visual-style": [
    "Visual style from public storyboard preview frames. Correlation, not cause. Editing pace is a lower bound.",
    `A picture change is any difference between consecutive hashes, including a change to or from the empty hash a flat frame already gets. Both frames of the pair are in the section. A section of n frames has at most n-1 changes. Pace is that count divided by the minutes from the first frame of the section to the last. The JSON stores the unrounded division. Every printed pace says estimated from preview frames and lower bound.`,
    `Frame time is the storyboard index times the stated interval. The hook is the frames whose time is strictly below ${VIDEO_TEARDOWN.hookSeconds} seconds. A time of exactly ${VIDEO_TEARDOWN.hookSeconds} is outside. Body and ending use a finite read startSeconds only. An estimated word-count time does not place a frame. A section with no read time is not measured.`,
    `When the stated interval is greater than ${VISUAL_STYLE.maxIntervalSeconds} seconds, or any gap between consecutive kept frames is greater than ${VISUAL_STYLE.maxIntervalSeconds} seconds, the whole visual style is not measured. The ${VISUAL_STYLE.maxIntervalSeconds} seconds is the number section 9 proposes. It is not a calibrated threshold and it has no provisional mark.`,
    `A level is read in full only when its interval is at most ${VISUAL_STYLE.maxIntervalSeconds} seconds and its sheets fit under the cap of ${VISUAL_STYLE.maxSheets}. The command does not sample past that gate and then report a pace. Sheet bytes stay in the frame cache for ${VISUAL_STYLE.cacheDays} days. The function does not decode a picture and it does not return pixels.`,
    `Large text is a frame whose text share is at least ${TH.textLarge}, the thumbnail measure's cutoff. The line says large text (estimated). Brightness, contrast and hue buckets are those same measures, passed in as numbers. The function does not run the thumbnail top-vs-rest test.`,
    "Footage type, framing and what the text does are labels the caller supplies. The share divides by the frames labelled. The line says of the frames labelled. With no labels, those rows are not measured and the measured rows are still printed. AI-generated look is a look, not a claim about how the video was made.",
    `Against the channel: the median of other videos of the same channel, when at least ${VIDEO_TEARDOWN.minCompared} of them already have analysis results. This video is not part of its own median. A field fewer than ${VIDEO_TEARDOWN.minCompared} priors have is printed without a median. The median is a median of these numbers.`,
    `Breakdown lines need at least ${VISUAL_STYLE.minMeasured} videos with a measured visual style, whatever the selection size. A footage, framing or text-role label on at least half of those videos is a keep line, kind judgment, with recurrence marked provisional until calibration. A framing label, or one dominant hue name, on at least half is a change line. The change line names Generic or Repetitive Content and creators' reports. It does not carry a recurrence level. Pace, brightness and contrast are not keep or change lines.`,
    "The function does not read pages, the cache or the clock, and it does not call a model. The command reads the videos it already handles, one at a time, and stops when YouTube refuses. Nothing is retried. A report holds numbers and labels, not the picture.",
  ].join("\n"),
  "next-video-ideas": [
    "Next video ideas. Up to 3 directions from lines the report already measured. Correlation, not cause. A direction is not a title or a script.",
    "It reads reported traits on the teardown comparison and keep lines. It does not read the breakdown file's titleTraitsMoreCommon, and it does not run the comparison again.",
    "A topic is a reported topic group whose group still has enough videos. A title angle is words-short, words-long, number, question, you, caps-word, brackets or colon-or-dash. A frame, a length trait and a thumbnail trait are not title angles.",
    "A hook is a keep line the caller marked. The code does not name the opening technique. The mark does not change the keep count.",
    `The minimum is the one in section 9. One reported topic or title trait is enough. When no topic, title angle or marked hook remains, one keep line at recurrence medium or high can be the idea, and a second keep line does not fill another slot. Recurrence medium is ${BREAKDOWN_LINES.recurrenceMedium}, the same unrounded cut the breakdown uses. A stored level that disagrees with seen and of is not used. Below that minimum the line is: No idea with enough evidence. The marks stay provisional until calibration (#17).`,
    "The sentence is judgment. The function does not write it and does not call a model. A sentence that fails the check is left off. The evidence stays. The command passes no sentence.",
    "A usual-level figure carries Unbox estimate · not YouTube data. A video count does not. No new threshold is added.",
  ].join("\n"),
  mine: [
    "Your channel next to the reference. Correlation, not cause. The breakdown command compares one snapshot the caller already has with the one reference that breakdown already prints.",
    `Below 5 long-form videos the section is one sentence and has no verdict. A long-form video has a known length over ${SHORTS_MAX_SECONDS} seconds. A Short, and a video with no known length, are named and left out of that count.`,
    "Length and the median upload gap use the closed interval from the 25th percentile to the 75th percentile of the reference. Inside that interval the verdict is inside the reference range. The JSON keeps the unrounded ends. A printed clock or day count is rounded.",
    `A title frame uses the change-line floor of ${TF.changeLineMinShare}. A script skeleton and a shown title-you line use the keep floor of ${BREAKDOWN_LINES.recurrenceLow}. Another listed title trait uses the title-forms floor of ${TF.minSeen}.`,
    "Not measured: late turn. No share is defined. Not measured: openings. An opening technique is judgment, and this comparison does not name one.",
    "The function accepts segments and labels. The command does not fetch the user's transcripts and passes no labels. It does not fetch a live channel for this column. The function does not score and it does not predict views. No new threshold is added.",
  ].join("\n"),
};

const isSignal = (id: string): id is SignalId => (SIGNALS as readonly string[]).includes(id);

const formatExplain = (ids: readonly SignalId[]): string => ids.map((id) => `${id}\n${EXPLAIN[id]}`).join("\n\n") + "\n";

/** Text for `explain` with no signal, or for one signal. An unknown name is an error (exit 2). */
export function explainResult(signal?: string): { status: 0 | 2; stdout: string; stderr: string } {
  if (signal === undefined) return { status: 0, stdout: formatExplain(SIGNALS), stderr: "" };
  if (!isSignal(signal)) return { status: 2, stdout: "", stderr: `No signal "${signal}". Signals: ${SIGNALS.join(", ")}.\n` };
  return { status: 0, stdout: formatExplain([signal]), stderr: "" };
}
