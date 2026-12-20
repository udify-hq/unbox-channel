# Spec: Phase 2 report quality

- Issues: [#232](https://github.com/udify-hq/unbox-channel/issues/232), [#233](https://github.com/udify-hq/unbox-channel/issues/233), [#234](https://github.com/udify-hq/unbox-channel/issues/234), [#235](https://github.com/udify-hq/unbox-channel/issues/235), [#236](https://github.com/udify-hq/unbox-channel/issues/236)
- PRD: R3, R4, R7, R8, principles 3 and 8
- Status: written for these issues. The maintainer asked for the full implementation in chat. Spec approval stays the maintainer's chat approval of the pull request head SHA.
- Builds on: [2026-12-19-hook-comparison.md](2026-12-19-hook-comparison.md), [2026-12-19-next-video-blueprint.md](2026-12-19-next-video-blueprint.md), [2026-12-19-channel-blueprint.md](2026-12-19-channel-blueprint.md), [2026-12-19-report-wording.md](2026-12-19-report-wording.md)

This change does not bump the version. Correlation, not cause. No model call. Fictional fixtures only.

## #232 Catchphrase filler filter

A repeated line is still the same 5-word sequence in at least two readable transcripts. Stopwords stay in the window. The printed line still names the 5-word match.

A window is left out when it is a filler or a truncated clause:

- It matches a listed filler, including `and if you want to`, `all the way to the`, and `at the edge of the`, and the Vietnamese fillers `và nếu bạn muốn` and `cho đến khi`.
- It starts with a dangling connector (`and`, `or`, `but`, `if`, `so`, `và`, `nếu`) or ends with a dangling boundary (`the`, `a`, `an`, `to`, `of`, `and`, `or`, `if`, `của`, `và`, `một`).
- Fewer than two of its tokens sit outside the existing stopword list.

A kept window with a hit whose start is below 30 seconds is listed before a window with no such hit. After that, the existing order stays: count, earliest start, video id, window key. Overlap collapse and the cap of 8 do not change.

Quiet: when the only repeated windows are filler, What not to copy prints no catchphrase line.

The chat summary still prints the first 3 what-not-to-copy lines. After the catchphrase order change, those 3 lines can all be catchphrases and hide a measured series name. The summary then appends each `series-` line that was not already in those 3. A series line already shown is not repeated. This belongs with #232 because the new catchphrase order is what can push the series line past the slice.

## #233 Storytelling opening marks

The six existing marks stay. Three marks are added, from the opening text only:

| Mark | Counted when |
|---|---|
| Scene | the opening contains `picture this`, `imagine`, `hãy tưởng tượng`, or `hãy hình dung`, or an opening sentence starts with `you're`, `you are`, or `bạn đang` |
| Setting | the opening names a 4-digit year, a month followed by a day or a year, `at dawn`, `at dusk`, `at midnight`, `at noon`, or `vào năm`. A bare month such as `may`, and a bare `in the` or `on the`, do not count |
| Tension | the opening contains `suddenly`, `until`, `but then`, `the night`, `đột nhiên`, or `cho đến khi`. A stakes phrase stays the stakes mark and is not also tension. `the night` can also match a phrase such as `the night shift`. The callout still names tension only when the top count and the bottom count differ |

The callout still names a mark only when the top count and the bottom count differ, as seen in N of M. When no mark differs, the existing quiet sentence stays. The Next Video Blueprint and the Channel Blueprint read the same mark list.

Quiet: openings that use the same marks on both sides print the no-difference sentence.

## #234 Videos under 7 days

Age is the snapshot read time minus the published date. The teardown does not read the clock. A video with no date, or a snapshot with no read time, is not treated as under 7 days.

The 7-day cut is Unbox's own. It stays provisional until calibration. It is separate from the existing 28-day early mark.

Bottom openings are chosen from videos that are not under 7 days. A video under 7 days can still sit in the top group when it ranks there. When fewer mature videos remain than the bottom group needs, the comparison is not measured. Markdown, HTML, and the chat summary print: `Too few videos older than 7 days remain to compare openings.` Vietnamese: `Chưa đủ video hơn 7 ngày để so mở đầu.`

The views-drop note uses the newest long-form videos that are not under 7 days. Videos under 7 days are left out. When that leaves fewer than 3 videos with views, the drop counts are not printed. The note says the newest videos under 7 days were left out and too few older videos remain. When 3 or more older newest videos remain, the existing drop rule runs on those videos. A remaining video under 28 days still gets the existing early sentence.

Quiet: a channel whose newest videos are all at least 7 days old keeps the current views-drop behaviour.

## #235 Channel-native drafts and launch slots

When a title frame was measured, all 3 draft titles fill that frame. The second and third drafts use other words from the idea's subject, or another number in a `[number]` slot. A subject word is used once. A leftover slot is left empty rather than filled by repeating the same word. A trailing preposition, article, connector, or punctuation left by that empty slot is removed, so a one-word topic does not print `Fixing lantern of`. A `[number]` slot is filled with a placeholder (`11`, `15`, `17` on the drafts, `21` on a launch working title). The note says that number is a placeholder, not a measured count. They do not fall back to `Why <subject>?` or `<subject>: what to check first`.

When no frame was measured, the drafts use the measured title trait and the subject. They still do not use those two generic templates.

A launch slot keeps the measured topic. It also carries a working title filled from the measured frame when one exists, otherwise from the topic. The printed line is the working title, then why that topic fits the measured pillar, with the existing count. A working title does not copy a public title already on the channel. The word `clone` is not used.

## #236 Prompt dedupe and the opening contradiction

Positioning still lists Channel DNA lines. Those lines are not prefixed with `Measured DNA:` or `DNA đã đo:`.

The Channel Blueprint prompt names a measured title pattern once. The positioning format line and the Channel DNA title-pattern line are not both copied into the prompt when they name the same pattern. The production-system title line stays on the report. The prompt does not repeat that same pattern a third time.

When the hook comparison was measured, the prompt does not say `Openings were not compared` or `Chưa so mở đầu`. If a mark is more common in the top openings, the production system still names that mark. If the comparison was measured and no mark differed, the production system says the openings were compared and no clear difference was found. The not-compared sentence stays only when the comparison was not measured.

## Where it appears

Markdown, HTML English and Vietnamese, the chat summary, MCP, and the Chrome extension. The extension uses the same HTML. `src/explain.ts` records the new catchphrase filter, the new opening marks, the 7-day cut, the draft-title rule, and the prompt rule.

## Misleading results this must not produce

- A filler window printed as a catchphrase.
- A storytelling opening scored as having no mark when a new mark matches.
- A video under 7 days placed in the bottom opening group.
- A views-drop warning driven only by videos under 7 days.
- A draft title or launch slot that copies a public title, or that uses `Why <subject>?` / `what to check first` when a frame was measured.
- A prompt that says openings were not compared after the comparison was measured.
- A claim that a mark, a title, or a launch slot causes views.
