# Spec: pass agent labels and beat marks into the breakdown

> **Note, 2026-12-19 (#202).** User-facing idea headings hide internal ids, and code writes the direction when no caller sentence is given. The placeholder sentence below is the record of the earlier decision. See [2026-12-19-reverse-engineering-report.md](2026-12-19-reverse-engineering-report.md).

> **Note, 2026-12-16 (#152).** The maintainer dropped every numeric limit on a quote or an excerpt: the transcript limits (25 words, 5 per video, 10% of the transcript, consecutive sections), the R10 limit of 10 consecutive words, the limit of 2 excerpts, and the limit of 10 consecutive words on a description excerpt. A quote is one whole sentence. For a transcript, that is the sentence containing the hook or the section's opening line. For a comment or a description, that is the sentence that carries the theme. There is no model and no number. A transcript quote is never a full script, carries its timestamp and video, and is never offered as a line to reuse. Only a Keep line carries a transcript quote. A comment shows no author name. An @handle or a URL to a user's channel inside the comment is shown as "@…". A theme name is still 1 to 10 words. The text below is the record of the earlier decision and is not rewritten. See [design/specs/2026-12-16-evidence-quotes.md](2026-12-16-evidence-quotes.md).


- Issue: [#142](https://github.com/udify-hq/unbox-channel/issues/142). No comments on the issue. The issue is labelled `agent:grok` and `needs-spec`.
- PRD: [R3](../../docs/PRD.md) (the change table and the signature table), [R7](../../docs/PRD.md) ("Hook type"), section 8 (when the agent labels beats or premises, code counts and the label stays judgment), section 9 (the floors already in use), the [Surfaces](../../docs/PRD.md) table (`break_down_channel` returns the chat summary). Principles 1, 2 and 8. The quote cap and the empty breakdown quotes stay as they are on `main`.
- Already on `main` at `9772142`, and not redefined here: `buildBreakdown` in `src/signals/breakdown.ts` counts `labels.beatOrder`, `labels.premise`, `labels.readsOut`, `labels.signature`, `labels.layout` and `keepFlags`. A keep flag may carry `hook: true`. The count ignores that mark. [design/specs/2026-12-08-breakdown-keep-change.md](2026-12-08-breakdown-keep-change.md) set the floors (decisions 3 B, 4 C, 6 A, 8 A, approved on PR #89). [design/plans/2026-12-09-next-video-ideas.md](../plans/2026-12-09-next-video-ideas.md) is the hook mark. `runBreakdownCommand` already passes `labels` and `keepFlags` into `buildBreakdown`, and it already passes the names of flags with `hook: true` into `buildNextVideoIdeas`. `src/cli.ts` does not pass either argument. `break_down_channel` in `src/mcp.ts` does not pass either argument.
- Not this spec: how a line is counted, a new threshold, a new label field, the sentence of a next video idea, breakdown quotes, visual-style measurement, the HTML next-video-ideas section ([#141](https://github.com/udify-hq/unbox-channel/issues/141)), `src/report/*`, `src/explain.ts`, `src/config.ts`, the `watch` command (#30), a browser extension, a skill edit, a version bump, npm or package metadata, `server.json`, and a live YouTube run. No file under `docs/` changes.
- Status: waiting for the maintainer. The open questions below are not chosen in this file. Code waits until the maintainer approves this spec and answers the questions the plan marks as blocking.

## What this is

A caller path. No number inside `src/signals/breakdown.ts` or `src/signals/next-video-ideas.ts` changes. The pure function already accepts the labels. The command already forwards them when a caller of `runBreakdownCommand` sets `labels` or `keepFlags`. The CLI and the MCP tool never set them, so a person or an agent using those two surfaces cannot produce the script-skeleton line, the emotional-premise line, the signature line, or a hook-type idea.

The same snapshot, the same selection, and the same label values give the same breakdown JSON the command already writes when those values are passed to `runBreakdownCommand`. This spec adds no second count.

## What the function already does

These rows are the code on `main`. This issue does not move a floor, a kind, a policy section, or an evidence level.

| #142 name | Field `buildBreakdown` already accepts | When a line is shown | Kind | Policy section | Evidence level |
| --- | --- | --- | --- | --- | --- |
| Script skeleton | `labels.beatOrder`: video id to a string | Same string on at least half of the readable videos, and at least 6 readable transcripts | measured+judgment | Generic or Repetitive Content | official example |
| Emotional premise | `labels.premise`: video id to a string | Same half, same readable floor | judgment | Generic or Repetitive Content, and Unsatisfying or Off-putting Content | official example |
| Signature labels | `labels.signature`: video id to a string | Same string on at least two selected videos. The readable floor does not gate this row | judgment | Impersonation (Community Guidelines) | official example |

`labels.readsOut` (boolean per video) and `labels.layout` (string per video) are also accepted. The R3 change table has the reading-out row. The R3 signature table has the layout row. #142's parenthetical does not name them. Question 2.

A keep flag is `name`, `text`, `kind` (`measured` or `judgment`), `values` (video id to boolean), and optional `hook: true`. At least half of the readable videos, and the readable floor of 6, produce a keep line `keep:<name>`. The mark is not stored on that line. `runBreakdownCommand` copies the names of flags whose `hook` is `true` into `buildNextVideoIdeas`. An idea with `kind: "hook"` is that keep line when its recurrence is medium or high and the existing R7 checks pass. The id is `hook:keep:<name>`. The command passes no direction sentence. The printed direction stays `Direction: an agent writes this sentence. This command does not.`

R7's hook type is "an opening technique seen in the breakdown, with its seen in N of M and recurrence level." On `main`, `explain next-video-ideas` says the code does not name the opening technique. This spec does not add a field that names one.

There is no field named beat mark. Question 1.

Strings are trimmed and compared case-insensitively. The function does not merge synonyms. A caller string that contains a five-token transcript window, under the rule already in `buildBreakdown`, is dropped and that video does not count toward the label. `quotes` stays `[]` on every line. The saved breakdown file stays the JSON the command already writes. It does not gain a raw labels field. It holds no transcript.

Footage type, framing and text role are `visualLabels` on `BreakdownRunInput`. They are not an argument of `buildBreakdown`. The CLI comment in `src/breakdown-run.ts` says the CLI takes no flag for them. #142 does not name them. Question 3.

## What CLI and MCP do today

`unbox-channel breakdown` and the default command are one run. `runCli` calls `runBreakdownCommand` without `labels` and without `keepFlags`. `--beats` belongs to `video` and is refused on the breakdown. `--thumbnail-labels` belongs to `channel` and is refused on the breakdown. The new argument belongs to that same breakdown run. `channel`, `video` and the other commands reject it and read nothing, in the form `--mine` and `--format` already use, with the name from question 4.

`break_down_channel` calls `runBreakdownCommand` without `labels` and without `keepFlags`. It returns the chat summary, writes the HTML file and the share-card PNG, sends the two progress lines, and does not open a browser. It does not return the breakdown JSON. The tool list stays the five tools. No new tool.

`--confirm` prints the list and exits 0 before the transcript read and the storyboard read. It writes no breakdown JSON. Labels are not applied on that path. This spec keeps that pause.

With no labels, the command still prints `Not measured: characters, mascots, art style, logo and palette. No signature labels were supplied. Visual style does not label them.` A supplied signature value still omits that sentence, including when the value is on one video and no signature line is shown. This spec keeps that sentence.

## Where a passed label shows up

The breakdown Markdown, `--json`, and the saved file already list every keep line, every change line, every what-not-to-copy line, and `nextVideoIdeas`. That is the breakdown result this issue is for.

`renderChatSummary` already prints every shown idea, up to 3 what-not-to-copy lines, and the first change line only. `break_down_channel` returns that text. Change-line order on `main` is title frame, then thumbnail family, then script skeleton, then premise, then reading out. A script-skeleton line is the line the summary prints when no title frame and no thumbnail family is a change line. This spec does not change that order and does not change the one-line rule. Showing every change line in the summary would edit `src/report/chat.ts`. Question 6.

The command already passes every keep line and every change line into `buildReport`. The HTML file already shows those columns. What not to copy is not a column in that file. Next video ideas are not in that file. #141 owns `src/report/*` and the HTML ideas section. This issue does not edit `src/report/*` and does not add ideas to the HTML file. Lines that already flow into the keep and change columns keep flowing. This issue does not add a filter.

## What this must not produce

- A new count, a new floor, or a retune of recurrence, the readable floor of 6, the half used for a change row, or the two-video minimum for a signature label.
- A model call, a network call inside `src/signals/`, or a label the command invents. The caller supplies the strings and the booleans. Code counts them.
- A transcript quote. `quotes` stays `[]`. A five-token window from the fixture transcript is absent from stdout, stderr, the saved file, and the chat summary.
- A direction sentence. The command still passes none.
- A change to `src/report/*`, `src/explain.ts`, or `src/config.ts`. Computation does not change, so the explain entry stays. #141 is open and owns the report.
- An edit to `src/breakdown-run.ts` while #141 lists that file. The pass-through is already there. Question 7.
- The `watch` command, an extension, a skill file, a plugin start line, a version bump, or a live YouTube read.
- A second MCP tool, or a change to what `break_down_channel` returns. The return stays the chat summary.
- Reordering change lines so an agent line jumps ahead of a title frame or a thumbnail family.

## Files

This pull request adds the spec and the plan only. It does not change `src/`.

A later implementation touches a file only where a test in the plan fails. The expected files from #142 are listed because that is where a failing test can land.

| File | When a test may touch it |
| --- | --- |
| `src/cli.ts` | The breakdown, including the default command, gains the caller argument the maintainer names in question 4. Help text names it. Another command rejects it and reads nothing. |
| `src/mcp.ts` | `break_down_channel` gains the matching argument and passes the checked values through. The tool list stays five tools. The return stays the chat summary. |
| `src/breakdown-run.ts` | Only if question 1 or question 4 needs a field the input does not already have. #141 also lists this file. This issue does not edit it while that is so. See question 7. |
| `src/signals/breakdown.ts` | Only if that same answer cannot be stored on `BreakdownLabels` or `BreakdownKeepFlag`. The counting functions stay. |
| `test/agent-labels.test.ts` | The tests in the plan. New file, so it does not share a test file with #141. |

`src/report/*`, `src/explain.ts` and `src/config.ts` are not in this table. If a test fails only because one of those files would have to change, the implementation stops and says so. It does not edit them.

`src/signals/next-video-ideas.ts` and `src/signals/visual-style.ts` are not in this table. The hook idea and the visual lines already exist.

The comment in `src/breakdown-run.ts` that says the CLI takes no flag for labels becomes stale once a flag exists. Updating that comment is an edit to the file #141 lists. This issue leaves the comment until question 7 is answered.

## Tests

The plan is [design/plans/2026-12-16-agent-labels.md](../plans/2026-12-16-agent-labels.md). Each step is a test on a fictional snapshot built in the test, written before the code that makes it pass. No test contacts YouTube. No test reads a PNG.

## Open questions

None of these is chosen here. An approval that does not answer a blocking question leaves that question open, and the step in the plan that names it is not written. In this mode the maintainer approves in chat by naming the head commit SHA of this pull request.

1. **What "beat marks" already are.** Blocking. #142 says `buildBreakdown` already accepts beat marks, and lists them beside script skeleton, emotional premise and signature labels. The function has no field of that name. Hook-type ideas are produced only from keep flags with `hook: true`, which the command already forwards.
   - Option A. Beat marks are those keep flags, including `hook: true`. Script skeleton stays `labels.beatOrder`. No new field.
   - Option B. Beat marks are another field that already exists (`readsOut` or `layout`). Name which one. Hook-type ideas stay unreachable from the CLI and MCP.
   - Option C. Beat marks are the `--beats` file the `video` command already reads. That file is not an input of `buildBreakdown`. This spec does not add that input. Choosing C means this spec stops.
2. **`readsOut` and `layout`.** Blocking for the payload. The R3 tables include both rows. The function already counts both. #142 does not name them.
   - Option A. The same caller path passes them, on the fields the function already has.
   - Option B. This issue passes only the rows #142 names. The two fields stay on the function and gain no CLI or MCP argument.
3. **Visual labels.** The PRD says footage, framing and text role are counted from labels the caller passes. `BreakdownRunInput.visualLabels` already exists. #142 does not name them, and the expected files do not include `src/signals/visual-style.ts`.
   - Option A. Out of this issue. The field stays as it is, with no new flag.
   - Option B. In this issue, passed through the field that already exists, with no change to how a visual line is counted. Say so, because the issue's file list does not include the visual-style module.
4. **The shape of the caller argument.** Blocking. The PRD surfaces table does not name a breakdown flag for these labels. The values have to arrive as the fields question 1 and question 2 select. This spec does not name the flag and does not write the JSON shape.
   - Option A. One JSON file on the CLI, the way `--thumbnail-labels` and `--comment-theme-names` are files. On `break_down_channel`, the same object inline, the way `thumbnailLabels` is inline on `teardown_channel`.
   - Option B. One JSON file on both surfaces, the way `beats` is a path on `teardown_video`.
   - Option C. A separate flag or argument per field.
   - The maintainer can name another shape. It has to be the existing fields, unless question 1 is option C, in which case this spec stops.
5. **A payload that is not that shape.** Blocking once question 4 has a shape. `--thumbnail-labels` exits 2 with one English sentence and does not run. The PRD does not give a sentence for this payload.
   - Option A. Exit 2 before a snapshot is loaded and before any YouTube read. One English sentence names the shape from question 4. No report, no breakdown file, no card.
   - Option B. Run without the labels.
   - The words of the sentence, if option A, are written into the plan's test when the shape is known. This file does not invent them.
6. **The chat summary shows one change line.** `break_down_channel` returns that summary. Every change line is in the breakdown Markdown and JSON. The summary prints the first only. Printing every agent change line there edits `src/report/chat.ts`, which this issue must not touch.
   - Option A. The breakdown result is the Markdown, the JSON and the saved file. The summary stays as it is. A hook idea and a signature line already have slots in that summary. A change line appears there when it is first.
   - Option B. Every agent change line must appear in the summary. That waits, because it edits `src/report/*`.
7. **`src/breakdown-run.ts` is also on #141.** The pass-through this issue needs is already in that file. #141's scope includes it. Two issues do not edit it at once.
   - Option A. This issue does not edit the file. Questions 1 and 4 stay inside the fields the file already accepts. The stale comment stays until #141 has merged.
   - Option B. The answer needs a new field on that file. This issue waits until #141 has merged, then edits it. No parallel edit.
