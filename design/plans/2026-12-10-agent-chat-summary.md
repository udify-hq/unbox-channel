# Plan: chat summary inside agents

> **Note, 2026-12-16 (#152).** The maintainer dropped the numeric limits on transcript quotes (25 words, 5 per video, 10% of the transcript, consecutive sections) and the R10 limit of 10 consecutive words on a comment excerpt. A quote or excerpt is only as long as the reader needs to understand the evidence. A transcript quote is never a full script, carries its timestamp and video, and is never offered as a line to reuse. A comment excerpt shows no author name, handle, or other author identifier. The text below is the record of the earlier decision and is not rewritten. See [design/specs/2026-12-16-evidence-quotes.md](../specs/2026-12-16-evidence-quotes.md).


Spec: [design/specs/2026-12-10-agent-chat-summary.md](../specs/2026-12-10-agent-chat-summary.md). Issue: #41.

The maintainer answered the five questions on 2026-12-10. Decisions 1 and 2 change what ships: the README hero, and the transcripts-read figure. Decisions 3, 4 and 5 keep the 0.3.0 behaviour, and the tests lock that. `src/explain.ts` and `src/config.ts` stay as they are. `src/ingest/enrich.ts`, comment-theme code and `test/breakdown.test.ts` stay with #39. Breakdown quotes stay empty. The sentence `No idea with enough evidence` stays. npm settings stay. No live YouTube fetch.

The tests below are written after the maintainer answers the open questions, and only for an answer that changes what `main` does. Each one is written first, on a fictional fixture built in the test, and watched fail before any edit.

1. **README hero.** Only if question 1 says the first image is the chat mock. Test: a read of `README.md` in `test/chat-summary.test.ts`. The first image is `.github/assets/chat-summary.png`, and the caption still says it is a mock of a fictional channel. File if it fails: `README.md`. No new image is drawn. The HTML sample stays in the file, under the hero.
2. **Transcripts read.** Only if question 2 says to add that figure. Test: the same file. A fictional snapshot with a known transcript count shows that figure in the summary and in the report figures, capped at 4 with the three figures already built. A snapshot with no transcript count leaves the figure quiet. Files if it fails: `src/report/build.ts`, then `src/report/chat.ts` only if the summary does not already copy `report.figures`. `src/explain.ts` is updated in the same pull request if the figure is a new computation.
3. **Level.** Only if question 3 puts a recurrence level on Change or What not to copy. Test: the same file. A fictional breakdown shows the level on those lines, marked provisional, next to `seen in N of M`. A line that does not meet the existing cut stays without the level. Files if it fails: `src/signals/breakdown.ts` is not the place; the summary copies text. The level is added where the breakdown already computes it, and `src/explain.ts` is updated in the same pull request. This plan does not fill `quotes`.
4. **Follow-ups.** Only if question 4 says the summary must reach 3 commands. Test: the same file. A report where only one follow-up applies still prints 3 commands, and a report where none apply stays quiet rather than inventing a channel. File if it fails: `src/report/chat.ts`.
5. **Surfaces.** Only for the part of question 5 the maintainer answers as a change.
   - One screen: the same file asserts the summary's line count. File if it fails: `src/report/chat.ts`.
   - In-place progress with a duration: blocked until the maintainer names the duration. A duration is a new number. Files if it fails: `src/breakdown-run.ts` and `src/mcp.ts`. No seconds assertion is added unless that answer names one.
   - An MCP App widget: the same file, with the MCP SDK client already used in `test/mcp.test.ts`. File if it fails: `src/mcp.ts`. The Markdown summary and the PNG stay.
   - Files in the project: the same file. A fictional run writes HTML, JSON and PNG in the project only when that answer says so. File if it fails: `src/breakdown-run.ts`. The cache paths stay for a run that did not ask for a project copy, unless the answer says otherwise.
6. **Verify.** `npm run typecheck`, `npm test` and `npm run build`. No live channel.
