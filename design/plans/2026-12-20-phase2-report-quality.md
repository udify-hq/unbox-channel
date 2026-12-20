# Plan: Phase 2 report quality

Spec: `design/specs/2026-12-20-phase2-report-quality.md`

1. Filter filler catchphrases and prefer 0–30s openings. Fixture: two fictional transcripts that share `blue kettle whistles at noon`, and two that share only `and if you want to`. Test: `test/phase2-report-quality.test.ts`. Files: `src/signals/breakdown.ts`, `src/explain.ts`.
2. Add scene, setting, and tension marks, and keep the callout quiet when both sides match. Fixture: a fictional 8-video channel whose top openings say `Picture this` and whose bottom openings greet the viewer, plus a channel whose openings all greet. Same test file. Files: `src/signals/hook-comparison.ts`, `src/signals/next-video-blueprint.ts`, `src/signals/channel-blueprint.ts`, `src/explain.ts`.
3. Leave videos under 7 days out of the bottom opening group and the views-drop note, and print the too-few sentence. Fixture: a fictional channel with mature videos and with newest videos 2 days old. Same test file. Files: `src/config.ts`, `src/signals/hook-comparison.ts`, `src/signals/channel-dna.ts`, `src/report/html.ts`, `src/explain.ts`.
4. Fill measured title frames for all 3 drafts, and print a working title on each launch slot. Fixture: a fictional channel whose titles share `Fixing the […]`. Same test file. Files: `src/signals/next-video-blueprint.ts`, `src/signals/channel-blueprint.ts`, `src/report/html.ts`.
5. Drop the DNA prefix, name a title pattern once in the channel prompt, and stop saying openings were not compared after a measured comparison. Same fictional blueprint channel, including a case where openings match. Same test file. Files: `src/signals/channel-blueprint.ts`.
6. Update README, ROADMAP, PRD, and `docs/reference.md`. Run typecheck, tests, build, the example CLI, and the extension build.
