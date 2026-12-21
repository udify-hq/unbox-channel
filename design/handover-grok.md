# Handover to Grok (pipeline mode `grok`)

From 2026-12-08 Grok runs the whole development pipeline of Unbox and Claude stands by. The rules are in [AGENTS.md > Pipeline mode](../AGENTS.md#pipeline-mode). This file records where the work stood at the handover and how to switch back.

## State at the handover

- `main` is at release **0.2.0**, published to npm. What it contains is listed in [ROADMAP.md](../ROADMAP.md) under Shipped.
- Approved specs: `design/specs/2026-12-07-*.md`. Plans: `design/plans/`.
- The Claude review workflow (`.github/workflows/claude-review.yml`) still reviews every pull request and posts its verdict as a new comment ("ready for the maintainer" or "needs changes", with a "changes requested" review for the latter).
- The hourly scan of Grok's pull requests that Claude ran is paused.

## Open issues, in the order to take them

Issues are still labelled `agent:claude` from before the handover. Change the label to `agent:grok` one or two at a time, when the issue is ready to start (assignment wakes Grok).

1. #14 `explain` command and `src/config.ts` (no spec needed).
2. #9 R1: several channels side by side (no spec needed).
3. #4 R1: upload cadence and first upload (needs a spec).
4. #15 MCP server, then #16 agent skills and Claude Code plugin (after #15).
5. #10 R2 channel breakdown, then #11 R3 keep and change (each needs a spec).
6. #28 transcript quote cap, then #12 R4 video teardown (the cap's spec comes first). Amended 2026-12-16 (#152): every numeric limit on a quote or an excerpt is dropped, including 10 consecutive words of a description and the limit of 2 excerpts. A quote is one whole sentence. See [design/specs/2026-12-16-evidence-quotes.md](specs/2026-12-16-evidence-quotes.md).
7. #13 R5, #29 R6, #38 R7, #35 R9, #39 R10, #32 one sentence to a report, #41 chat summary (each needs a spec; follow ROADMAP order).
8. #17 calibration: the maintainer runs it on their machine; Grok prepares the command and reads the numbers they paste.
9. #30 `watch`: a question, not decided. Leave it.

## Known problems and what to do

- **Grok does not pick up an assigned issue** (seen on #6 and #61). The maintainer removes and re-adds the `agent:grok` label, or unassigns and assigns again.
- **An edited comment is not seen.** Always write a new comment.
- **Two branches change the same file** (`src/explain.ts` on #64). Keep to the two-issues rule in AGENTS.md and merge `main` early.
- **Claude cannot push to a `grok/` branch.** If Claude is asked to finish such work, it starts a `claude/` branch from Grok's last commit and the Grok pull request is closed.

## Releasing

As in CONTRIBUTING > Releasing: a pull request that changes only the version (package.json, package-lock.json, `src/version.ts`, the README status line and ROADMAP.md). After the maintainer approves that pull request in chat with the Grok bot, naming the exact head commit SHA, the bot squash-merges it with `--match-head-commit <sha>`; `publish.yml` publishes to npm and creates the tag and release. After a merge that changes behaviour, update README, ROADMAP.md and docs/PRD.md and tell the maintainer, who syncs the Notion pages.

## Switching back

When the maintainer says to switch back to Claude:

1. Claude opens a pull request that sets **Current mode** in AGENTS.md to `claude` and adds what changed since this handover to this file.
2. Claude re-enables the hourly scan of Grok's pull requests.
3. Open `agent:grok` issues stay with Grok until they are merged; new issues follow the `claude` mode split.

## Back to `claude` mode (2026-12-21)

The maintainer switched the mode back to `claude` on 2026-12-21. What changed while Grok ran the pipeline:

- `main` moved from 0.2.0 to **0.5.3**. Releases 0.3.0, 0.4.0, 0.5.0, 0.5.1, 0.5.2 and 0.5.3 were published; what each contains is in [ROADMAP.md](../ROADMAP.md) under Shipped.
- The repository moved to `udify-hq/unbox-channel`. The old name `nhule9279/unbox-channel` still redirects.
- The Chrome extension (panel, report frame, options page) shipped and is packaged for the Chrome Web Store; its store assets and privacy policy are in `design/store/`.
- At the switch no issue is labelled `agent:grok` and no other pull request is open. Open issues: #17 calibration (the maintainer runs it; Claude prepares the command) and #30 `watch` (a question, not decided).
- Merge approval in `claude` mode: the maintainer replies "duyệt" in the project chat, or picks the approve option on the decision card Claude posts for that pull request at that head commit.
- The hourly scan of Grok's pull requests is running again. It only reports; it never merges.
- `.github/workflows/claude-review.yml` no longer names the Grok bot as the approver; it points to AGENTS.md > Pipeline mode.

To hand the pipeline to Grok again, the maintainer says so; Claude opens a pull request that sets **Current mode** back to `grok` and records the state here.
