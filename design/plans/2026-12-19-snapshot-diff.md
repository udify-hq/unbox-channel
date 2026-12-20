# Plan: What changed since last run

Spec: [design/specs/2026-12-19-snapshot-diff.md](../specs/2026-12-19-snapshot-diff.md). Issue #218.

1. First run stays quiet. Fixture: a fictional channel snapshot and an empty cache. Test: Markdown, JSON, and HTML have no change section, and the cache then holds one compact snapshot. File: `test/snapshot-diff.test.ts`, then `src/signals/snapshot-diff.ts`.
2. Second run with changes. Fixture: the same channel id, with a new video, a view gain, a higher median, and a title or topic pattern that was not listed before. Test: the heading names the previous date, and each changed group is printed. A second run of the unchanged snapshot prints only the no-changes sentence.
3. Surfaces. Test: Markdown, JSON, HTML in English and Vietnamese, MCP `teardown_channel`, and the extension cache key `cache:snapshots:<id>`. A raw channel id is not in the printed heading.
4. Docs and explain. Update `src/explain.ts`, PRD, README, the Vietnamese README, ROADMAP, and the reference.
