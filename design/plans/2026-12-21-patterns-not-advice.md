# Plan: part A, patterns without advice

Spec: [design/specs/2026-12-21-patterns-summary-script-structure.md](../specs/2026-12-21-patterns-summary-script-structure.md), part A. Fixtures: the fictional "Deep Water Notes" channel in `test/report-clarity.test.ts` and the fictional kettle tapes in `test/next-video-ideas.test.ts`.

1. **No policy tag in printed lines.** Test: `printed pattern lines carry no policy tag, and the JSON keeps it` (report-clarity). Files: `src/signals/breakdown.ts` (renderLine), `src/report/chat.ts`.
2. **Ideas are not withheld by pattern or signature lines; `standApart` is empty.** Test: `5. a pattern line or a signature does not withhold the idea` and the three-kinds test (next-video-ideas), `an idea is not withheld…` (report-clarity). File: `src/signals/next-video-ideas.ts`.
3. **Descriptive wording.** "Pattern in the stronger videos: …" replaces "Direction: …" (EN and VI); "Top openings … in the first 30 seconds, seen in N of M" replaces "In the first 30 seconds, …"; "Usual length", "Thumbnail patterns", "Visual style" replace "Target length", "Thumbnail rules", "Visual direction". Test: `next video lines describe a pattern and do not instruct`. Files: `next-video-ideas.ts`, `next-video-blueprint.ts`, `channel-blueprint.ts`, `src/report/html.ts`.
4. **Docs.** `src/explain.ts` (breakdown, next-video-ideas, next-video-blueprint) and `docs/PRD.md` (G4, principle 7, R3, R7) amended.

Parts B and C get their own plans.
