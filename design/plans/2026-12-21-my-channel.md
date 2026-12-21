# Plan: My channel in the extension, Your channel in the HTML report (#253)

Spec: [design/specs/2026-12-21-extension-compare-mine-video.md](../specs/2026-12-21-extension-compare-mine-video.md), My channel, amended 2026-12-21. PRD R9 amended the same day.

1. **Engine.** `runBreakdownCommand` takes `mineRef` (read live after the reference, without comments or frames, said first as "Also reading your channel …") and `mineSnapshot`. A failed read prints one line and the run goes on without it; the same channel as the reference is left out. Test: `test/report-mine-html.test.ts` (fictional `outliers-channel.json` and an invented channel).
2. **HTML.** `src/report/mine-html.ts` draws Your channel / Kênh của bạn from `MineComparison` only: measured rows in a table, the not-measured rows named in one line, the below-5 sentence in both languages. Test: the same file, English and Vietnamese, no English verdicts in the Vietnamese block.
3. **Extension.** Options > My channel (stored as `myChannel`, cleared by Clear data), in the panel's language; the panel passes it as `mine`; the step line names the extra read. Test: `test/extension-my-channel.test.ts`.
4. **Docs.** PRD R9 and `docs/reference.md`.
