# Plan: part C, Script structure

Spec: [design/specs/2026-12-21-patterns-summary-script-structure.md](../specs/2026-12-21-patterns-summary-script-structure.md), part C. Fixture: the fictional "Lamp Fix Lab" channel in `test/script-structure.test.ts` (countdown lists, continuous stories, description chapters).

1. **Per-video measures.** `src/signals/script-structure.ts`, floors in `SCRIPT_STRUCTURE` (`src/config.ts`). Test: a countdown list is measured….
2. **Top vs bottom, named only where they differ.** Test: the top and bottom videos are compared….
3. **Description chapters.** Test: description chapters give the sections….
4. **Floor of 3 readable transcripts.** Test: fewer than 3 readable transcripts…. A run with none leaves the section out (Channel DNA small-channel test stays green).
5. **Placement and prompt.** `src/teardown.ts` (field and Markdown), `src/report/html.ts` (section after Opening hooks), `src/signals/next-video-blueprint.ts` (script prompt). Test: the section shows in Markdown and HTML….
6. **Docs.** `src/explain.ts` (new `script-structure` entry), `docs/PRD.md`.
