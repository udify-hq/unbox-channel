# Spec: next video ideas in the HTML report

> **Note, 2026-12-19 (#202).** Next video ideas are the third report column. Code writes the direction when no caller sentence is given. The agent-placeholder sentence and the later ideas section below are the record of the earlier decision. See [2026-12-19-reverse-engineering-report.md](2026-12-19-reverse-engineering-report.md).

> **Note, 2026-12-16 (#152).** The maintainer dropped every numeric limit on a quote or an excerpt: the transcript limits (25 words, 5 per video, 10% of the transcript, consecutive sections), the R10 limit of 10 consecutive words, the limit of 2 excerpts, and the limit of 10 consecutive words on a description excerpt. A quote is one whole sentence. For a transcript, that is the sentence containing the hook or the section's opening line. For a comment or a description, that is the sentence that carries the theme. There is no model and no number. A transcript quote is never a full script, carries its timestamp and video, and is never offered as a line to reuse. Only a Keep line carries a transcript quote. A comment shows no author name. An @handle or a URL to a user's channel inside the comment is shown as "@…". A theme name is still 1 to 10 words. The text below is the record of the earlier decision and is not rewritten. See [design/specs/2026-12-16-evidence-quotes.md](2026-12-16-evidence-quotes.md).


- Issue: [#141](https://github.com/udify-hq/unbox-channel/issues/141). No comments on the issue. Labels: `agent:grok`, `needs-spec`.
- PRD: [R7](../../docs/PRD.md) (up to 3 directions, evidence and counts under each idea, the change line and the What not to copy items printed with every idea, the empty sentence, correlation wording, "Unbox estimate · not YouTube data" on a usual-level figure) and [R8 "Report order"](../../docs/PRD.md) (Summary → Next video ideas → What to learn → Change to stand apart → What not to copy → Evidence → Video teardown → Title check → Not measured). Also R8's 0.3.0 paragraph that the HTML report does not yet show next video ideas, principle 4, and section 8 (code picks the evidence; the agent writes the sentence). The approved HTML spec's first screen and its report order are in [2026-12-07-html-report.md](2026-12-07-html-report.md).
- Already on `main` at `9772142`, and left as it is: `buildNextVideoIdeas` and `renderNextVideoIdeas` in `src/signals/next-video-ideas.ts`, the breakdown Markdown and JSON field `nextVideoIdeas`, the chat summary in `src/report/chat.ts`, and the footer list in `buildReport`. The HTML file is built in `src/breakdown-run.ts` from `buildReport` and `renderHtml`. The Markdown passed into `renderHtml` is the channel teardown, so the ideas section is not inside the Evidence block.
- This spec does not restore `design/specs/2026-12-09-next-video-ideas.md`. That file is not on `main`. The computation it described already ships. This spec does not change that computation.
- Left unchanged: the chat summary, the share card, the breakdown Markdown order, `src/signals/next-video-ideas.ts`, `src/cli.ts`, `src/mcp.ts`, `src/signals/breakdown.ts`, the `watch` command (#30), any extension, npm and package files, and every file under `docs/`. README and ROADMAP stay until a later change that lands the behaviour.
- Status: approved in #143, merged as `076b6bb`. The maintainer chose the minimal option for every question: 1A, 2A, 3A, 4A, 5A, 6B, 7A, 8A, and 9A with #142 staying out of `src/breakdown-run.ts` until this change merges.

## What #141 asks

The HTML breakdown report shows the next video ideas section in the R8 report order, and the footer's "Not in this version yet" line no longer lists that section.

The breakdown run already holds the ideas. This spec shows that result. It does not choose a different idea, recompute a count, or write a direction sentence.

## What the section shows

The English block of a breakdown report that has a next-video-ideas result shows:

- A heading, `Next video ideas`.
- The line the Markdown section already prints under that heading: `Up to 3 directions from lines already measured. A direction is not a title or a script.`
- At most 3 ideas, the ones on the result, in that order. `buildNextVideoIdeas` already returns at most 3. The renderer does not replace that list with a different one.
- For each idea, the words `renderNextVideoIdeas` already prints for that idea's measured lines, its evidence titles and video ids, its direction line, and its stand-apart lines. A usual-level figure keeps `Unbox estimate · not YouTube data` when the source line has it. A `(provisional)` mark stays when the source line has it. The direction line is `nextVideoDirectionLine`: with no sentence, `Direction: an agent writes this sentence. This command does not.` With a sentence already accepted on the idea, `Direction (judgment):` and that sentence. The renderer does not write a sentence.
- Stand apart uses the words that renderer already prints, including `Stand apart:`, `No change line.` when the change list is empty, each change line and each What not to copy line, and `No signature element found.` only when that renderer prints it.

When the result has no idea, the section is still there. Its text includes the result's `empty` string. That string starts with `No idea with enough evidence` and points at more channels and `--more 10`, which is the hint the command already prints.

The section is its own block. It is not only a heading inside the Evidence `<pre>`.

A report with no ideas result has no section. `channel` does not compute ideas, so its HTML does not gain the section.

Both language blocks are in the same file. The PRD says a line with no Vietnamese sentence keeps its English text. The PRD and [2026-12-08-vietnamese-report.md](2026-12-08-vietnamese-report.md) give no Vietnamese sentence for these lines. The idea lines stay English in the Vietnamese block. The heading in that block is `ý tưởng video tiếp theo`, the phrase already in the footer map.

The file stays one self-contained HTML file: no script, no image, the same Content-Security-Policy meta. A title or a line from the snapshot is escaped. The same inputs produce the same HTML. No clock is read.

## Footer

On the breakdown HTML, the "Not in this version yet" line in both language blocks omits `next video ideas` and `ý tưởng video tiếp theo`.

These items stay on that line: `video teardown`, `title check`, `several channels side by side`, `your channel next to the reference`, and their Vietnamese lines from the existing map. A breakdown report already omits `channel breakdown from transcripts (Keep, Change, What not to copy)`. That stays omitted.

The channel HTML's footer item is question 2.

## What this must not produce

- A direction sentence, a title, a script, or an opening line written for the reader.
- An idea the result does not contain. A comment-theme topic and a `--mine` difference are not on the result today. Adding either would change the computation. Question 5.
- A reworded count, a stripped `(provisional)` mark, or a usual-level figure without the estimate label the source line already carries.
- The banned words in CONTRIBUTING rule 3, or `this will get views`.
- A transcript quote, a description longer than the cap, or an image.
- A change to the chat summary, including the sentence `No idea with enough evidence` there, or a next-video line on the share card.
- A new threshold, or a new key in `src/config.ts`.
- A move of the breakdown Markdown section. That section stays after What not to copy, where 0.3.0 prints it. R7's "the report ends the breakdown with up to 3 ideas" is that Markdown. #141 places the HTML section by the R8 order.
- The later R8 sections that the HTML does not have yet: a separate What to learn section, a separate Change section, a What not to copy section outside stand apart, video teardown, and title check. Keep and Change stay the summary columns. What not to copy stays out of those columns, as ROADMAP already says.
- An edit to `src/cli.ts`, `src/mcp.ts`, or `src/signals/breakdown.ts`. Those belong to #142.
- A live YouTube read, a real channel in a fixture, a version bump, or an edit under `docs/`.

## Files

#141 names report code: `src/report/*`, `src/breakdown-run.ts`, and tests. #142 names `src/cli.ts`, `src/breakdown-run.ts`, `src/mcp.ts`, and `src/signals/breakdown.ts`, and it must not edit `src/report/*`, `src/explain.ts`, or `src/config.ts` while this issue is open.

The two issues share `src/breakdown-run.ts`. This issue's edit there is the existing report call, which passes the `nextVideoIdeas` value that run already computed. It does not change `buildBreakdown`, labels, hook marks, or flags. Question 9.

| File | Role |
| --- | --- |
| `src/report/html.ts` | Renders the section and, on a breakdown report, drops the footer item |
| `src/report/build.ts` | The footer list lives here today. Edited if the list is filtered here. Claimed either way |
| `src/report/wording.ts` | Edited only if question 6 adds a heading. The footer translation already exists |
| `src/report/chat.ts` | Claimed. Not edited. The summary already includes ideas |
| `src/report/card.ts` | Claimed. Not edited. The card does not gain ideas |
| `src/report/headline.ts`, `src/report/unlock.ts`, `src/report/timeline-svg.ts`, `src/report/save.ts` | Claimed. Not edited. `save.ts` already writes the report object; question 7 is whether that object gains a field |
| `src/breakdown-run.ts` | Passes the existing ideas into the report. Shared with #142. Question 9 |
| `src/explain.ts` | Claimed so #142 does not edit it. Not edited unless question 8 says the `report` entry names this section. The `next-video-ideas` entry already describes the computation, which does not change |
| `src/config.ts` | Claimed so #142 does not edit it. Not edited. No new threshold |
| `src/signals/next-video-ideas.ts` | Not edited. The HTML copies its result |
| `src/cli.ts`, `src/mcp.ts`, `src/signals/breakdown.ts` | Not edited. #142 |
| `test/report-next-video-ideas.test.ts` | The tests in the plan |

## Tests

The plan is [design/plans/2026-12-16-html-next-video-ideas.md](../plans/2026-12-16-html-next-video-ideas.md). Each step is a test on a fictional fixture, written before any code change. No test contacts YouTube.

## Open questions

Chosen: 1A, 2A, 3A, 4A, 5A, 6B, 7A, 8A. Question 9: this change touches only the existing report call, and #142 stays out of `src/breakdown-run.ts` until it merges.

1. **Where the section sits.** The issue says R8 places it right after the summary. The approved HTML spec's first screen is that summary, and the screen already contains the Keep, Change, and Do this next columns. The order after that screen, in that spec, starts with Next video ideas.
   - Option A. After the one-channel note and before Evidence.
   - Option B. Before the Keep column.
2. **The channel HTML footer.** `channel` does not compute ideas, and this spec does not add the section there. The breakdown footer drops the item (above).
   - Option A. The channel footer still lists `next video ideas`.
   - Option B. The channel footer drops the item too, with no section in that file.
3. **Idea id and Kind.** The measured lines, evidence, direction line, and stand apart are required above. `renderNextVideoIdeas` also prints `### <id>` and `Kind: <evidenceKind>.`
   - Option A. The HTML does not print the id or the Kind line.
   - Option B. The HTML prints both, with the same words.
4. **Evidence in the HTML.** *Amended 2026-12-21 at the maintainer's request: in the HTML each evidence title links to `https://www.youtube.com/watch?v={id}` with `rel="noopener noreferrer"`, and the id is not printed. The Markdown and JSON keep the title and the id.* The Markdown prints `Evidence:` with the public title and the video id. R8 also says a timestamp in the HTML report links to the public video. An idea's evidence has no timestamp.
   - Option A. The same plain text as the Markdown. No new link.
   - Option B. Each video id is also a link to `https://www.youtube.com/watch?v={id}`, with `rel="noopener noreferrer"`. No timestamp is invented.
5. **Sources the result does not carry.** R7 names a comment-theme topic, and, with `--mine`, what in the user's channel already differs. The result on `main` has neither. R8's 0.3.0 paragraph says the HTML report does not show the `--mine` column. #141 does not ask to change how an idea is chosen.
   - Option A. Show the result as it is. Do not add a comment-theme idea or a mine sentence.
   - Option B. Add one of those. That choice needs its own sentence here before any code, because it changes the computation and can touch files this spec leaves alone.
6. **Vietnamese heading.** The idea lines stay English in the Vietnamese block, because no Vietnamese sentence for them is in the PRD. The Not measured heading is English in both blocks today. The footer map already has `ý tưởng video tiếp theo` for the item this spec removes from the breakdown footer.
   - Option A. The heading is `Next video ideas` in both blocks.
   - Option B. The Vietnamese block's heading is `ý tưởng video tiếp theo`. The lines under it stay English.
7. **The saved report JSON.** `saveReport` writes the report object next to the HTML. The breakdown JSON already has `nextVideoIdeas`.
   - Option A. The ideas are passed into the renderer only. The report JSON does not gain a field.
   - Option B. The report object stores the result, so the saved report JSON includes it.
8. **`explain`.** The computation does not change, so the `next-video-ideas` entry stays. `src/config.ts` gains no key.
   - Option A. `src/explain.ts` is not edited.
   - Option B. The `report` entry gains one sentence that the breakdown HTML shows this section and the footer no longer lists it.
9. **The shared file.** #141 and #142 both name `src/breakdown-run.ts`. This spec needs it only to pass the ideas into the report. #142 needs it to pass labels into `buildBreakdown`.
   - Option A. Both issues may edit that file. This issue touches only the report call.
   - Option B. One issue waits until the other has merged. Say which one waits.
