# Plan: your channel next to the reference

Spec: [design/specs/2026-12-09-your-channel.md](../specs/2026-12-09-your-channel.md), approved in the project chat at 2:25 PM Vietnam time on 9 Dec 2026, at `0a76aaa` on PR #112. That file is not on this branch. Decisions are 1 A, 2 A, 3 A, 4 A, 5 A, 6 A, 7 A. Issue: #35.

On 2026-12-16 the maintainer decided how a row looks alike. The record is [design/specs/2026-12-16-mine.md](../specs/2026-12-16-mine.md). This plan's body is not rewritten.

Each step is test first, on fictional fixtures. No new threshold. No HTML report, chat summary, README, ROADMAP, PRD, or Notion. No skill edit. No version bump. `buildBreakdown` stays as it is. The command removes the "does not take --mine" sentence only when the flag is set.

1. **Explain.** `mine` in `src/explain.ts`, after `next-video-ideas`. It names the comparison, the floor of 5, the 25th and 75th percentiles, the keep and change floors already in config, the late-turn sentence, and that the function does not fetch and does not score. `src/config.ts` gains no key. Test: the entry, the order, and that config has no new threshold.
2. **Pure function.** `compareMine` in `src/signals/mine.ts`. Reference snapshot, user snapshot, the breakdown already built, and optional segments plus `beatOrder` labels, in. Rows out. No network, no clock, no model. Tests: the sixteen misleading results, the illustration numbers, name trim and case, and the same JSON twice.
3. **Markdown.** `renderMine` in the same file. Heading `## Your channel`, the fixed line, the channel title and id, then the three-column table. Below 5 long-form videos, the not-measured sentence and no verdict words. Test: the fixed line, the handle sentence, and a below-5 section with no verdict word.
4. **Command.** `src/breakdown-run.ts` parses `--mine` before any transcript or page read, refuses a live reference, refuses a duplicate real channel id, ignores the fallback `local`, calls `compareMine` with segments already on the file and no labels, and prints the section after next video ideas. `--json` and the saved file include `mine`. `--confirm` does not. `src/cli.ts` accepts the flag on `breakdown` only. The help still says `breakdown` is not the default. Test: the flag errors, the duplicate sentence, no channel id, no live fetch, and the old sentence removed.
5. **Verify.** `npm run typecheck`, `npm test`, `npm run build`, and `node dist/cli.js channel --from examples/channels/outliers-channel.json`.
