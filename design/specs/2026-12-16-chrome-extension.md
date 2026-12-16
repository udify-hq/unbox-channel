# Spec: Chrome extension

- Issue: [#147](https://github.com/udify-hq/unbox-channel/issues/147).
- PRD: [R12](../../docs/PRD.md), section 14 item 25, principles 1, 2, 8, 9 and 11, [G2](../../docs/PRD.md), [G6](../../docs/PRD.md) and [G8](../../docs/PRD.md), the non-goal that a Chrome extension does not compute new numbers, run in the background, or send data off the machine, [section 8](../../docs/PRD.md) (transcript sources, in order), [section 11](../../docs/PRD.md), and the [Surfaces](../../docs/PRD.md) row for the Chrome extension. The hosts a run may contact are the ones the README already lists. R12 says a run adds no host.
- Already on `main`, and left as it is: the CLI, the MCP server, the skills, the plugin, the hidden Chrome transcript reader, and every earlier spec that left a browser extension out of its own scope. Those specs stay as they are. This spec does not reopen them. R12 is not part of v0.1. It is not built.
- Not this spec: `watch` (#30), a new signal, a new threshold, a new number, a change to `src/explain.ts` or `src/config.ts`, selection flags, several channels in one view, a video HTML report, a title check, `--mine`, viewer comment themes, a share action, other browsers, a title or a script or a thumbnail written for the creator, a public ranking, and a rating of another channel's policy risk. No file under `src/`. No `package.json`. No file #142 changes: `src/cli.ts`, `src/breakdown-run.ts`, `src/mcp.ts`, `src/signals/breakdown.ts`.
- Status: waiting for the maintainer. The eight questions are open. This spec does not pick an answer. Each question has a recommendation. The recommendation is not a decision.

## What R12 asks

The extension is another way to ask for a report the engine already computes. The engine is the same pure functions the CLI and the MCP server already call: a snapshot in, numbers and evidence out. The extension adds no signal, no threshold and no number. It never produces a number of its own. A judgment line stays marked judgment.

**Input.** One public channel, in a form the default breakdown already accepts: an `@handle`, a channel ID (`UC…`), a channel link, or a link to one of its videos. A second channel is refused with `The breakdown takes one channel. A second channel was given, and nothing was read.` and nothing is read.

**What the creator sees.** The HTML report the default breakdown already writes for that channel. The same file: the headline, the key figures, the timeline, Keep, Change to stand apart, Do this next, the evidence, and Not measured, in English and Vietnamese. `--lang` still chooses which block is checked when the file opens. The extension adds no line, no column and no figure. The file includes the next video ideas section the breakdown HTML already writes, because those lines are the engine's. The `--mine` column stays out of that file. What not to copy stays in the breakdown text and the breakdown JSON, and it is not added as a column.

Every count is the engine's count, "seen in N of M". A label or level shown before calibration stays "provisional", next to the count. A figure relative to the usual level still carries "Unbox estimate · not YouTube data". Below a minimum, the line is still "Not measured", with the engine's reason. When no pattern passes, the report still says "No clear pattern". Wording stays correlation. The extension does not predict views, revenue or RPM, and it has no viral score.

The extension says what it will read before it reads it, and it reads only because the creator asked for this run. It does not run in the background. Before transcripts are read, the breakdown still names the videos it will read. Progress stays `Read transcript K of M. About N transcript reads left.` and `Read preview frames N of M`. There is no clock and no timeout.

The reads are the reads that breakdown already does. No new read. Transcripts still use the sources in section 8, in that order: a file or text from the user, then a public caption track, then the "Show transcript" panel, read with the installed Chrome, hidden, with a temporary profile. This requirement does not change that reader, and it does not add a transcript source. A YouTube refusal stops the read and says so. Nothing is retried. When the run stops before a snapshot exists, the sentence is `YouTube stopped answering (<message>). Nothing was retried.` No video or audio is downloaded. There is no sign-in, no faked token and no proxy rotation.

What is read stays on the user's machine, for the durations in section 11. The report still holds no image read from YouTube. A quote stays within principle 8. Nothing is uploaded. There is no telemetry and no account. A run contacts only the hosts the README already lists. The extension does not post, edit or change anything on YouTube.

**First version.** That one-channel breakdown and the HTML report it already writes, asked for from Chrome. Long-form only. Shorts stay out. The CLI, the MCP server, the skills and the plugin remain the way to do everything else.

## Acceptance

The PRD's five bars. This spec adds no test of its own. The plan names the tests. They are written after the maintainer approves a spec, on a fictional fixture, and they do not contact YouTube.

| # | Bar |
| --- | --- |
| 1 | On a fictional snapshot the breakdown already accepts, the HTML report that is written is the report `breakdown --from` writes for that snapshot. Same numbers, same "seen in N of M", same Not measured sentences, same provisional marks, same "Unbox estimate · not YouTube data" labels. No line the engine did not produce. |
| 2 | Below a minimum, the part stays "Not measured" with the engine's reason. A pattern that does not pass stays quiet, including "No clear pattern". |
| 3 | A page the existing cache already serves is not read again. Durations stay those in section 11. Nothing from a read is uploaded. A report still contains no image read from YouTube and no quote over the principle 8 cap. |
| 4 | A run contacts only the hosts the README already lists, and only after the creator asks. There is no telemetry. A refusal stops the read and nothing is retried. When the run stops before a snapshot exists, the sentence is `YouTube stopped answering (<message>). Nothing was retried.` |
| 5 | There is no `watch`, no schedule, and no read the creator did not ask for. The extension does not post or change anything on YouTube, and it does not analyse Shorts. |

## What this must not produce

- A number, a signal, a threshold, or a label the engine did not already produce. `explain` gains nothing.
- A background run, a schedule, or `watch`.
- A second channel, a several-channel view, or a video HTML report.
- `--drop`, `--add`, `--more`, or `--confirm` on the extension. Those stay flags on the CLI. The breakdown's own selection still applies when it runs.
- A title check, `--mine`, viewer comment themes, or a share action added by the extension. `diff` and `share` stay commands.
- An edit to the CLI, the MCP server, the skills, or the plugin.
- An edit to `src/cli.ts`, `src/breakdown-run.ts`, `src/mcp.ts`, or `src/signals/breakdown.ts`. Those files are #142's.
- A live YouTube read, a real channel in a fixture, a version bump, an edit under `docs/` other than the one R12 sentence this pull request corrects, or a change to `package.json`.

## Files

This pull request edits this spec, its plan, and the one R12 sentence in `docs/PRD.md` that said next video ideas stay out of the breakdown HTML. Since #146 that file includes them. A later implementation, after the maintainer picks the open questions, adds new files. It does not edit `src/`, `package.json`, or the files #142 names. If a bar can be met only by editing one of those files, the work stops and says so.

| File | Role |
| --- | --- |
| `design/specs/2026-12-16-chrome-extension.md` | This spec |
| `design/plans/2026-12-16-chrome-extension.md` | The tests, written after approval |
| `docs/PRD.md` | The one R12 sentence about next video ideas in the breakdown HTML |
| `src/`, `package.json`, `src/cli.ts`, `src/breakdown-run.ts`, `src/mcp.ts`, `src/signals/breakdown.ts` | Not edited |

## Open questions

No option is chosen. The recommendation under each question is advice. It is not the answer.

1. **Where the analysis runs.** The PRD says the engine runs on the creator's machine, and that which process runs the code is open. Sending data off the machine is a non-goal. Section 11 says nothing is uploaded.
   - Option A. On the creator's machine, in the process question 2 picks. The same pure functions. Nothing is uploaded.
   - Option B. On the creator's machine, but the snapshot is sent somewhere else to be computed and the report comes back. This conflicts with G6, section 11, and the non-goal that the extension does not send data off the machine.
   - Recommendation: A. Do not build B unless the PRD itself is changed.

2. **Whether the extension talks to a local CLI or bundles the engine.** The PRD asks this in those words. The MCP server is the other existing caller of the same engine: `break_down_channel` writes the HTML file and does not open a browser. The PRD's question does not name it.
   - Option A. The extension talks to the local CLI. The run is the default breakdown the CLI already performs, for one channel or one `--from`. The CLI is not changed.
   - Option B. The extension bundles the engine: the same pure functions, a snapshot in, numbers and evidence out. The extension still produces no number of its own.
   - Option C. The extension talks to the local MCP server's `break_down_channel`, which already writes this HTML file. The server is not changed.
   - Recommendation: A. Acceptance bar 1 compares the written file with `breakdown --from`, and this requirement does not change the CLI. B and C stay available. C is not what the PRD's question names.

3. **Which YouTube pages it appears on, and whether the creator names the channel or the page supplies it.** Either way it is one channel in a form the CLI already accepts. The PRD does not name search, home, or Shorts as pages this extension appears on. Shorts stay out.
   - Option A. The creator types or pastes the one channel. The extension does not take the channel from the open page. It does not need a particular YouTube page.
   - Option B. The open page supplies the channel, and only when that page is a channel link or a link to one of its videos. One channel. A Shorts page is not a source.
   - Option C. The page supplies it when it is one of those links. Otherwise the creator types it. Still one channel. A second channel uses the refusal sentence above, and nothing is read.
   - Recommendation: A. The PRD does not list pages beyond the input forms the CLI already accepts. B and C stay inside that list if the maintainer wants the page to supply the channel.

4. **Which permissions it asks for.** The PRD does not name a browser permission. It does say what a run may do.
   - Option A. Only what this run needs after the creator asks. No background permission. No permission to post, edit, or change anything on YouTube. No account. No host other than the hosts the README already lists.
   - Option B. Option A, plus permission to read the one open YouTube page, only after the creator asks, and only if question 3 is B or C. Still no background permission, no post, and no new host.
   - Option C. Permission for every site, for a background run, or for an account. This conflicts with principles 9 and 11, G6, and section 11.
   - Recommendation: A. Add B only if question 3 is B or C. Do not build C unless the PRD itself is changed.

5. **Whether it is published on the Chrome Web Store.** R12 is not part of v0.1 and it is not built. The CLI, the skills, and the plugin ship from this repository.
   - Option A. Not published on the Chrome Web Store in this version.
   - Option B. Published on the Chrome Web Store.
   - Option C. Kept in this repository, the way the CLI and the skills are, and not published to the store until the maintainer says so.
   - Recommendation: C. This spec adds no store listing, because the PRD does not describe one.

6. **Whether a later change leaves the CLI's hidden Chrome transcript reader as it is, or joins that reader to the extension.** Section 8's last source is the "Show transcript" panel, read with the installed Chrome, hidden, with a temporary profile. This requirement does not change that reader, and it does not add a transcript source.
   - Option A. Leave that reader as it is. This requirement does not join it to the extension.
   - Option B. A later change joins that reader to the extension. Not this requirement. The PRD calls that a later change.
   - Option C. The extension replaces the hidden reader. That would change the reader, which this requirement says it does not.
   - Recommendation: A. B waits for a later change. Do not build C under this requirement.

7. **Whether a transcript may be read from a YouTube page the creator already has open, beyond the sources in section 8.** The PRD says no new read, and that this requirement does not add a transcript source.
   - Option A. No. Transcripts stay the section 8 sources, in that order. An open page is not an added source.
   - Option B. Yes. Read the transcript from the page the creator already has open, beyond section 8.
   - Option C. Only the text the creator pastes, which section 8 already accepts as its first source, or the invitation to paste when none of the three sources works. That is not a new source.
   - Recommendation: A. B would add a source this requirement says it does not add. C changes nothing, because that paste is already section 8.

8. **How the HTML report is shown.** The PRD says the file the breakdown already writes, opened on the machine, or the same report drawn in the extension. The report's contents stay the engine's either way. `--lang` still chooses which block is checked when the file opens. The default breakdown already opens that file. `break_down_channel` writes it and does not open a browser.
   - Option A. The file the breakdown already writes, opened on the machine.
   - Option B. The same report drawn in the extension. No line, column, or figure the file does not already have.
   - Option C. The file is written and the path is shown, and it is not opened. That is what `break_down_channel` already does, and what `--json` already does.
   - Recommendation: A. The PRD says the creator sees that file, and `--lang` applies when the file opens. B stays available. C is the existing MCP behaviour, not a second report.
