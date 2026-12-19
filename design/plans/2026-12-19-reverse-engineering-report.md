# Plan: reverse-engineering report and next video ideas

Spec: [design/specs/2026-12-19-reverse-engineering-report.md](../specs/2026-12-19-reverse-engineering-report.md). Issue: #202.

Each step is proved in `test/reverse-engineering-report.test.ts` on a fictional fixture. No live YouTube read. No version bump.

1. **Three HTML blocks, both languages.** Fixture: a 12-video fictional snapshot rendered with a breakdown that has a keep line and a catchphrase. Test: English shows What drives views, Channel playbook, and Next video ideas; Vietnamese shows Công thức kéo view, Khuôn mẫu & dấu ấn kênh, and Ý tưởng video tiếp theo; the footer note is present; copy-policing phrases and internal ids are absent. Files: `src/report/html.ts`, `src/report/wording.ts`, `src/report/build.ts`.
2. **Open details.** Same HTML file, plus `extension/panel.html`. Test: every `<details` tag includes `open`, and the panel Download menu is `<details id="download" open>`. Files: `src/report/html.ts`, `extension/panel.html`.
3. **Markdown summary and blocks.** Fixture: `runBreakdownCommand` on the same snapshot with local transcripts. Test: `## Summary` has 3 to 5 bullets before `# Channel teardown`; `## Your next video` sits before `## What drives views`; Channel playbook and Next video ideas follow; `--confirm` prints the summary and does not print Your next video. Files: `src/breakdown-run.ts`, `src/report/headline.ts`, `src/signals/breakdown.ts`.
4. **Code-written direction, hidden ids, at most 3 bullets.** Same run, plus a crowded catchphrase breakdown. Test: no `### keep:` heading, no agent placeholder, no `Stand apart`, and each idea has at most 3 supporting bullets. File: `src/signals/next-video-ideas.ts`.
5. **Chat, card, quiet case, stored catchphrase.** Tests: chat and card use the new block names; a 3-video channel stays quiet; a catchphrase is still stored and printed in the playbook. Files: `src/report/chat.ts`, `src/report/card.ts`, `src/signals/breakdown.ts`.
6. **Docs and explain.** `src/explain.ts`, `docs/PRD.md`, `README.md`, `ROADMAP.md`, `docs/reference.md`.
7. **Verify.** `npm run typecheck`, `npm test`, `npm run build`, `npm run build:extension`, and `node dist/cli.js channel --from examples/channels/outliers-channel.json`.
