# Plain-language copy and a full Vietnamese report

Status: approved with the UX plan on 2026-12-17 (plan commit `f907e1f`).

> **Note, 2026-12-19 (#201).** The maintainer approved printing the 5-word match on each catchphrase line. The count-only row below is the record of the 2026-12-17 wording and is no longer the printed line.
>
> **Note, 2026-12-19 (#202).** The maintainer approved the reverse-engineering layout. The column titles What works here, What to avoid copying, and Try next are the record of the 2026-12-17 wording. The current titles are What drives views, Channel playbook, and Next video ideas. See [2026-12-19-reverse-engineering-report.md](2026-12-19-reverse-engineering-report.md).
Issue: #169. Plan: `design/ux/PLAN.md` sections 2.3, 2.4, P0 item 4, P1 items 6–9, and the copy glossary.
Headline sentences (glossary rows 1–2, P1 item 5) stay in `src/report/headline.ts` for #170. This change does not edit that file, `extension/*`, or `src/config.ts`.

## What changes

The HTML report speaks in plain sentences. A figure card shows a computed number. An empty column says what to do next. The Vietnamese block does not paste an English sentence when a translation is missing.

| Before | After (English) | After (Vietnamese) |
|---|---|---|
| `8 of 13 gaps are 1 days` | `8 of the last 13 uploads came a day apart` | `8 trên 13 lần đăng gần nhất cách nhau 1 ngày` |
| `Daily uploads since 2026-10.` | `Posts almost every day (since Oct 2026).` | `Đăng gần như mỗi ngày (từ 10/2026).` |
| two cards, both "Not measured / usual level not measured" | a computed card instead: uploads a month, typical length, most viewed video, or captions read | the same number, in Vietnamese |
| `Nothing found that would make your channel look like this one…` | `Nothing here you'd need to avoid.` | `Không có gì bạn cần tránh giống.` |
| `No step to take in this version.` | `Come back when the channel has more videos.` | `Quay lại khi kênh có thêm video.` |
| Keep / Change / Do this next | What works here / What to avoid copying / Try next | Điều đang hiệu quả / Điều nên tránh bắt chước / Thử tiếp |
| `No idea with enough evidence. Not measured: Not measured: … --more 10` | CLI keeps the evidence hint. The extension surface says `Not enough to suggest a topic yet. Compare 2–4 channels in this niche to find what they share.` | `Chưa đủ dữ liệu để gợi ý chủ đề. Hãy so 2–4 kênh cùng chủ đề để thấy điểm chung.` |
| `Titles address the viewer ("you") and in 2 of 5 most viewed … · recurrence medium (provisional)` | `Titles talk to the viewer as "you" (N of M)` | `Tiêu đề nói thẳng với người xem ("you"), N trên M` |
| `seen in N of M videos · recurrence low (provisional)` on a keep flag | `in N of the M videos we read` | `có ở N trên M video đã đọc` |
| a five-token window printed in quotes | the count only: `Said word for word in N videos. If your channel copies this, it will look like this line.` The window stays out of the report. | the same count, in Vietnamese |
| `20 needed.` plus another period | one period | one period |
| `Unbox estimate · not YouTube data` several times on the first screen | `Our estimate, not YouTube's numbers.` once, near the cards | `Ước tính của Unbox, không phải số của YouTube.` once |
| English cadence markdown under Nhịp đăng | (English block unchanged as the Markdown evidence) | Vietnamese prose from the cadence counts |

`renderHtml` takes `surface?: "cli" | "extension"`. Omitted, `orgLinks === false` is the extension surface, so the extension path already in `breakdown-run.ts` hides CLI and agent hints without this change editing `extension/*`. The CLI default stays the CLI surface.

On the extension surface the report omits `--more`, `unbox` commands, "What thumbnails show", and agent unlocks. The CLI still prints them.

The Not measured list moves under "About these numbers" and does not print a "Nothing for you to do" action. A date gap says "Needs about 20 videos with a date." The calibration line says "The 3× breakout line may be tuned later."

"No clear inflection." is not shown when none was found.

The line object still stores `provisional: true` while calibration is open. The sentence does not print the word. The chart file `src/report/timeline-svg.ts` and the headline file are outside this issue. The Vietnamese sheet drops a mark only when ` (provisional)` ends a text node, so a title that uses the word in the middle stays.

## What it must not do

- No change to how a number is computed, and no new threshold.
- No edit to `src/report/headline.ts`, `src/config.ts`, `src/explain.ts`, or `extension/*`.
- No organisation name in report strings this change adds.
- Fixtures stay fictional.
- Product names (YouTube, Unbox) and video titles stay as published.

## Tests

`test/plain-copy.test.ts` on fictional snapshots:

- one-day gaps say "a day apart", not "1 days"
- a card never contains the words "Not measured"
- the not-measured list has no doubled prefix and no double period
- column titles and the empty sentences match the glossary
- `surface: "extension"` hides `--more` and agent hints; the CLI surface keeps the hint
- the Vietnamese block contains none of: `Not measured`, `provisional`, `Titles`, `Up to`, `needed`
