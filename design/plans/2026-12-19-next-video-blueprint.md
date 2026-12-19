# Plan: Next Video Blueprint

Spec: [design/specs/2026-12-19-next-video-blueprint.md](../specs/2026-12-19-next-video-blueprint.md). Issue #210.

1. Three draft titles. Fixture: a fictional channel whose titles share one frame, plus one topic idea. Test: each idea has 3 distinct drafts, none equal to a public title, and the note names the frame and its count. File: `test/next-video-blueprint.test.ts`, then `src/signals/next-video-blueprint.ts`.
2. Opening and length. Same fixture with readable openings, and a second fixture with no transcripts and no length distribution. Test: the first names the top opening mark and the sweet-spot clocks; the second omits both and invents no count.
3. Prompt pack. Fixture with measured thumbnails, a visual keep line, and a viewer question. Test: the four prompts include those measured facts, and a fixture without thumbnails omits brightness.
4. Quiet case. No ideas. Test: no draft title and no blueprint heading.
5. Surfaces. Test: English and Vietnamese HTML and extension HTML have `<details open>`, Tab 1, Copy controls, and the clipboard fallback script. Markdown and the chat summary include the blueprint. Breakdown JSON stores `nextVideoBlueprint`.
6. Docs and explain. Update `src/explain.ts`, PRD, README, ROADMAP, and the reference. Existing tests that require the old "directions, not titles" sentence are updated to the amended R7 wording.
