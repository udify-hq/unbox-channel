# Plan: Opportunity Gaps

Spec: [design/specs/2026-12-19-opportunity-gaps.md](../specs/2026-12-19-opportunity-gaps.md). Issue #211.

1. Topic rows. Fixture: a fictional target whose titles never use a peer's high-performing topic keywords, and a peer with that topic group. Test: the row names the keywords, the peer's display name, and "seen in N of M". A target that already uses those keywords adds no topic row. File: `test/opportunity-gaps.test.ts`, then `src/signals/opportunity-gaps.ts`.
2. Length and cadence rows. Fixture: a peer with outperformers whose median length and cadence wording differ from the target. Test: the row prints both clocks, or both cadence wordings. Matching length or matching cadence wording adds no row of that kind.
3. Title-angle rows and the quiet case. Fixture: a peer whose top videos use a title trait the target rarely uses. Test: the row names the trait and "seen in N of M". Two channels with the same measured topics, lengths, cadence, and title angles print the quiet sentence and no table. One channel adds no section.
4. Surfaces. Test: Markdown, JSON, and MCP `teardown_channel` include the same rows. The combined HTML file has `<details open>`, English and Vietnamese, and no raw channel id in the visible labels. One-channel HTML is unchanged.
5. Docs and explain. Update `src/explain.ts`, PRD, README, the Vietnamese README, ROADMAP, and the reference.
