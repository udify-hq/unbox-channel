# Spec: series names in What not to copy

- Issue: [#153](https://github.com/udify-hq/unbox-channel/issues/153). Labels: `agent:grok`. No comments on the issue.
- PRD: [R3](../../docs/PRD.md) What not to copy, the series-names row, as amended in this pull request on 2026-12-16; section 14 item 21; principles 1, 2 and 8. A series name is measured by code. It is not a judgment and not a quote. Only a Keep line carries a transcript quote.
- Already on `main` at `783dc87`, and left running until the implementation: `src/signals/breakdown.ts` prints `Not measured: series names. A named phrase is not defined.` Decision 7 of [2026-12-08-breakdown-keep-change.md](2026-12-08-breakdown-keep-change.md) is the record of that gap. Its body is not rewritten. A dated note there points here.
- Not this spec: a model that names a series, a quote on a What not to copy line, a change to catchphrases, characters, mascots, the channel name, thumbnail layout, or title frames, an npm or version change, a live YouTube read, a real channel in a fixture, and any edit under `extension/`. The extension shows the engine's report and adds no line of its own.
- Status: the maintainer decided the definition below on 2026-12-16. Nothing in this spec is left open. This pull request writes the spec, the plan, and the doc amendments. It writes no product code.

## What the maintainer decided

On 2026-12-16 the maintainer defined a series name. It is the same named phrase repeated in the titles or opening lines of at least 3 videos of the reference channel. The examples are `Hidden History #12` and `[Deep Dive]`. It is listed under What not to copy. It is not offered as a line to reuse.

The phrase is found by code, from public titles already on the snapshot and from opening lines of transcripts the breakdown already reads. There is no model and no new YouTube read.

## What a named phrase is

Two shapes only. A repeated run of ordinary title words is not a series name. Title frames stay a Change line. A five-word transcript window stays a catchphrase, and those five words are still not printed.

Comparison is case-insensitive, after trimming and collapsing internal whitespace. A phrase is 1 to 10 words, the same bound a theme name already uses. A phrase of only digits is dropped. A video counts once for a phrase.

1. **A bracket label.** The inside of one square-bracket span, `[Deep Dive]`. The span must contain at least one letter. Round brackets are not this shape. The printed name keeps the brackets and the casing of the earliest video id (`localeCompare`).
2. **A numbered stem.** The main part of a title, or the opening sentence, ends with `#` and digits, with an optional space (`#12`, `# 12`). The stem is the words before that marker. It must be at least two words, at most 10, and at least one of those words is not a stopword (`STOPWORDS` in `src/text.ts`). `Hidden History #12` gives `Hidden History`. `The #12` is dropped. The main part is `splitMainPart` in `src/signals/title-text.ts`, so the marker is at the end of the text before a colon, a dash, a bar, or a bracket. The printed name does not include the number. Casing comes from the earliest video id.

The opening line is the first sentence from `sentences()` in `src/text.ts`. It is not a later sentence and not the whole transcript. A segment transcript and a plain-text transcript both use the joined text. `startSeconds` is kept only when the first segment has a finite start and its text sits inside that first sentence. Otherwise the time is omitted, not guessed.

Titles are every long-form video on the snapshot. Long-form is the rule the breakdown already uses: a known length over 180 seconds, and a video with no known length is kept. Opening lines are selected videos with a readable transcript only. A phrase that is in both the title and the opening line of one video is still one video.

## Where it is listed

Under What not to copy, one line per phrase that reaches 3 distinct videos. Two videos are not listed. The line has `seen in N of M` and no recurrence level, and it is not marked provisional. The floor of 3 is `BREAKDOWN_LINES.minSeriesVideos`. It is not a calibrated threshold.

`N` is the number of distinct videos. When any of them contributed the phrase from a title, `M` is the number of long-form titles on the snapshot and `ofWhat` is `titles`. When every video contributed it only from an opening line, `M` is the number of readable transcripts and `ofWhat` is `readable videos`.

The line text is:

`Series name "[Deep Dive]", seen in N of M titles. If your channel copies this, it will look like [Deep Dive].`

`Series name "Hidden History", seen in N of M titles. If your channel copies this, it will look like Hidden History.`

Kind is `measured`. Policy is Generic or Repetitive Content, evidence level `creators' reports`. Evidence is the public title and the video id of each video. An opening-only hit may also carry `startSeconds`. `quotes` stays empty. The opening sentence is not printed. The rest of the transcript is not stored.

Lines are ordered by `N` descending, then by the printed name with `localeCompare`. The ids are `series-1`, `series-2`, in that order. The id does not contain the words.

Title phrases do not wait for the readable floor of 6. Opening-line phrases need a readable transcript on each video they count, and they need 3 such videos. They do not wait for 6.

When no phrase reaches 3, there is no series line. The sentence `Not measured: series names. A named phrase is not defined.` is removed. `No signature element found.` still prints when no catchphrase, signature label, layout, or series line is shown. A series line counts as a found signature element, so that sentence stays off.

The chat summary already copies up to 3 What not to copy lines. A series line is included only when it is among those lines. The summary prints the line text, which names the phrase, and does not print the rest of the opening sentence. No new summary section.

The HTML report does not gain a What not to copy column. The breakdown Markdown and the breakdown JSON carry the line. Next video ideas do not use the phrase as a direction. The share card does not gain it.

## What this must not produce

- The not-measured sentence `A named phrase is not defined.`
- A series line from two videos, or from one video that repeats the phrase.
- A line for a repeated title frame, or for a five-word catchphrase, that only exists because those words also sit in a title.
- The opening sentence, or any longer run of the transcript, on the line, in the JSON, or in the chat summary.
- A quote on the series line, or the phrase offered as a script or a next-video direction.
- A recurrence level or a provisional mark on the line.
- A model call inside `src/signals/` or `src/teardown.ts`.
- A real channel, a real title, or transcript text committed in a fixture file. Tests build fictional titles and sentences in the test.
- An image, or an edit under `extension/`.

## Files the implementation will change

This pull request does not edit them. The plan names the test that fails first.

| File | Why it is listed |
| --- | --- |
| `src/signals/breakdown.ts` | Finds the two shapes, lists a line at 3 videos, and stops printing `Not measured: series names. A named phrase is not defined.` |
| `src/config.ts` | **Flagged.** Add `BREAKDOWN_LINES.minSeriesVideos` as 3. No other key changes |
| `src/explain.ts` | **Flagged.** The breakdown entry stops saying series names are not measured, and it prints the floor of 3 |
| `src/breakdown-run.ts` | Not edited. `buildBreakdown` already returns the lines the command prints and saves |
| `src/report/chat.ts` | **Flagged.** Not edited. The summary already copies What not to copy line text. A test checks the phrase is there and the rest of the opening sentence is not |
| `src/report/html.ts` | **Flagged.** Not edited. No new column |
| `src/report/card.ts`, `src/report/build.ts`, `src/signals/next-video-ideas.ts`, `src/signals/video-teardown.ts`, `src/signals/title-forms.ts` | **Flagged.** Not edited. Title frames, catchphrases, video quotes, and the direction placeholder stay as they are |
| `test/breakdown.test.ts` | The test that expects `A named phrase is not defined.` |
| `test/chat-summary.test.ts` | The summary's What not to copy lines |
| `test/next-video-ideas.test.ts` | The assertion that the breakdown still carries the not-measured sentence, and the direction is not the phrase |
| `docs/reference.md` | The sentence that says series names are not computed. Living docs in this pull request are README, ROADMAP, and docs/PRD.md only |
| `extension/` | Not edited |

## Tests

The plan is [design/plans/2026-12-16-series-names.md](../plans/2026-12-16-series-names.md). Each step is a test on a fictional fixture, written before any code change. No test contacts YouTube.

## Decisions

These are the maintainer's decision of 2026-12-16, written as the rules above. None remains open.

1. **A series name is the same named phrase in the titles or opening lines of at least 3 videos** of the reference channel. The shapes are the bracket label and the numbered stem in the examples.
2. **It is listed under What not to copy.** It is not a Keep line and not a Change line. `quotes` stays empty. The wording stays `If your channel copies this, it will look like` the phrase.
3. **Two videos are not a series name.** The floor is 3. It is not a recurrence level and it is not provisional.
4. **The old not-measured sentence is removed** once this is implemented, including when no phrase reaches 3.
