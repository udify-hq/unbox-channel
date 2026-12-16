# Spec: evidence quotes in the breakdown

- Issue: [#152](https://github.com/udify-hq/unbox-channel/issues/152). Labels: `agent:grok`. No comments on the issue.
- PRD: [principle 8](../../docs/PRD.md) as amended in this pull request on 2026-12-16; [R3](../../docs/PRD.md) (Keep evidence may include a quote with its timestamp and video); [R10](../../docs/PRD.md) (a comment excerpt, with no author identifier); section 2 (a short quote is never offered as a line to reuse); [R8](../../docs/PRD.md) (the chat summary's listed contents). Principles 1 and 2: the computation does not call a model, and a judgment is not presented as a measurement.
- Already on `main` at `26d438c`, and left running until the implementation: `selectQuotes` in `src/signals/quotes.ts`, `QUOTE_CAP` in `src/config.ts`, and the empty `quotes` array on every breakdown line. The `video` command already attaches what `selectQuotes` returns. R10 excerpts are cut at `COMMENT_THEMES.maxExcerptWords` (10). This spec does not change that code.
- The approved #28 text is [2026-12-08-quote-cap.md](2026-12-08-quote-cap.md), restored here from commit `5d6454b` with a dated note. That file is the record of the limits this decision drops. Its body is not rewritten.
- Not this spec: a new number to replace the dropped limits, `watch` (#30), an npm or version change, a live YouTube read, a real channel in a fixture, and any edit under `extension/`. The extension shows the engine's HTML, so a quote in that HTML shows in the panel. This spec does not add an extension behaviour of its own.
- Left as its own rule: a description is still not quoted beyond 10 consecutive words (CONTRIBUTING and AGENTS.md). A theme name is still rejected when it is longer than 10 words (`acceptedName` in `src/signals/comment-themes.ts`). Those are not the R10 excerpt.
- Status: waiting for the maintainer. This pull request writes the spec, the plan, and the doc amendments. It writes no product code.

## What the maintainer decided

On 2026-12-16 the maintainer turned transcript quotes on for the breakdown, then dropped the numeric limits, and accepted the copyright risk of that drop.

A transcript quote is the hook line, or the opening line of a section the breakdown names. Each quote carries its timestamp and its video. It is as short as it needs to be for the reader to understand the evidence. It is never a full script. It is never offered as a line to reuse.

There is no 25-word limit, no limit of 5 quotes per video, no limit of 10% of the transcript's words, and no rule against consecutive sections.

The same day, an R10 comment excerpt lost the limit of 10 consecutive words. An excerpt is as much of the comment as the reader needs to understand the theme, the same shortness rule as a transcript quote. A report shows no author name, no handle, and no other author identifier.

## Where a transcript quote appears

On a Keep line of the breakdown, in the Markdown, the breakdown JSON, and the HTML report. The sentence is the evidence for that line. It sits with the video id and the timestamp in seconds. The line's count, recurrence, and "(provisional)" mark stay as they are.

The quote is not a direction, a title, or a script. Next video ideas do not use the sentence as the direction line. The share card does not gain it.

The chat summary's listed contents do not include a quote. This spec does not add one there. Question 2.

Change lines and What not to copy are question 5. R3 also says a repeated line is shown as evidence under the same rule. This spec does not put the quote on those lines until that question is answered.

## Where a comment excerpt appears

Where R10 already prints an excerpt: the channel Markdown, the channel JSON, and the English HTML evidence that is that Markdown. The chat summary still does not show viewer comment themes.

"Up to 2 excerpts" stays until question 3. The excerpt still names the video it comes from. It does not name a person.

## What this must not produce

- A full transcript, or a quote whose text is the whole transcript.
- A line that tells the reader to reuse the sentence, including a next-video direction that is the quote.
- The banned words in CONTRIBUTING rule 3, or a prediction of views or revenue.
- An author name, a handle, or another author identifier on an R10 excerpt.
- A new calibrated threshold, or a new key in `src/config.ts` other than removing `QUOTE_CAP` and `COMMENT_THEMES.maxExcerptWords` in the implementation.
- A model call inside `src/signals/` or `src/teardown.ts`.
- A quote in a fixture file. Tests build fictional sentences in the test.
- An image, or a description quoted past the 10-word description rule.

## Files the implementation will change

This pull request does not edit them. The plan names the test that fails first.

| File | Why it is listed |
| --- | --- |
| `src/signals/quotes.ts` | Drops the four numeric cuts. Still refuses a quote with no timestamp, a sentence that is not in the transcript, and a quote that is the whole transcript |
| `src/signals/breakdown.ts` | Keep lines can hold a quote. Today every line sets `quotes` to an empty array, and the Markdown does not print one |
| `src/breakdown-run.ts` | The breakdown command passes `quotes: []` into a line. The implementation attaches only what `selectQuotes` returns |
| `src/signals/comment-themes.ts` | `excerptText` slices at `maxExcerptWords`. The author field stays unread. Question 4 is anything further |
| `src/config.ts` | **Flagged.** `QUOTE_CAP` (`maxWords` 25, `maxQuotes` 5, `maxShare` 0.10) and `COMMENT_THEMES.maxExcerptWords` (10) are the old limits. No other key changes. `maxExcerpts` stays 2 until question 3 |
| `src/explain.ts` | **Flagged.** The breakdown entry prints the old cap and "Breakdown quotes stay empty until a caller attaches one." The `comment-themes` entry prints "at most 10 words." Both entries change in the same implementation. No signal's arithmetic changes |
| `src/signals/video-teardown.ts` | Calls `selectQuotes`. Principle 8 is not breakdown-only, so a video quote follows the same drop of the four limits. Edited only if that file still applies a second cut |
| `src/report/html.ts` | **Flagged, under `src/report/*`.** Edited if the breakdown HTML evidence is not already the Markdown that prints the quote |
| `src/report/chat.ts` | **Flagged.** Not edited unless question 2 adds the quote to the summary |
| `src/report/card.ts` | **Flagged.** Not edited. The card does not gain a quote |
| `src/report/build.ts`, `src/report/wording.ts`, `src/report/save.ts`, `src/report/headline.ts`, `src/report/unlock.ts`, `src/report/timeline-svg.ts` | **Flagged.** Not edited unless the HTML path has to store the quote on the report object. Question 6 |
| `test/quotes.test.ts` | The tests that lock 25, 5, 0.10, and consecutive sections |
| `test/breakdown.test.ts` | The test that breakdown quotes stay empty |
| `test/video-teardown.test.ts` | Quotes come from `selectQuotes`. The empty-breakdown assertion stays a breakdown assertion, not a video assertion |
| `test/comment-themes.test.ts` | The test that an excerpt is at most 10 words, and `maxExcerptWords === 10` |
| `extension/` | Not edited |

## Tests

The plan is [design/plans/2026-12-16-evidence-quotes.md](../plans/2026-12-16-evidence-quotes.md). Each step is a test on a fictional fixture, written before any code change. No test contacts YouTube. No quote text is committed in a fixture file.

## Open questions

1. **How "as short as the reader needs" is applied.** Principle 1 forbids a model call in the computation, and this decision forbids a new number. `selectQuotes` already takes the first sentence of the hook or of the named section.
   - Option A. That opening sentence is the quote. The four numeric cuts are removed. A sentence that is the whole transcript is dropped. A comment excerpt is the comment from the keyword to the end, not a slice of 10 words.
   - Option B. The maintainer names a different cut. The tests that assume option A are rewritten before any code.
2. **The chat summary.** Its listed contents are the headline, key figures, next video ideas, up to 3 Keep lines with the count, up to 3 What not to copy lines, 1 Change line, the report path, 1 Not measured line, and follow-up commands. A quote is not in that list.
   - Option A. The summary does not gain quote text.
   - Option B. A Keep quote is included. Say which of the up to 3 Keep lines, and that `src/report/chat.ts` is then edited.
3. **How many R10 excerpts.** The 10-word limit is dropped. The report still says up to 2 excerpts per theme.
   - Option A. Keep 2.
   - Option B. Drop that count as well.
4. **An identifier inside the comment text.** The reader already does not store the author field. A handle or a name can still sit in the comment sentence.
   - Option A. Do not try to detect a personal name. Keep omitting the author field. An excerpt that is only an @handle is not shown.
   - Option B. The maintainer names what else to strip.
5. **Which breakdown lines carry the quote.** The request names Keep evidence. R3 also says a repeated line is shown as evidence under the same rule.
   - Option A. Only a Keep line prints the quote.
   - Option B. A What not to copy line that is a repeated hook or section opener also prints it. A Change line does not, unless the maintainer adds it here.
6. **The HTML timestamp.** R8 says a timestamp in the HTML report links to the public video at that second. The breakdown Markdown already prints `at Ns` as text.
   - Option A. The HTML shows the same text as the Markdown. No new link.
   - Option B. The timestamp is also a link to `https://www.youtube.com/watch?v={id}&t={seconds}s`, with `rel="noopener noreferrer"`.
