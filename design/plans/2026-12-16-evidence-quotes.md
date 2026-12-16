# Plan: evidence quotes in the breakdown

Spec: [design/specs/2026-12-16-evidence-quotes.md](../specs/2026-12-16-evidence-quotes.md). Issue #152.

No code until the maintainer approves the spec. Each step is a failing test on a fictional fixture, written and watched fail, before the code that makes it pass. The sentences live in the test, not in a fixture file. No test reads YouTube. `src/explain.ts` and `src/config.ts` change only in the steps that name them. Nothing under `extension/`, and no version bump.

The sentence cut is `sentences` in `src/text.ts`. A quote is that whole sentence. There is no word count and no excerpt count.

## 1. The sentence that contains the hook is the quote

Fixture: one fictional video. The transcript is two sentences. The first has 26 words and contains the hook line, which is a shorter fragment inside it. The second sentence is the opening line of a named section, and it is not the whole transcript.

Test: `test/quotes.test.ts`. `selectQuotes` returns both whole sentences, each with its timestamp and video id. It does not return only the fragment. It does not drop them for length, for a sixth quote, for a share above 0.10, or because the two sections are consecutive.

Files if it fails: `src/signals/quotes.ts`, `src/config.ts` (`QUOTE_CAP` removed), `src/explain.ts` (the breakdown sentence that prints the old cap).

## 2. A whole transcript is not a quote

Fixture: one fictional video whose transcript is a single sentence, marked as the hook.

Test: `test/quotes.test.ts`. `selectQuotes` returns nothing for that video. A second video whose hook sits in the first of two sentences still returns that first sentence.

Files if it fails: `src/signals/quotes.ts`.

## 3. Only a Keep line carries the quote

Fixture: a fictional breakdown whose Keep line rests on the hook of step 1. The same breakdown has a Change line and a What not to copy line. The Keep line's count and recurrence are unchanged.

Test: `test/breakdown.test.ts`. The Markdown prints the sentence once, with the video id and `at Ns`. The JSON `quotes` array on that Keep line holds the same sentence, the role, the video id, and `startSeconds`. The line text is not the sentence, and it does not tell the reader to reuse it. The Change line and the What not to copy line have an empty `quotes` array.

Files if it fails: `src/signals/breakdown.ts`, `src/breakdown-run.ts`.

## 4. The video command uses the same sentence

Fixture: the video of step 1, passed through `buildVideoTeardown`.

Test: `test/video-teardown.test.ts`. The hook quote is the 26-word sentence. The teardown does not apply `QUOTE_CAP` itself.

Files if it fails: `src/signals/video-teardown.ts`, only if that file still cuts after `selectQuotes`.

## 5. The HTML timestamp links to the public video

Fixture: the breakdown of step 3, rendered the way `breakdown` writes its HTML.

Test: `test/breakdown.test.ts`. The HTML contains the sentence and an anchor whose href is `https://www.youtube.com/watch?v={id}&t={seconds}s` and whose `rel` is `noopener noreferrer`. It contains no `img`. It does not contain the rest of the transcript. The Markdown of the same breakdown still prints `at Ns` as text.

Files if it fails: `src/report/html.ts`. Not `src/report/card.ts`.

## 6. The chat summary does not gain the sentence

Fixture: the breakdown of step 3, rendered as the agent summary.

Test: the existing chat-summary test file. The summary's Keep line still has the count. It does not contain the quoted sentence. The listed contents are unchanged.

Files if it fails: none expected. `src/report/chat.ts` is not edited.

## 7. A comment excerpt is the sentence that carries the theme

Fixture: three fictional comments that share a keyword, on two videos. Each comment is two sentences, and the keyword is in the second sentence. The second sentence of the first comment has 15 words. No author field.

Test: `test/comment-themes.test.ts`. Each excerpt is that whole second sentence, not a slice of 10 words from the keyword. All three sentences are present. `explain comment-themes` does not say "at most 10 words" and does not say "up to 2". `acceptedName` still rejects a name of 11 words.

Files if it fails: `src/signals/comment-themes.ts`, `src/config.ts` (`maxExcerptWords` and `maxExcerpts` removed), `src/explain.ts`.

## 8. An @handle or a channel URL becomes `@…`

Fixture: one kept comment whose theme sentence contains `@someone` and `https://www.youtube.com/@someone`, and another whose theme sentence contains `https://www.youtube.com/watch?v=abcdefghijk`. No author field.

Test: `test/comment-themes.test.ts`. The report prints `@…` (U+2026) where the handle and the channel URL were. It still prints the watch URL. It prints no author name.

Files if it fails: `src/signals/comment-themes.ts`.

## 9. A next video idea does not reuse the sentence

Fixture: the breakdown of step 3, with the next-video-ideas input that already produces a direction line.

Test: the next-video-ideas test. The direction line is not the quoted sentence.

Files if it fails: none expected. `src/signals/next-video-ideas.ts` is edited only if the direction copies the quote.
