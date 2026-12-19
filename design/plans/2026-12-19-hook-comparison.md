# Plan: Top vs bottom opening hooks

Spec: `design/specs/2026-12-19-hook-comparison.md`

1. Rank readable openings and stay quiet below 2. Fixture: a fictional 8-video channel with transcripts, a 4-video channel, and a channel with one transcript. Test: `test/hook-comparison.test.ts`. Files: `src/signals/hook-comparison.ts`, `src/teardown.ts`.
2. Quote the cleaned opening and count the structural marks. Same fixture, with a question opening on the top videos and a greeting on the bottom videos. Same test file. Files: `src/signals/hook-comparison.ts`.
3. Print the section in Markdown, HTML English and Vietnamese, the chat summary, and the extension surface. Same test file. Files: `src/teardown.ts`, `src/report/html.ts`, `src/report/chat.ts`, `src/breakdown-run.ts`.
4. Attach breakdown transcripts in memory, store `hookComparison` on the teardown and the breakdown JSON, and update `explain`, README, ROADMAP, PRD, and the Vietnamese README.
