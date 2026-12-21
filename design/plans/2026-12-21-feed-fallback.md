# Plan: feed fallback

Spec: [design/specs/2026-12-21-feed-fallback.md](../specs/2026-12-21-feed-fallback.md).

1. Feed 503, stand-in fetcher, history unset: `fetchChannel` returns the channel title from the channel page, the uploads list, source `public-pages`, and the note. Test: `test/feed-fallback.test.ts`. Files: `src/ingest/youtube.ts`, `src/ingest/upload-note.ts`.
2. Quiet case: feed 200 reads no channel page and adds no note. Same test file.
3. Feed 503 and playlist 503: the run stops with the feed sentence. `history: false`: same. Same test file.
4. Vietnamese line for the note. Test in the same file through `limitLineVi`. File: `src/report/limits-vi.ts`.
5. Extension: a panel run with the feed at 503 still writes a report. Test: `test/extension-panel-read.test.ts`.
6. Verify: typecheck, tests, build, the example CLI, the extension build and load test.
