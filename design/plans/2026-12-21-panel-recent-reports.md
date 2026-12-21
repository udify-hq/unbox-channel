# Plan: extension panel recent reports

Spec: [design/specs/2026-12-21-panel-recent-reports.md](../specs/2026-12-21-panel-recent-reports.md). Issue #252.

1. **List rules** (`extension/recent-reports.ts`, new). `addRecent` puts a channel first, replaces its old entry, keeps 10. `removeRecent` drops one channel. `readRecent` reads `recentReports` and moves an older `savedReport` in as the first entry. Test: `test/extension-recent-reports.test.ts` on fictional channels.
2. **Storage full.** `writeRecent` drops the oldest entry and tries again when `storage.local.set` fails. Test: a fake storage that refuses until the list has 2 entries.
3. **Panel.** A finished run adds its report to the list. The idle state lists entries ("Recent" / "Gần đây") with Open and Remove. Open shows the report with no fetch. Test: `test/extension-panel-recent.test.ts` with a fake document and a fetch that fails the test if called.
4. **Clear data** still empties everything, the list included (no change in `clearExtensionData`). Covered by the existing clear test plus a list check.
