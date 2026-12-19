# Spec: small and new channels, three confidence tiers

- Issue: [#206](https://github.com/udify-hq/unbox-channel/issues/206)
- PRD: R1, R8, section 9
- Status: written for this issue. The maintainer asked for the full implementation in chat. Spec approval stays the maintainer's chat approval of the pull request head SHA.

## What is counted

A long-form video is one the teardown already counts: not a Short. A Short is a known length of 180 seconds or less. A video with no known length stays in the long-form count.

The tier uses that long-form count, and the existing eligible count: long-form, public views, and at least 28 days old.

| Tier | When | Badge |
|---|---|---|
| Ultra-new | 1 or 2 long-form videos | `Early signal (1 video)` or `Early signal (N videos)` / `Tín hiệu sớm (1 video)` or `Tín hiệu sớm (N video)` |
| Early | 3 to 9 long-form videos | `Early signal (N videos)` / `Tín hiệu sớm (N video)` |
| Small | 10 or more long-form videos, and fewer than 20 eligible videos | `Small sample (N videos)` / `Mẫu nhỏ (N video)` |
| Established | at least 20 eligible videos | no badge |

N is the long-form count. A channel with no long-form videos has no badge.

The badge sits at the top of Markdown, the HTML report in English and Vietnamese, the chat summary, the MCP summary, and the Chrome extension report. Those surfaces read the same core result.

## Ultra-new

Comparative statistics stay off: no usual-level ratio, no top-versus-rest, no topic groups, no length periods, no thumbnail comparison.

The report lists each long-form video:

- Title structure: the word count, and whether the title is a question or contains a number.
- First 30 seconds: the word count of transcript segments that start before 30 seconds. With no such transcript, `Not measured: no transcript for the first 30 seconds.`
- Topic: the content words already taken from the title. With none, `Not measured: no topic word in the title.`
- Thumbnail: brightness and contrast already measured from the thumbnail. With no measurement, `Not measured: thumbnail not read.`

The report still offers up to 3 next video ideas. Each idea is a direction from those facts. It does not copy a title, and it does not predict views.

## Early

Videos younger than 28 days stay in the comparison. A compared video under 28 days is tagged `early views` / `view sớm`. A video with no date is not tagged.

Each compared video's usual level is the median views of the other compared long-form videos. The video itself is left out of that median. A ratio needs at least 3 compared videos, and a usual level of at least 100 views. There is no neighbour window, so a video is not dropped for sitting at the start or the end.

The outperformer mark stays 3× as printed, and stays provisional.

Transcript patterns and visual-style lines need 3 readable or measured videos on this tier, instead of 6.

Topic groups, length periods, thumbnail comparison, and cadence keep their current minimum of 10. Top versus rest keeps its current minimum. With 3 to 9 videos those parts stay not measured.

## Small

Topic groups, length, thumbnails, and cadence use their current rules, which already start at 10.

Videos younger than 28 days stay in the comparison and are tagged `early views` / `view sớm`.

A video with at least 2 neighbours on each side uses the median of up to 4 neighbours on each side. A video that cannot get 2 neighbours on each side uses the median views of the other compared videos.

Top versus rest needs 2 top videos and 5 others. A trait needs to be seen in 2 top videos. The share gap, the shuffles, and Holm's correction stay as they are.

Transcript and visual-style floors stay at 6.

## Established

The current rules stay: 20 eligible videos, 28 days, 5 to 10 neighbours on each side, top versus rest at 3 and 10, Holm's correction, and the inflection point at 30 eligible videos. Videos under 28 days stay out of the usual level.

## Wording

The badge and the early-views tag are counts and labels. They do not say a video will do well. Ratios stay `Unbox estimate · not YouTube data`. Printed sentences do not add `provisional`. The stored mark stays.

No p-value, percentile, or Holm wording is added to the report.

## What it must not do

- No change to the established thresholds.
- No viral score, and no prediction of views or revenue.
- No real channel data in fixtures.
- The inflection point stays at 30 eligible videos.

## Calibration

These cuts are new. They stay provisional until a calibration run on the maintainer's machine. This change does not remove a provisional mark.

## Tests

`test/adaptive-thresholds.test.ts` uses fictional channels with 1, 2, 5, 12, and 24 long-form videos, in English and Vietnamese, for Markdown, HTML, the chat summary, and the extension surface.
