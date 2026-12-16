# Spec: one command to the breakdown report

> **Note, 2026-12-16 (#152).** The maintainer dropped every numeric limit on a quote or an excerpt: the transcript limits (25 words, 5 per video, 10% of the transcript, consecutive sections), the R10 limit of 10 consecutive words, the limit of 2 excerpts, and the limit of 10 consecutive words on a description excerpt. A quote is one whole sentence. For a transcript, that is the sentence containing the hook or the section's opening line. For a comment or a description, that is the sentence that carries the theme. There is no model and no number. A transcript quote is never a full script, carries its timestamp and video, and is never offered as a line to reuse. Only a Keep line carries a transcript quote. A comment shows no author name. An @handle or a URL to a user's channel inside the comment is shown as "@…". A theme name is still 1 to 10 words. The text below is the record of the earlier decision and is not rewritten. See [design/specs/2026-12-16-evidence-quotes.md](2026-12-16-evidence-quotes.md).


- Issue: [#32](https://github.com/udify-hq/unbox-channel/issues/32). No comments on the issue.
- PRD: [G8](../../docs/PRD.md), [R2](../../docs/PRD.md) step 2 as amended (print the list, then start; `--confirm` restores the pause; `--drop` / `--add` rerun on the local cache), [R8 "Run"](../../docs/PRD.md) and the "One command, on the breakdown today" paragraph, the [Surfaces](../../docs/PRD.md) table, section 11 (one spaced read, stop at the first refusal, no retry), section 13 (starting without confirmation), section 14 item 12. The chat-summary sentences in R8 and section 14 item 24 are the text an agent returns. This spec does not rewrite that summary.
- Already on `main` at `772ba54`, and not redefined here: the R1 teardown, breakdown selection, transcript and preview-frame walks, keep / change / what not to copy, next video ideas, the HTML report, the chat summary, and the MCP tools. `docs/PRD.md` and [ROADMAP.md](../../ROADMAP.md) already say this command is in 0.3.0, since #119. This spec records that requirement. It does not add a second command.
- Not this spec: the `watch` command (#30), a browser extension, a new cache kind, a version bump, npm publish settings, `server.json`, the plugin start line, a live YouTube run, and any edit under `docs/`.
- Status: approved by the maintainer on 2026-12-10, naming head `8ee6d56` of the spec pull request (squash-merged to `main` as `b1da5a3`). The three questions below are decided. An earlier spec pull request (#118) was closed unmerged. Its twelve options are not repeated here. Where the PRD states the behavior, this file copies that.

## What this is

A command surface, not a new signal. No number inside `src/teardown.ts` or `src/signals/` changes. No threshold changes. Evidence stays the "seen in N of M" the breakdown already prints. This spec adds no label and no recurrence cut.

Wording stays correlation. The lines a person or an agent sees are lines the breakdown, the report, or the chat summary already print.

## What #32 and the PRD require

The issue's goal is G8: after a one-time install, one command (`npx unbox-channel @channel` or a pasted link) or one sentence in an agent produces the breakdown report and opens it. `channel` stays the R1 teardown.

The PRD's paragraph "One command, on the breakdown today" is the behavior this spec holds to:

- Known command words, checked before a channel is parsed: `channel`, `breakdown`, `video`, `diff`, `share`, `explain`, `mcp`, `setup`. A first word that is not one of those, and that has a channel or `--from`, is the breakdown. No command and no channel prints help and exits 2.
- The default and the named `breakdown` are one run. One channel, or one `--from` snapshot. A second channel exits 2 (`The breakdown takes one channel. A second channel was given, and nothing was read.`) and nothing is read. A live ref and `--from` together exits 2 and nothing is read. `channel` stays R1, up to 5 channels, and does not open a browser.
- Every breakdown run checks Node and Chrome before the snapshot is loaded or fetched. A pass is silent. Node below 22 exits 2 before a read, with `Node <version> is below 22. Unbox needs Node 22 or later.` A missing Chrome prints `Google Chrome was not found on this machine. The transcript panel will not be read. A public caption track and this machine's cache still are.` and the run continues.
- `setup` is optional. It checks Node, whether Google Chrome is installed, and whether `YOUTUBE_API_KEY` is set, then exits. It prints `YouTube: not checked here. A run with a channel checks it on the first read.` It does not contact YouTube. The key's value is never printed. A channel argument, or `--from`, exits 2 and nothing is read. A block is one English sentence on stderr and exit 2. There is no prompt. The Run paragraph says the run asks when something blocks. The same PRD paragraph says that ask is this sentence, not a prompt, and that YouTube is checked on the first channel read, not by `setup`.
- The R1 Markdown prints as soon as the snapshot exists, then the selection list. There is no clock and no timeout. `--confirm` pauses before transcripts, writes no HTML, and opens nothing. Progress is `Read transcript K of M. About N transcript reads left.` N counts selected videos from the current one through the last that a file on the snapshot or the 7-day transcript cache does not already serve. Preview frames stay `Read preview frames N of M`, unless that walk stopped on a refusal.
- `--drop` and `--add` stay the adjustments R2 and the selection spec already define. The breakdown then runs on that set and reuses the local cache. This spec adds no cache.
- The HTML report is written. It opens unless `--no-open`, `--json`, or the opener fails. `--json` writes the file, prints `Report: <path>` on stderr, and does not open. A failed opener still exits 0 and leaves the file. The opened file contains the breakdown keep and change lines. A line with no Vietnamese sentence keeps its English text in the Vietnamese block. The count is copied from `seen` and `of` and shown once beside the phrase.
- The opener passes the saved path as one argument and does not build a shell command. On win32 the argument list is `cmd.exe`, `/c`, `start`, an empty title, then the path, with the shell off. Tests inject the opener and do not open a window.
- A refusal before any snapshot exists prints `YouTube stopped answering (<message>). Nothing was retried.` and exits 2. Nothing is retried.

The issue's "within seconds" and the Run paragraph's "within about a minute" are the estimates the PRD says are checked on the first live run. That run is the maintainer's, on their machine. This spec does not run it. The maintainer decided on 2026-12-10 that there is no time limit: no clock, no timeout, and no assertion of a number of seconds in tests.

## What an agent returns

The issue's done-when says the MCP tool and the skill return the three main lines and the report path.

The PRD, in G8, R8, and section 14 item 12, says something else for 0.3.0: `break_down_channel` returns the chat summary, writes the HTML file and the share-card PNG, sends the two progress lines as progress notifications, and does not open a browser. The skill `channel-breakdown` returns that summary unchanged. When there is no idea, the summary text starts with `No idea with enough evidence`. That sentence stays. Breakdown quotes stay empty until a caller attaches one. This spec does not attach one, and it does not change `src/explain.ts`.

The maintainer decided on 2026-12-10 to keep the PRD and 0.3.0 return. A later change does not replace the summary with the three main lines and a path, and it does not rewrite the empty-ideas sentence.

## What this must not produce

- A coded deadline for the R1 print, or a printed duration presented as a measurement.
- A count of HTTP calls, seconds, views, or revenue in the requests-left line. N is a count of videos not yet served from a file or the cache. It is not labelled "Unbox estimate · not YouTube data". That label stays on figures relative to the usual level.
- A retry after `Refused`, a second path that drops the API key after a refusal, a downloaded browser, the user's Chrome profile, a video or audio download, a proxy, or a signed-in session.
- A stdin prompt.
- A change to the sentence `No idea with enough evidence`.
- A breakdown quote. Quotes on a breakdown line stay empty.
- A new signal, a new threshold, or an edit to `src/explain.ts` or `src/config.ts`.
- The `watch` command, or any use of it.
- A version bump, a change to npm settings, or a change to the plugin start line.
- A live YouTube fetch in a test, or a real channel in a fixture.
- A shell command string that contains the report path.

## Open questions

Decided by the maintainer on 2026-12-10, in chat, on the spec at `8ee6d56` (squash-merged to `main` as `b1da5a3`).

1. **What the tool and the skill return.** Keep the PRD and 0.3.0 return. `break_down_channel` returns the chat summary, writes the HTML file and the share-card PNG, and does not open a browser. The skill returns that summary unchanged. Do not switch to the issue's three main lines and a path. The empty-ideas sentence stays `No idea with enough evidence`.
2. **Whether "within seconds" or "within about a minute" is a tested limit.** No time limit. No clock, no timeout, and no assertion of a number of seconds in tests. The Markdown prints as soon as the snapshot exists.
3. **Whether any product code still changes after this spec is approved.** Write the plan's tests first (`test/one-command.test.ts`, fictional snapshots, an injected opener, no YouTube). Change product code only where a test fails. If those tests pass, no file under `src/` changes.

## Files

A later implementation touches a file only when a test in the plan fails. It does not edit `src/explain.ts` or `src/config.ts`.

| File | Role |
| --- | --- |
| `src/cli.ts` | Default command, `breakdown`, `channel`, `setup`, help |
| `src/checks.ts` | Node, Chrome, key, and the YouTube sentence for `setup` |
| `src/breakdown-run.ts` | Order of one run, progress, `--confirm`, `--drop`, `--add`, refusal |
| `src/open-report.ts` | Opens the saved path as one argument |
| `src/mcp.ts` | `break_down_channel` returns the chat summary, writes the HTML file and the share-card PNG, and does not open a browser |
| `skills/channel-breakdown/SKILL.md` | Returns that summary unchanged |
| `src/report/build.ts`, `src/report/html.ts`, `src/report/save.ts`, `src/report/chat.ts` | Report code. The open and the summary already use them. This spec does not edit them. They are named because two issues must not change them at once |
| `src/signals/breakdown.ts` | Breakdown quotes stay `[]`. Not edited |
| `test/one-command.test.ts` | The tests in the plan |

`src/ingest/watch.ts` is the watch-page reader. It is not the `watch` command and it is not edited.

## Tests

The plan is [design/plans/2026-12-09-one-command-report.md](../plans/2026-12-09-one-command-report.md). Each step is a test on a fictional snapshot built in the test, written before any code change. No test contacts YouTube.
