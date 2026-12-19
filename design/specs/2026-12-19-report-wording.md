# Spec: clock timestamps, plain length ranges, and a views-drop note

- Issue: #204
- PRD: R1 (top and newest videos, length), principle 8 (a quote carries its timestamp), the Vietnamese report
- Status: the maintainer asked for this implementation in chat. Approval of the pull request is the maintainer naming that pull request's head commit.

## What changes

Reader-facing wording only. JSON keeps numeric seconds, the length distribution fields, and the view counts. The YouTube link still uses `t=<seconds>s`.

**Timestamps.** A breakdown evidence timestamp and a quote timestamp print as a clock. Under 3600 seconds the form is `m:ss`. From 3600 seconds the form is `h:mm:ss`. Seconds are rounded the same way a duration clock is rounded. `1178` prints `19:38`. `3600` prints `1:00:00`. `4` prints `0:04`. English and Vietnamese use the same clock. The `video` command prints the same clock on a quote line.

**Length.** The length sentence keeps shortest, median and longest. The 25th and 75th percentile ends print as `most are between <clock> and <clock>`. Vietnamese: `Phần lớn nằm giữa <clock> và <clock>`. The computation is unchanged. `--mine` still names the 25th and 75th percentiles, because that row is the comparison range.

**Day of week.** The quarterly table cell stays `Saturday, seen in N of M videos`. It does not repeat the title list. The whole-history day line keeps its evidence titles.

**Views-drop note.** After the Newest table, one note prints when at least 3 newest long-form videos have a public view count, a most-viewed video has views, and the median of those newest views is at most 0.1 of the most-viewed video's views. The note states the newest minimum and maximum views and the top video's views. It does not name a cause, and it does not predict views.

English: `The 5 newest videos have 4,500 to 82,000 views. The most viewed video has 1,000,000 views.`

Vietnamese: `5 video mới nhất có từ 4,500 đến 82,000 lượt xem. Video nhiều lượt xem nhất có 1,000,000 lượt xem.`

When any of those newest videos is under 28 days old, or has no date, the note adds `Videos under 28 days old are marked early.` Vietnamese: `Video chưa đủ 28 ngày được ghi là còn sớm.`

The 0.1 share is Unbox's own cut. It lives in `src/config.ts` as `VIEWS_DROP` and stays provisional until calibration. `explain report` states the rule. The printed note does not say provisional.

Quiet cases: fewer than 3 newest videos with views; a newest median above that share; no most-viewed video with views.

## Files

- `src/teardown.ts`, `src/signals/breakdown.ts`, `src/video-run.ts`, `src/report/html.ts`
- `src/config.ts`, `src/explain.ts`
- `test/report-polish.test.ts`
