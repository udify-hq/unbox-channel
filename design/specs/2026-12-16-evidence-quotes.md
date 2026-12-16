# Spec: evidence quotes in the breakdown

- Issue: [#152](https://github.com/udify-hq/unbox-channel/issues/152). Labels: `agent:grok`. No comments on the issue.
- PRD: [principle 8](../../docs/PRD.md) as amended in this pull request on 2026-12-16; [R3](../../docs/PRD.md) (only a Keep line carries a quote); [R8](../../docs/PRD.md) (the HTML timestamp links to the public video; the chat summary's listed contents do not include a quote); [R10](../../docs/PRD.md) (a comment excerpt, with no author name). Principles 1 and 2: the computation does not call a model, and a judgment is not presented as a measurement.
- Already on `main` at `26d438c`, and left running until the implementation: `selectQuotes` in `src/signals/quotes.ts`, `QUOTE_CAP` in `src/config.ts`, the empty `quotes` array on every breakdown line, and `COMMENT_THEMES.maxExcerptWords` (10) and `maxExcerpts` (2). This spec does not change that code.
- The approved #28 text is [2026-12-08-quote-cap.md](2026-12-08-quote-cap.md), restored here from commit `5d6454b` with a dated note. That file is the record of the limits this decision drops. Its body is not rewritten.
- Not this spec: a new number to replace a dropped limit, `watch` (#30), an npm or version change, a live YouTube read, a real channel in a fixture, and any edit under `extension/`. The extension shows the engine's HTML, so a quote in that HTML shows in the panel. This spec does not add an extension behaviour of its own.
- A theme name is still rejected when it is longer than 10 words, or when 4 consecutive words of it match a kept comment (`acceptedName` in `src/signals/comment-themes.ts`). That rule governs the label, not a quote. `TOPICS.descriptionChars` (300) is the keyword window, not a quote, and it stays.
- Status: the maintainer decided the points below on 2026-12-16. Nothing in this spec is left open. This pull request writes the spec, the plan, and the doc amendments. It writes no product code.

## What the maintainer decided

On 2026-12-16 the maintainer turned transcript quotes on for the breakdown and dropped every numeric limit on a quote or an excerpt. The maintainer accepted the copyright risk. The rules that stay are these: a report never shows an author name, and a quote is never offered as a line to reuse.

A quote is one whole sentence. There is no model and no number. `sentences` in `src/text.ts` is the sentence cut.

- A transcript quote is the sentence that contains the hook, or the sentence that contains the opening line of a section the breakdown names. It carries its timestamp and its video. It is never a full script. If that sentence is the whole transcript, it is not quoted.
- A comment excerpt is the sentence of the comment that carries the theme. A description excerpt, when a report shows one, is the sentence of the description that carries the theme. This issue does not start quoting descriptions in a report that does not already show them. It removes the rule that a description excerpt stops at 10 consecutive words.
- There is no 25-word limit, no limit of 5 quotes per video, no limit of 10% of the transcript, no consecutive-section rule, no limit of 10 consecutive words, and no limit of 2 excerpts.

Only a Keep line carries a transcript quote. A Change line and a What not to copy line do not. The 5-word match still identifies a repeated line, and that match is never text to reuse.

The chat summary does not include quote text. Its listed contents stay as they are: the headline, key figures, next video ideas, up to 3 Keep lines with the count, up to 3 What not to copy lines, 1 Change line, the report path, 1 Not measured line, and follow-up commands.

In the HTML report, the timestamp is a link to `https://www.youtube.com/watch?v=ID&t=Ns`, using the report's existing link helper (`rel="noopener noreferrer"`). The Markdown keeps the timestamp as text (`at Ns`).

An author name is never shown. The author field stays unread. An @handle in the comment text, or a URL to a user's channel (`youtube.com/@…`, `youtube.com/channel/…`, `youtube.com/user/…`, with or without `www` and with or without a scheme), is replaced by `@…` (U+2026). A video URL is not an author identifier and is left as it is. A personal name that is not an @handle and not a channel URL is not detected.

## Where a transcript quote appears

On a Keep line of the breakdown, in the Markdown, the breakdown JSON, and the HTML report. The sentence is the evidence for that line. It sits with the video id and the timestamp. The line's count, recurrence, and "(provisional)" mark stay as they are.

The quote is not a direction, a title, or a script. Next video ideas do not use the sentence as the direction line. The share card does not gain it.

## Where a comment excerpt appears

Where R10 already prints an excerpt: the channel Markdown, the channel JSON, and the English HTML evidence that is that Markdown. Every kept comment that carries the theme contributes its sentence. The excerpt names the video it comes from. It does not name a person. The chat summary still does not show viewer comment themes.

## What this must not produce

- A full transcript, or a quote whose text is the whole transcript.
- A line that tells the reader to reuse the sentence, including a next-video direction that is the quote.
- The banned words in CONTRIBUTING rule 3, or a prediction of views or revenue.
- An author name, or an @handle or a channel URL left unredacted, on an R10 excerpt.
- A quote on a Change line or a What not to copy line.
- Quote text in the chat summary.
- A new calibrated threshold, or a new key in `src/config.ts`. The implementation removes `QUOTE_CAP`, `COMMENT_THEMES.maxExcerptWords`, and `COMMENT_THEMES.maxExcerpts`.
- A model call inside `src/signals/` or `src/teardown.ts`.
- A quote in a fixture file. Tests build fictional sentences in the test.
- An image.

## Files the implementation will change

This pull request does not edit them. The plan names the test that fails first.

| File | Why it is listed |
| --- | --- |
| `src/signals/quotes.ts` | Returns the transcript sentence that contains the hook or the section's opening line. Drops a sentence that is the whole transcript. Drops the four numeric cuts and the consecutive-section cut |
| `src/signals/breakdown.ts` | A Keep line can hold that sentence. A Change line and a What not to copy line keep `quotes` empty. Today every line sets `quotes` to an empty array, and the Markdown does not print one |
| `src/breakdown-run.ts` | The breakdown command passes `quotes: []` into a line. The implementation attaches only what `selectQuotes` returns, and only on a Keep line |
| `src/signals/comment-themes.ts` | `excerptText` takes the sentence that contains the keyword, then redacts an @handle or a channel URL to `@…`. `excerptsFor` no longer stops at 2. `acceptedName` stays |
| `src/config.ts` | **Flagged.** Remove `QUOTE_CAP` and `COMMENT_THEMES.maxExcerptWords` and `maxExcerpts`. No other key changes. `TOPICS.descriptionChars` stays |
| `src/explain.ts` | **Flagged.** The breakdown entry stops printing the old cap and "Breakdown quotes stay empty until a caller attaches one." The `comment-themes` entry stops printing "at most 10 words" and "up to 2 excerpts." The theme-name sentence (1 to 10 words) stays |
| `src/signals/video-teardown.ts` | Calls `selectQuotes`. A video quote is the same one sentence. Edited only if that file still applies a second cut |
| `src/report/html.ts` | **Flagged, under `src/report/*`.** The breakdown timestamp becomes the watch link. Edited further only if the HTML evidence is not already the Markdown that prints the sentence |
| `src/report/chat.ts` | **Flagged.** Not edited. A test checks that the summary still has no quote text |
| `src/report/card.ts` | **Flagged.** Not edited. The card does not gain a quote |
| `src/report/build.ts`, `src/report/wording.ts`, `src/report/save.ts`, `src/report/headline.ts`, `src/report/unlock.ts`, `src/report/timeline-svg.ts` | **Flagged.** Not edited. The quote rides on the breakdown line the HTML already renders |
| `test/quotes.test.ts` | The tests that lock 25, 5, 0.10, and consecutive sections |
| `test/breakdown.test.ts` | The test that breakdown quotes stay empty, and the HTML timestamp |
| `test/video-teardown.test.ts` | Quotes come from `selectQuotes` |
| `test/comment-themes.test.ts` | The test that an excerpt is at most 10 words and at most 2, and `maxExcerptWords === 10` |
| `extension/` | Not edited |

No file currently quotes a description as evidence. This issue does not add that. The 10-word description rule leaves CONTRIBUTING, AGENTS.md, and the living docs.

## Tests

The plan is [design/plans/2026-12-16-evidence-quotes.md](../plans/2026-12-16-evidence-quotes.md). Each step is a test on a fictional fixture, written before any code change. No test contacts YouTube. No quote text is committed in a fixture file.

## Decisions

These were open questions. The maintainer answered them on 2026-12-16. None remains open.

1. **"As short as the reader needs" is one whole sentence.** For a transcript, the sentence containing the hook or the section's opening line. For a comment or a description, the sentence that carries the theme. No model and no number. Never a full script.
2. **The chat summary does not include quotes.** Its listed contents are unchanged.
3. **The limit of 2 excerpts is removed.** So is the limit of 10 consecutive words on a description excerpt. The 10-word theme-name rule stays.
4. **An identifier inside the comment text is redacted to `@…`.** That is an @handle, or a URL to a user's channel. The author field stays unread.
5. **Only a Keep line carries a quote,** per R3.
6. **In the HTML, the timestamp links to** `https://www.youtube.com/watch?v=ID&t=Ns`.
