# Spec: chat summary inside agents

> **Note, 2026-12-16 (#152).** The maintainer dropped every numeric limit on a quote or an excerpt: the transcript limits (25 words, 5 per video, 10% of the transcript, consecutive sections), the R10 limit of 10 consecutive words, the limit of 2 excerpts, and the limit of 10 consecutive words on a description excerpt. A quote is one whole sentence. For a transcript, that is the sentence containing the hook or the section's opening line. For a comment or a description, that is the sentence that carries the theme. There is no model and no number. A transcript quote is never a full script, carries its timestamp and video, and is never offered as a line to reuse. Only a Keep line carries a transcript quote. A comment shows no author name. An @handle or a URL to a user's channel inside the comment is shown as "@…". A theme name is still 1 to 10 words. The text below is the record of the earlier decision and is not rewritten. See [design/specs/2026-12-16-evidence-quotes.md](2026-12-16-evidence-quotes.md).


- Issue: [#41](https://github.com/udify-hq/unbox-channel/issues/41). No comments on the issue. The issue is labelled `needs-spec`.
- PRD: [R8](../../docs/PRD.md) under "In an agent chat", the first-screen key figures, the share-card rules, and the surface table, plus the 0.3.0 paragraph that follows that table. Also [G8](../../docs/PRD.md), principles 1–4 and 8, section 11, section 13, and section 14 items 13, 18 and 24. The empty-ideas sentence is R7. This spec does not change it.
- Already on `main` at `ac13e6d`: the fixed English chat summary in `src/report/chat.ts`, `--format chat`, and `break_down_channel` returning that summary, writing the HTML file and the share-card PNG, and not opening a browser. [design/specs/2026-12-10-one-command-report.md](2026-12-10-one-command-report.md) keeps that return. This spec does not replace it.
- Not on `main`: `design/specs/2026-12-09-chat-summary.md`. That file is commit `ca09a957` on pull request #121. #121 was closed unmerged on 2026-12-10. Its sixteen options are not decisions of this spec.
- Not this spec: comment ingestion and comment themes (#39), `src/ingest/enrich.ts`, `test/breakdown.test.ts`, the `watch` command (#30), a new signal, a new threshold, a version bump, npm settings, a live YouTube run, and any edit under `docs/`.
- Status: approved. The maintainer approved this file at `0d0051244ad0da7376cab26c5edeedba1f2bbf1b` in chat on 2026-12-10. That commit is on `main` as `5ba3195`. The five answers are in Decisions below.

## What already ships

`renderChatSummary` copies lines the report, the breakdown and the next-video-ideas result already have. It does not recompute a median, a ratio, a recurrence cut or an N of M. The same inputs give the same text. Breakdown quotes stay an empty list. The summary does not attach one.

Checked against the list in #41 and the PRD chat list, on `main` at `ac13e6d`:

| #41 and the PRD chat list | On main |
| --- | --- |
| Headline | The report's `headline.text`. When `headline.estimate` is set, the next line is `Unbox estimate · not YouTube data`. A `(provisional)` mark is printed only where that headline already has it. The first line is the one-channel header, so the text names the channel. The share card still hides the name. |
| Up to 4 key figures | The summary prints at most 4 figures, in the order `buildReport` returns. The order is cadence, usual level, highest ratio, then transcripts read. A figure with `estimate` set also prints `Unbox estimate · not YouTube data`. The transcripts-read figure does not. |
| Up to 3 next video ideas, with evidence | Each idea prints its existing lines, then `Evidence:` with the public title and the video id when the idea has evidence, then the direction line the command already prints. With no idea, the summary prints the result's `empty` text. That text starts with `No idea with enough evidence`. |
| Keep and What not to copy, with "seen in N of M" | Up to 3 Keep lines and up to 3 What not to copy lines, each the breakdown line's existing `text`. That text already contains `seen in N of M`. An empty Keep part prints `No clear pattern.` An empty What not to copy part prints `No signature element found.` |
| 1 Change line | The first Change line, or `No change line.` |
| Report path and share-card path | `Report: <path>` and `Card: <path>`. A finished chat run writes the PNG beside the report JSON, with no angle and the name hidden. The card has no views, ratios, outperformer label or other performance number, and no YouTube frame. `break_down_channel` also returns the PNG as an image. |
| 1 Not measured line | The first entry in the report's list, as `{part}: {reason}. {unlock}`. When the list is empty, the slot is absent. |
| 3–4 follow-ups | Up to 4, in the HTML priority: a fixable unlock copied from the report, then `unbox-channel diff --title "..."`, then `unbox-channel video <id>` for the report's highest-ratio video, then `unbox-channel channel @… @…` when the report is one channel, then `unbox-channel breakdown --mine <snapshot.json>` when this run did not already compare a snapshot. Fewer when fewer apply. The summary does not invent a command. |
| The agent does not change or add a number | `skills/channel-breakdown/SKILL.md` tells the agent to return the tool's summary unchanged and not to change a number or add one. |
| Progress while the run goes on | `Read transcript K of M. About N transcript reads left.` and `Read preview frames N of M`. No duration. The summary does not contain those lines. `break_down_channel` sends them as progress notifications. |
| The report's wording rules | Correlation stays in the copied lines. `Unbox estimate · not YouTube data` stays on the figures that already carry it. `(provisional)` stays where a Keep line or a headline already has it. The share-card rules above stay. |
| English | The summary stays English when `--lang vi` is set. The Vietnamese block stays in the HTML file. |

`--format chat` prints this text on stdout. The channel teardown, the selection list, the transcript sources and the two progress lines go to stderr. Any other `--format` value, and `--format chat` with `--json`, exits 2 before a read. Other commands reject the flag. `--confirm` prints no summary and writes no card. `teardown_channel` stays JSON. The summary does not include the `--mine` column or viewer comment themes.

The tests for this text are `test/chat-summary.test.ts`, plus the `break_down_channel` cases in `test/one-command.test.ts` and `test/mcp.test.ts`.

## Decisions

Decided by the maintainer on 2026-12-10, in chat, on the approval of `0d00512`.

1. **README hero.** The first content image in README.md is the existing `.github/assets/chat-summary.png`. The caption stays "Mock of the chat summary, on a fictional channel." The HTML sample stays in the file, below that image. No new image is drawn.
2. **Transcripts read.** `buildReport` adds it as the fourth key figure, so the HTML file and the chat summary both show it. When at least one transcript was read, the big text is `N of M` and the small text is `transcripts read for the breakdown`. `N` is the readable transcripts. `M` is the videos in that read. The figure does not carry `Unbox estimate · not YouTube data`. When none were read, the figure is the not-measured stand-in `transcripts read not measured`. The summary copies that figure. It does not compute the count again.
3. **Level.** What not to copy and the Change line keep the policy evidence level already stored on those lines. No recurrence level is added. `src/explain.ts` stays unchanged.
4. **Follow-ups.** The summary prints at most 4, and fewer when fewer apply. It does not invent a command to reach 3.
5. **Surfaces.** 0.3.0 stays. Markdown is the summary on every surface. There is no MCP App widget. Progress stays the two lines, with no duration. The HTML file, the report JSON and the PNG stay in the cache unless the user passed `--html`.

## Files

| File | Role |
| --- | --- |
| `src/report/build.ts` | The fourth figure. Report code |
| `src/teardown.ts` | The count of readable transcripts already on the snapshot, which the figure copies |
| `src/breakdown-run.ts` | Passes the breakdown's readable count into the report after a walk |
| `src/report/html.ts` | Lays the same figure out, including the Vietnamese block |
| `src/report/chat.ts` | Copies `report.figures`. Edited only if a test shows it does not |
| `src/explain.ts` | Not edited. Decision 3 |
| `src/config.ts` | Not edited. No new threshold |
| `README.md` | The hero. Decision 1 |
| `test/chat-summary.test.ts` | The tests |

`src/ingest/enrich.ts`, comment-theme code and `test/breakdown.test.ts` belong to #39. This issue does not edit them. `src/signals/` is not edited. The summary copies lines. It does not recompute a recurrence cut.

## Tests

The plan is [design/plans/2026-12-10-agent-chat-summary.md](../plans/2026-12-10-agent-chat-summary.md). Each later step is a test on a fictional fixture, written before any code change. No test contacts YouTube.
