# Plan: evidence quotes in the breakdown

Spec: [design/specs/2026-12-16-evidence-quotes.md](../specs/2026-12-16-evidence-quotes.md). Issue #152.

No code until the maintainer approves the spec. Each step is a failing test on a fictional fixture, written and watched fail, before the code that makes it pass. The sentences live in the test, not in a fixture file. No test reads YouTube. `src/explain.ts` and `src/config.ts` change only in the steps that name them. Nothing under `extension/`, and no version bump.

Steps 1 to 4 assume open question 1, option A (the opening sentence stays the quote, and the four numeric cuts go). If the maintainer picks option B, those tests are rewritten before any code. Steps 5 to 8 do not depend on a new number.

## 1. A long opening sentence is kept

Fixture: one fictional video. Its transcript is two sentences. The hook's first sentence has 26 words. A named section's first sentence has 26 words. Neither sentence is the whole transcript.

Test: `test/quotes.test.ts`. `selectQuotes` returns both sentences, each with its timestamp and video id. It does not drop them for length, for a sixth quote, for a share above 0.10, or because the two sections are consecutive.

Files if it fails: `src/signals/quotes.ts`, `src/config.ts` (`QUOTE_CAP` removed), `src/explain.ts` (the breakdown sentence that prints the old cap).

## 2. A whole transcript is not a quote

Fixture: one fictional video whose transcript is a single sentence, marked as the hook.

Test: `test/quotes.test.ts`. `selectQuotes` returns nothing for that video. A second video whose hook is the first of two sentences still returns that first sentence.

Files if it fails: `src/signals/quotes.ts`.

## 3. A Keep line carries the quote

Fixture: a fictional breakdown whose Keep line rests on the hook of step 1. The line's count and recurrence are unchanged.

Test: `test/breakdown.test.ts`. The Markdown prints the sentence once, with the video id and `at Ns`. The JSON `quotes` array on that Keep line holds the same sentence, the role, the video id, and `startSeconds`. The line text is not the sentence, and it does not tell the reader to reuse it. A Change line on the same breakdown has an empty `quotes` array (question 5, option A).

Files if it fails: `src/signals/breakdown.ts`, `src/breakdown-run.ts`.

## 4. The video command uses the same quotes

Fixture: the video of step 1, passed through `buildVideoTeardown`.

Test: `test/video-teardown.test.ts`. The hook quote is the 26-word sentence. The teardown does not apply `QUOTE_CAP` itself.

Files if it fails: `src/signals/video-teardown.ts`, only if that file still cuts after `selectQuotes`.

## 5. The HTML evidence shows the same sentence

Fixture: the breakdown of step 3, rendered the way `breakdown` writes its HTML.

Test: `test/breakdown.test.ts` (or the report test that already renders breakdown HTML, if that is where the evidence is built). The HTML contains the sentence, the video id, and the timestamp. It contains no `img`. It does not contain the rest of the transcript.

Question 6, option A: the timestamp is text, the same `at Ns` form as the Markdown. If the maintainer picks option B, this test also expects the watch link and `rel="noopener noreferrer"`.

Files if it fails: `src/report/html.ts`. Not `src/report/card.ts`. Not `src/report/chat.ts` unless question 2 is option B.

## 6. The chat summary does not gain the sentence

Fixture: the breakdown of step 3, rendered as the agent summary.

Test: the existing chat-summary test file. The summary's Keep line still has the count. It does not contain the quoted sentence.

This step is skipped if question 2 is option B. Then the test expects the sentence on the Keep line the maintainer names, and the file is `src/report/chat.ts`.

## 7. A comment excerpt is not cut at 10 words

Fixture: one fictional comment of 15 words that shares a keyword with another comment on a second video. No author field. The 15 words include none that are only an @handle.

Test: `test/comment-themes.test.ts`. The excerpt contains all 15 words. It does not contain an author name. `explain comment-themes` does not say "at most 10 words." `maxExcerpts` is still 2 (question 3, option A).

Files if it fails: `src/signals/comment-themes.ts`, `src/config.ts` (`maxExcerptWords` removed), `src/explain.ts`.

## 8. An excerpt that is only a handle is not shown

Fixture: a comment whose text is only `@someone`, and a second comment that would otherwise form a theme with it.

Test: `test/comment-themes.test.ts`. The report does not print `@someone`. Question 4, option A. If the maintainer picks option B, this test is rewritten to the strip they name.

Files if it fails: `src/signals/comment-themes.ts`.

## 9. A next video idea does not reuse the sentence

Fixture: the breakdown of step 3, with the next-video-ideas input that already produces a direction line.

Test: the next-video-ideas test. The direction line is not the quoted sentence.

Files if it fails: none expected. `src/signals/next-video-ideas.ts` is edited only if the direction copies the quote.
