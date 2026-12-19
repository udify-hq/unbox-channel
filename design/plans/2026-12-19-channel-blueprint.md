# Plan: Build Your Channel Blueprint

Spec: [design/specs/2026-12-19-channel-blueprint.md](../specs/2026-12-19-channel-blueprint.md). Issue #213.

1. Positioning. Fixture: a fictional channel with a repeated title frame and recurring viewer friction, questions, and requests. Test: the niche names the topic keywords, the edge names a viewer gap with its comment count, and a fixture with no comments prints the fallback and names no gap. File: `test/channel-blueprint.test.ts`, then `src/signals/channel-blueprint.ts`.
2. Production system. Same full fixture, plus a fixture with no transcripts, no thumbnails, and no length. Test: the full fixture names the title pattern, the opening mark, the length clocks, and the cadence. The thin fixture omits those parts and invents no number.
3. Launch sequence. Full fixture and a 4-video fixture. Test: the full sequence has at most 10 slots, each with a why, and no slot equals a public title. The small fixture prints fewer slots and invents none.
4. Prompt and quiet case. Test: the prompt asks for positioning, naming ideas, the launch calendar, title templates, hook rules, thumbnail rules, and visual style, and it does not contain a Tab 1 draft title. A breakdown with no measured channel fact for the plan prints no Tab 2.
5. Surfaces. Test: English and Vietnamese HTML and extension HTML have `<details open>`, Tab 2, and the copy control. Markdown, the chat summary, and the breakdown JSON include the plan. The #210 test that forbade Tab 2 is updated.
6. Docs and explain. Update `src/explain.ts`, PRD, README, ROADMAP, and the reference.
