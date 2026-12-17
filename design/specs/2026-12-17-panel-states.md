# Extension panel states, icon and partial-read warning

- Issue: [#168](https://github.com/udify-hq/unbox-channel/issues/168). Approved with [design/ux/PLAN.md](../ux/PLAN.md) on 2026-12-17 (sections 2.1, 2.2, 2.5, P0 items 1–3, the panel half of P1 item 7, and P2 items 12–13).
- The report HTML string stays the one the breakdown already writes. This spec does not change `src/report/`, `src/config.ts` or `src/explain.ts`.
- Product strings in the panel stay English. The extension UI does not use the organisation name.

## Icon

The toolbar, the action icon and the panel header use the same art.

- `action.default_icon` points at `icon-16.png` and `icon-32.png`.
- The cream square behind the tile is transparent, including the four corners.
- 16 and 32 are a hinted tile with three bars. 48 and 128 keep the approved art, with the outside background transparent.
- The panel header shows `icon-32.png` beside the title.

## Panel states

One primary button per state. The raw log is behind **Show details**. Motion is a short ease-out and is off when `prefers-reduced-motion` is set.

| State | What the creator sees |
|---|---|
| Idle | One promise line, the channel field, **Break down this channel**, and a time hint. A channel taken from the open tab says **Filled in from the open tab**. The watch-history sentence sits behind **Why?**. |
| Running | One card: the step name, a progress bar, four steps (channel, upload history, captions, preview frames), **About 1 minute left. You can keep browsing.**, **Cancel**, and **Show details**. The card is visible as soon as the run starts. |
| Done | The log collapses. A one-line summary stays, with **Show details**. The report fills the panel. **See full report** opens it. **.md** and **.json** sit under **Download**. |
| Error | A plain sentence and **Try again**. `Failed to fetch` and other network failures say `YouTube didn't answer. Check your connection and try again.` The raw text is under **Show details**. |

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

- A build test checks `action.default_icon`, the four sizes, and transparent corners.
- A panel test drives idle, running, done, error and the partial banner with a stub, and Clear data does not run until it is confirmed.
- A fetch test refuses the uploads page and checks the flag without changing the note.
- The example CLI report HTML is unchanged apart from the progress count fix, which is stderr, not the HTML file.
