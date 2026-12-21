# Plan: compare channels and one video in the extension

Spec: [2026-12-21-extension-compare-mine-video.md](../specs/2026-12-21-extension-compare-mine-video.md) (approved). Issue #253.
This plan covers Compare and One video. My channel follows in its own pull request, after the report's "In short" block lands, because it changes `src/report/html.ts`.

| Step | Behaviour | Fictional fixture | Test | Files |
|---|---|---|---|---|
| 1 | The `channel` command takes the caller's read options (page reader, key, progress) | two stand-in feeds | `test/channel-run-read-options.test.ts` | `src/channel-run.ts` |
| 2 | The engine's Markdown is drawn as HTML with every other character escaped, https links only | inline Markdown | `test/markdown-html.test.ts` | `src/report/markdown-html.ts` |
| 3 | Compare 2 to 5 channels: one page, side-by-side table first, each teardown closed; fewer than 2 is refused | "Fictional Harbour", "Fictional Orchard" feeds | `test/extension-compare.test.ts` | `extension/compare.ts` |
| 4 | Panel: "Compare with another channel" in the done state, the open report's channel first; not added to Recent; no .json download | stand-in compare | `test/extension-panel-compare.test.ts` | `extension/panel.ts`, `panel.html`, `panel-i18n.ts`, `full-report.ts` |
| 5 | One video: the same Markdown as `video` for the same transcript, drawn as one page | fictional video `fict0000001` | `test/extension-video.test.ts` | `extension/video.ts`, `extension/run.ts`, `extension/channel-ref.ts` |
| 6 | Panel: "Break down this video" only on a watch page | stand-in tab URLs | `test/extension-panel-compare.test.ts` | `extension/panel.ts`, `panel.html` |
