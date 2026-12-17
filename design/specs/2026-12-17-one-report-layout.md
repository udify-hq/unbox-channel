# One report layout

Status: approved by Nhu in chat on 2026-12-17.
Issue: #178.
Extends `design/specs/2026-12-17-few-video-headlines.md`. That spec's headline order stays.

## What changes

The HTML report uses one layout for every channel. The section "What we can already tell" / "Những gì đã thấy được" sits after the headline and before the key figures, for every channel, not only when the usual level was not measured.

A bullet is included only when that number exists:

- Upload rhythm, from the cadence part already computed: the median gap in days, uploads a month when the span is long enough, and the busiest weekday when it meets `REPORT.weekdayShare`.
- The most-viewed long-form video against the median views of the other long-form videos that have a public view count. At least two such videos. It is an estimate. It is not a usual-level ratio and it does not predict views.
- A title form, and a title frame, from the title-form part already computed.
- Typical length, from the median duration already on the teardown.

When none of those numbers exist, the section is absent.

A channel with at least `USUAL_LEVEL.minEligible` eligible videos (20) still shows the usual-level figures below that section: normal views of the newest measured videos, and the highest ratio, when those are measured. The headline for that channel stays the breakout count (H6) when no earlier headline applies. The headline for a channel below 20 stays the small-channel takeaway (H8) or the "too new" sentence (H7).

## What stays

`USUAL_LEVEL.minEligible` stays 20. `FEW_VIDEO.minEligible` stays that same 20. A channel below it does not get a usual-level ratio, an outperformer count, or a usual-level figure. The printed estimate sentence, the footer, English and Vietnamese, and singular counts stay as in the few-video spec.

## Evidence

The bullets are the same counts the report already computes. The section states how many videos are in each count. No cause is claimed.

## What it must not do

- No change to how the usual level, the outperformer threshold, or cadence is computed.
- No usual-level ratio on a channel below 20 eligible videos.
- No viral score, and no prediction of views or revenue.
- No printed "provisional" on a headline.
- No version bump.

## Files

`src/report/headline.ts`, `src/explain.ts` (the `report` entry). Tests in `test/few-video-headlines.test.ts`. README.md, ROADMAP.md, and docs/PRD.md describe the new layout.
