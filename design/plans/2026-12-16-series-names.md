# Plan: series names in What not to copy

Spec: [design/specs/2026-12-16-series-names.md](../specs/2026-12-16-series-names.md). Issue #153.

No code until the maintainer approves the spec. Each step is a failing test on a fictional fixture, written and watched fail, before the code that makes it pass. Titles and sentences live in the test, not in a fixture file. No test reads YouTube. `src/explain.ts` and `src/config.ts` change only in the steps that name them. Nothing under `extension/`, and no version bump.

The opening line is the first sentence from `sentences()` in `src/text.ts`. A bracket label is the inside of `[...]`. A numbered stem is the words before a trailing `#` and digits. A phrase needs 3 distinct videos.

## 1. Three numbered titles are one series line

Fixture: a fictional snapshot with three long-form videos titled `Hidden History #12`, `Hidden History #4`, and `Hidden History #7`, plus two long-form videos with other titles. The selection need not be those three. No transcript contains the phrase.

Test: `test/breakdown.test.ts`. What not to copy has one line, id `series-1`, kind `measured`, policy Generic or Repetitive Content and `creators' reports`. The text names `Hidden History`, says `seen in 3 of 5`, and uses `If your channel copies this, it will look like Hidden History.` It does not contain `#12`. `quotes` is empty. There is no recurrence level. Evidence is the three video ids and their public titles. The Markdown prints that line once. `Not measured: series names. A named phrase is not defined.` is absent.

Files if it fails: `src/signals/breakdown.ts`, `src/config.ts` (`BREAKDOWN_LINES.minSeriesVideos` is 3), `src/explain.ts` (the breakdown sentence that says series names are not measured).

## 2. Two videos stay quiet

Fixture: the snapshot of step 1 with the third `Hidden History` video removed, so two titles share the stem.

Test: `test/breakdown.test.ts`. No line has an id starting with `series-`. The Markdown does not name `Hidden History`. The not-measured sentence is still absent.

Files if it fails: `src/signals/breakdown.ts`.

## 3. A bracket label in three titles

Fixture: three long-form titles that each contain `[Deep Dive]`, with different words around the brackets, and two titles that do not.

Test: `test/breakdown.test.ts`. One series line names `[Deep Dive]`. A title that repeats ordinary words and has no bracket and no `#` number does not add a second series line.

Files if it fails: `src/signals/breakdown.ts`.

## 4. The same phrase in three opening lines

Fixture: three selected videos with readable transcripts. Each opening sentence contains `Hidden History #3` or another `#` number with that stem, and the rest of the sentence differs. The titles do not contain the stem. A fourth sentence in each transcript is not the name.

Test: `test/breakdown.test.ts`. One series line names `Hidden History`. `ofWhat` is `readable videos`. `quotes` is empty. The Markdown and the JSON contain the name and do not contain the rest of the opening sentence or the fourth sentence. Evidence may carry `startSeconds` for the first segment. The line is not a catchphrase line, and the five-word window is not printed.

Files if it fails: `src/signals/breakdown.ts`.

## 5. One video, and a stopword stem, stay quiet

Fixture: one video whose title is `Hidden History #12` three times over is impossible; use one video with that title, and three videos titled `The #1`, `The #2`, and `The #3`.

Test: `test/breakdown.test.ts`. Neither shape produces a series line.

Files if it fails: `src/signals/breakdown.ts`.

## 6. The chat summary names the phrase and not the sentence

Fixture: the breakdown of step 4, rendered as the agent summary. The series line is the only What not to copy line.

Test: `test/chat-summary.test.ts`. The summary's What not to copy section contains `Hidden History` and the count. It does not contain the rest of the opening sentence.

Files if it fails: none expected. `src/report/chat.ts` is not edited.

## 7. A next video idea does not reuse the phrase

Fixture: the breakdown of step 1, with the next-video-ideas input that already produces a direction line.

Test: `test/next-video-ideas.test.ts`. The direction line is `Direction: an agent writes this sentence. This command does not.` It is not `Hidden History`. The test that expected `A named phrase is not defined.` expects that sentence to be absent.

Files if it fails: none expected. `src/signals/next-video-ideas.ts` is edited only if the direction copies the series line.

## 8. Explain prints the floor

Fixture: none. `explain breakdown`.

Test: `test/breakdown.test.ts`. The text includes the floor of 3 and does not say `Series names are not measured.` `BREAKDOWN_LINES.minSeriesVideos` is 3. No other config key is added or removed.

Files if it fails: `src/explain.ts`, `src/config.ts`.
