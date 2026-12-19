# Plan: small and new channels

Spec: `design/specs/2026-12-19-small-channel-thresholds.md`

1. Tier and badge. Fixture channels with 1, 5, 12, and 24 long-form videos. Test: `test/adaptive-thresholds.test.ts`. Files: `src/config.ts`, `src/signals/channel-tier.ts`.
2. Ultra-new per-video lines and 3 ideas, with comparative parts quiet. Same test file. Files: `src/teardown.ts`, `src/report/build.ts`, `src/signals/next-video-ideas.ts`.
3. Early tier: young videos stay in, tagged early views, ratio against the median of the others, floors of 3. Same test file. Files: `src/signals/usual-level.ts`, `src/signals/breakdown.ts`, `src/signals/visual-style.ts`.
4. Small tier: smaller window, top versus rest at 2 and 5, badge `Small sample`. Same test file. Files: `src/signals/usual-level.ts`, `src/signals/top-vs-rest.ts`, `src/teardown.ts`.
5. Established tier stays quiet on the new badge, and a young video stays out. Same test file.
6. Badge on Markdown, HTML English and Vietnamese, chat summary, and the extension surface. Same test file. Files: `src/teardown.ts`, `src/report/html.ts`, `src/report/chat.ts`.
7. `explain`, README, ROADMAP, PRD, and the Vietnamese README.
