# Few-video mode and headlines that lead with a finding

Status: approved with the UX plan on 2026-12-17 (plan commit `f907e1f`).
Issue: #170. Plan: `design/ux/PLAN.md` section 2.5, P1 item 5, P2 item 10, and glossary rows 1–2.
P2 item 11 (evidence as HTML tables) is not in the issue body. This change does not do it.

## What is measured

The headline is still one sentence chosen by code, from fixed templates. The order is:

1. A breakout finding: an inflection (H2), then a trait more common among top videos (H3).
2. A title frame that meets the existing change-line share (H5).
3. A breakout count, when the usual level was measured (H6).
4. A small-channel takeaway, when the usual level was not measured and a rhythm or a top-vs-median figure exists (H8).
5. Otherwise a plain sentence that there are not enough long-form videos to compare views yet (H7). The failure reason stays under "About these numbers". It is not the headline.

Printed headline sentences do not include the word "provisional". The stored `provisional: true` on the config is unchanged. The note stays in "About these numbers".

| Case | English | Vietnamese |
|---|---|---|
| Usual level measured, no inflection, no reported trait, no title frame, and at least one video at 3× | `4 of 52 videos got 3× or more this channel's normal views. They share no title trait we can see yet.` | `4 trên 52 video có lượt xem gấp 3 lần trở lên so với mức thường của kênh. Chưa thấy điểm chung ở tiêu đề.` |
| Same, and the count is 0 | `None of the 40 videos got 3× this channel's normal views. They share no title trait we can see yet.` | `Không video nào trong 40 video có lượt xem gấp 3 lần mức thường của kênh. Chưa thấy điểm chung ở tiêu đề.` |
| Usual level not measured, and a rhythm or a top-vs-median figure exists | The median gap, then the top-vs-median sentence when that figure exists. | The same two facts, in Vietnamese. |
| Usual level not measured, and something else can be said (length, a title form, a frame) | `Not enough long-form videos to compare views yet. Here's what we can already tell.` | `Kênh còn ít video để so lượt xem. Đây là những gì đã thấy được.` |
| Usual level not measured, and nothing above can be said | `Not enough long-form videos to compare views yet.` | `Kênh còn ít video để so lượt xem.` |

H2 and H3 keep their current facts and drop the printed " (provisional)".

## Few-video section

The mode is on when `usualLevel.measured` is false. That is the existing gate: fewer than `USUAL_LEVEL.minEligible` eligible videos (20), or no date to apply the age rule. A partial read keeps only the public feed, which is under that line, so the same gate covers it. `FEW_VIDEO.minEligible` in `src/config.ts` is that same 20.

When the mode is on, the HTML report adds a section "What we can already tell" / "Những gì đã thấy được" after the headline. A bullet is included only when the number exists:

- Upload rhythm, from the cadence part already computed: the median gap in days, uploads a month when the span is long enough, and the busiest weekday when it meets `REPORT.weekdayShare`. A count of 1 takes the singular in English (`1 day`, `1 upload`, `1 video`, `1 title`, `1 minute`). A gap that rounds to 0 is "under 1 day". Vietnamese does not pluralise the noun: `1 ngày`, `7 ngày`, and a gap under a day is `chưa đầy 1 ngày`.
- The most-viewed long-form video against the median views of the other long-form videos that have a public view count. This is the one new stat. It needs at least two such videos. It is views divided by that median. It is labelled with the estimate sentence the report already prints once. It is not a usual-level ratio and it does not predict views.
- A title form, and a title frame, from the title-form part already computed.
- Typical length, from the median duration already on the teardown.

Transcript keep lines stay in What works here. This section does not copy them.

## Evidence

The new stat is computed in code from the snapshot's public view counts. The headline says how many videos are in the count ("4 of 52", "the other" videos behind the median). No cause is claimed.

## What it must not do

- No "No clear pattern" as the HTML headline.
- No printed "provisional" on a headline.
- No viral score, and no prediction of views or revenue.
- No change to the usual-level ratio, the outperformer threshold, or the cadence formula.
- No evidence tables (P2 item 11).
- No edit to README.md, ROADMAP.md, or docs/PRD.md in this change. Those docs are a separate pull request.
- Markdown, the chat summary, and `explain` outside the `report` entry stay as they are. The `report` entry in `src/explain.ts` describes the new order and the new stat.

## Files

`src/report/headline.ts`, `src/report/build.ts`, `src/report/html.ts`, `src/config.ts`, `src/explain.ts`. Tests on fictional fixtures in `test/few-video-headlines.test.ts`, plus the headline assertions already in `test/report.test.ts`.
