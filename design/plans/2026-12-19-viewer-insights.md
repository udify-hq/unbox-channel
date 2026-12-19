# Plan: Viewer Insights

Spec: `design/specs/2026-12-19-viewer-insights.md`

1. Four groups and the quiet sentences. Fixture: fictional comments built in memory. Test: `test/viewer-insights.test.ts`. Files: `src/config.ts`, `src/signals/comment-themes.ts`.
2. A 5-video channel is measured, and comments-off stays quiet. Same test file. Files: `src/teardown.ts`, `src/channel-run.ts`.
3. Redaction, Markdown, HTML English and Vietnamese, chat summary, extension surface. Same test file. Files: `src/teardown.ts`, `src/report/html.ts`, `src/report/chat.ts`.
4. A recurring question becomes the first next-video idea. Same test file. File: `src/signals/next-video-ideas.ts`.
5. `explain`, README, ROADMAP, PRD, and the Vietnamese README. Update the printed heading in `test/comment-themes.test.ts`.
