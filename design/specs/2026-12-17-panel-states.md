# Extension panel states, icon and partial-read warning

- Issue: [#168](https://github.com/udify-hq/unbox-channel/issues/168). Approved with [design/ux/PLAN.md](../ux/PLAN.md) on 2026-12-17 (sections 2.1, 2.2, 2.5, P0 items 1–3, the panel half of P1 item 7, and P2 items 12–13).
- The report HTML string stays the one the breakdown already writes. This spec does not change `src/report/`, `src/config.ts` or `src/explain.ts`.
- Product strings in the panel stay English. The extension UI does not use the organisation name.

## Icon

The toolbar, the action icon and the panel header use concept B: a cream tile, two short navy bars, and one tall gold breakout bar with a sparkle. Every size uses that art.

- `icons` points at `icon-16.png`, `icon-32.png`, `icon-48.png` and `icon-128.png`. `action.default_icon` points at the 16 and 32 files. The build copies them from `design/store/`.
- `design/store/icon.svg` is the master. `design/store/icon-16.svg` is the hand-tuned 16 px drawing. The 16 px PNG is that drawing, not a render of the master.
- The four corners stay transparent. The cream tile is the light shape on a dark toolbar.
- The panel header shows `icon-32.png` beside the title.

## Panel states

One primary button per state. The raw log is behind **Show details**. Motion is a short ease-out and is off when `prefers-reduced-motion` is set.

| State | What the creator sees |
|---|---|
| Idle | One promise line, the channel field, **Break down this channel**, and a time hint. A channel taken from the open tab says **Filled in from the open tab**. The watch-history sentence sits behind **Why?**. |
| Running | The form is collapsed. One card: the step name, one progress bar that never moves backwards, four steps that only move forward, **About 1 minute left. You can keep browsing.** once, and **Cancel** and **Show details** as text links. A finished step shows ✓. The card is visible as soon as the run starts. |
| Done | The form stays collapsed. A one-line summary stays (`✓ @channel · N videos · M min`) with **New breakdown**. That line is saved with the report, and the channel field keeps its value. **Show details** opens the saved log, and stays hidden when there is no log. The report fills the panel. Its document is installed after the frame is on screen, so the headline paints without reopening the panel. **See full report** opens it. **.md** and **.json** sit in a floating **Download** menu. |
| Error | A plain sentence and **Try again** come first. **Show details** sits under them, and the raw text opens under that link. `Failed to fetch` and other network failures say `YouTube didn't answer. Check your connection and try again.` |

**Cancel** stops the run the same way Clear data makes it stale. **Clear data** asks first: `Clear the saved report and cached reads on this machine?`

Progress lines the engine already prints are mapped, not replaced, for the step name:

| Engine line | Step label |
|---|---|
| `Read video N of M` | Reading the channel |
| `Reading the upload history` | Reading upload history |
| `Read transcript N of M` | Reading captions · N of M |
| `Read preview frames N of M` | Reading preview frames · N of M |

The extension does not add a second transcript line. After a transcript is read, "About N transcript reads left" counts the reads still to do, so the last one says 0.

## Partial read

When the uploads list cannot be read, `fetchChannel` keeps the existing note and `uploadHistoryWasPartial` is true. The note text in the report does not change. The panel looks for the shared sentence `UPLOAD_HISTORY_UNREAD` in that report, including when a saved report is opened again. It shows: `Only the 15 newest videos could be read. YouTube didn't return the full list.` and **Try again**. Fifteen is the public feed size this reader already uses. **Cancel** makes the run stale: the next page is not requested, later transcript reads stop, and the result is not saved. A request already in flight finishes.

## Tests

- A build test checks that every `icons` and `action.default_icon` path exists, that each PNG is its named size with transparent corners, and that the gold breakout bar is in the art.
- A panel test drives idle, running, done, error and the partial banner with a stub, and Clear data does not run until it is confirmed.
- A fetch test refuses the uploads page and checks the flag without changing the note.
- The example CLI report HTML is unchanged apart from the progress count fix, which is stderr, not the HTML file.
