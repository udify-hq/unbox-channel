# Extension panel: recent reports

- Status: approved by the maintainer in the project chat on 2026-12-21.
- Issue: #252.
- From: the UX review of 0.5.3, approved by the maintainer in the project chat on 2026-12-21 (item 6).
- PRD: R12 (Chrome extension). No requirement changes: reports stay on the machine, nothing is uploaded, no new permission.

## What was seen

The panel keeps one report (`savedReport`). A run on a second channel replaces the first, so going back to a channel means a new run (about a minute, and more YouTube reads).

## Behaviour

- The panel keeps up to 10 reports, one per channel, newest first, in `chrome.storage.local` under `recentReports`. Each entry is what `savedReport` holds today (html, markdown, json, channel, summary, log) plus `channelId`, `title` and `savedAt`.
- A new run of a channel already in the list replaces that entry and moves it to the top. An 11th channel drops the oldest entry. If a write fails because storage is full, the oldest entries are dropped one by one until it fits; nothing else is removed.
- Idle state: under the Channel field, "Recent" / "Gần đây" lists the entries: channel name, read date, and "Open". Open shows that report in the panel exactly as a finished run does (done state, partial banner when it applies), without reading YouTube.
- Each entry has a remove control. Clear data still empties everything, the list included.
- The existing `savedReport` is moved into the list on first load, so the last report is not lost on update.
- The engine's "what changed since your last run" already compares with the previous local snapshot; the panel shows it when the engine returns it. This spec adds no comparison of its own.

## Tests (fictional channels)

- Three runs on three fictional channels give three entries, newest first; a second run of the first channel moves it to the top and keeps three.
- An 11th channel drops the oldest.
- Open on an entry shows its summary and HTML and makes no fetch.
- Remove deletes only that entry; Clear data empties the list.
- A stored `savedReport` from an older version appears as the first entry.

## Must not

- Add a permission (no `unlimitedStorage`), a sync to the cloud, or a background run.
- Keep transcripts, frames or comments in the list: an entry holds only the report files that `savedReport` holds today.
