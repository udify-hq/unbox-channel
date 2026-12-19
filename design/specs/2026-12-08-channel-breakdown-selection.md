# Spec: choosing the videos for a channel breakdown

> **Note, 2026-12-16 (#152).** The maintainer dropped every numeric limit on a quote or an excerpt: the transcript limits (25 words, 5 per video, 10% of the transcript, consecutive sections), the R10 limit of 10 consecutive words, the limit of 2 excerpts, and the limit of 10 consecutive words on a description excerpt. A quote is one whole sentence. For a transcript, that is the sentence containing the hook or the section's opening line. For a comment or a description, that is the sentence that carries the theme. There is no model and no number. A transcript quote is never a full script, carries its timestamp and video, and is never offered as a line to reuse. Only a Keep line carries a transcript quote. A comment shows no author name. An @handle or a URL to a user's channel inside the comment is shown as "@…". A theme name is still 1 to 10 words. The text below is the record of the earlier decision and is not rewritten. See [design/specs/2026-12-16-evidence-quotes.md](2026-12-16-evidence-quotes.md).


- Issue: #10
- PRD: [R2](../../docs/PRD.md) items 1, 2 and 4; principles 1, 5 and 9; the R1 input table (exact dates with and without a key); section 8 (transcript sources and the 7-day cache); section 11 (spaced requests, stop at the first refusal); the risk row "Starting without confirmation reads videos the user did not want"; the amendment in section 14 item 12 (`--confirm` restores the pause). Section 9's breakdown minimum (transcripts for 6 of the 10) is the later breakdown, not this selection.
- Already on main, and not changed by this spec: the R1 most-viewed and newest lists in `src/teardown.ts`, `sampleVideos` in `src/sample.ts` (the enrich sample), the transcript reader in `src/ingest/transcripts.ts`, and `skills/channel-breakdown/` (it words `teardown_channel` only, and it does not write a transcript breakdown).
- Not this spec: reading or analysing transcripts, the R3 breakdown (#11), the R4 video teardown and the quote cap (#12, #28), making the breakdown the default command, `break_down_channel`, or a change to the skill.
- Status: waiting for the maintainer. The items under Decisions are not decided. Each one needs the maintainer's decision. Approved only by a comment "duyệt spec" on the pull request that adds this file. No code until then.

## What is selected

R2 item 1. One channel snapshot in. The result is two groups of long-form videos, then one list with no repeated video id:

- up to 5 most viewed in the last 12 months
- up to 5 newest
- when a video would be in both groups, it is kept in one group and the other group takes the next video (R2: "on a duplicate, take the next one")

"Most viewed" is the public view count on the snapshot, highest first. It is not the ratio to the usual level, and the list does not carry the outperformer label. A video with no numeric `views` is not in this ranking (principle 5: a missing count is not guessed). A view count of 0 is a number and can rank. Views read without a key stay the rounded public counts already on the snapshot. They are not turned back into an exact figure, and they do not carry "Unbox estimate · not YouTube data". That label is for scores and estimates (principle 4).

The 12-month group uses an exact date. An exact date is a `publishedAt` that `Date.parse` accepts, the same test `dateOf` in `src/signals/cadence.ts` already uses. A missing or unparseable date stays missing. The function does not write a date the snapshot did not have.

With a key, those dates are the ones the YouTube Data API snapshot already holds (R1 input table). Without a key, R2 says the date is read from the candidates' video pages. That read is outside this function. Decision 6 says when it happens and which videos are the candidates. The function only sees the dates it is given.

The window ends at the reference time. A video whose exact date is after that time is outside the window. The length of the window, and which instant is included at the start, is decision 3.

The reference time is an argument. The function does not read the clock (principle 1). The same rule as `teardownChannel`: the caller's `now` when it is passed, otherwise `Date.parse(fetchedAt)` when that parses. With neither, the 12-month group is not selected, and the newest group still is. The sentence is below.

Newest is not limited to the window. R2 puts the window on the most-viewed group only. How "newest" is ordered when some videos have no date is decision 4.

Which group keeps a duplicated video is decision 1. Long-form, including a video whose length is unknown, is decision 2. Equal view counts are decision 5.

A no-key snapshot built the way `channel` builds it already has lengths for the uploads it could read. `parseUploads` in `src/ingest/uploads.ts` sets `durationSeconds` from the playlist's duration badge. `mergeUploads` in `src/ingest/youtube.ts` copies that length onto a feed video that has none, and appends the older uploads with their lengths. The YouTube Data API sets length from `contentDetails.duration`. `enrichSample` fills a length that is still missing, from the video page. A length is unknown only when none of those sources had one: a badge that did not parse, a feed-only snapshot (`source: "rss"`), or a fixture that omits it. Decision 2 is about that remainder. Option A does not drop a video whose playlist badge was read.

Livestreams and premieres are not told apart. The reader cannot separate them, and R2 does not say to leave them out. A long-form one can be selected. The printed list says so in its own sentence, under Wording.

## The pure function

`selectBreakdown(snapshot, now?)`. Snapshot and reference time in. The two groups, the printed order, and the sentences below, out. No network, no clock, no model, no cache.

A second pure function applies the flags: `adjustBreakdown(selection, snapshot, { drop, add, more }, now?)`. It does not read either. The same reference time is used, so `--more` stays inside the same window. Video ids already in the selection are not added again.

Both functions are deterministic. The same snapshot, the same `now`, and the same flags give the same JSON.

## No dates

The issue requires this case. The snapshot is the no-key shape: long-form videos, upload order, no exact dates.

The 12-month group is empty. No video is treated as inside the window. No `publishedAt` is added. The sentence names the count:

`Not measured: 0 of N long-form videos have an exact date, so the most viewed of the last 12 months were not selected.`

N is the long-form count from decision 2. The newest group is still filled, by decision 4. The sentence is a string on the result, present only when the 12-month group was not selected for lack of dates.

When some long-form videos have an exact date and others do not, only the dated ones can enter the 12-month group. An undated video is not added to make the group up to 5. A dated video outside the window is not added either. The group can be shorter than 5, including empty. The newest group is still filled.

When the window was applied and that group has fewer than 5, `windowNote` is this string:

`Most viewed in the last 12 months: K, from D long-form videos with an exact date of N. Videos with no exact date, and videos outside the window, were not added.`

K is the size of the group, D is the dated long-form count, N is the long-form count. This is not `windowNotMeasured`. The window was applied.

When there is no reference time:

`Not measured: no reference time, so the last 12 months has no end.`

The newest group is still filled. `windowNotMeasured` is that string, including when the videos also have no dates. The no-dates sentence is used only when a reference time exists. `windowNote` is absent.

## Too few videos

The issue requires this case. Quotas are not filled by repeating a video, and no video is invented.

When the channel has fewer than 10 long-form videos, ten distinct videos cannot be selected. The printed list is the ones the two groups keep, each once, and `shortfall` is:

`Fewer than 10 long-form videos: 4 on the channel, 4 in this list.`

The first number is the long-form count. The second is the number of ids in `order`. The line says "fewer than 10" so a list that contains every long-form video is still named as under the count R2 asks for. Under the recommendations, a channel of 5 or fewer includes every long-form video once: the second group can still hold whatever the first group did not take. From 6 to 9, the second number is lower when the 12-month group is so small that five newest videos do not cover the rest. Seven long-form videos of which one is inside the window give `Fewer than 10 long-form videos: 7 on the channel, 6 in this list.` The group that is built second runs out first. Which group that is follows decision 1. The list is still printed. The R1 minimum says lists are still printed below 10 long-form videos, and R2 does not say to hide a short selection.

A channel with 10 or more long-form videos does not get `shortfall`, even when the 12-month group is empty because every dated video is outside the window. That case is `windowNote`. The newest group still holds up to 5.

When there is no long-form video:

`Not measured: no long-form videos.`

Both groups are empty. Shorts are not selected. The Short count is printed: `Left out: 2 Shorts.` The unknown-length count follows decision 2.

Section 9's "transcripts for 6 of the 10" is not applied here. This function does not read transcripts and does not judge a pattern.

## Print the list and the sources before reading

R2 item 2, principle 9, and the issue's done-when. The breakdown list is printed, with the sources, before a transcript is read.

The channel snapshot itself is the input. Reading the public uploads list, the feed, or the YouTube Data API is how that snapshot is built, which `channel` already does. This spec does not gate that read. It gates what R2 reads after the selection exists.

Nothing in the transcript path starts before the breakdown list is on stdout. That path is section 8, in this order, for each selected video: a file or text from the user, this machine's cache from the last 7 days, a public caption track, the "Show transcript" panel read with the installed Chrome. The cache stays on the machine. A later run reuses it (R2: the breakdown runs again on the new set, reusing what the local cache already holds). This function does not open the cache. The printed sources are that order. They are not a guess about which source will succeed.

`--confirm` restores the pause after that list, before any transcript read (section 14 item 12). Without `--confirm`, a later command that reads transcripts may start once the list is printed. It does not wait.

This issue's later implementation prints the list and does not read transcripts. The transcript read, the analysis, and the R3 breakdown are later issues. A test passes a recording reader and asserts it is not called. When a later issue adds the transcript read on this path, that read stays after this print, and `--confirm` pauses between them.

Date pages in no-key mode are decision 6. They are not transcript reads. The recommendation there is a separate announcement, printed before those pages are read, and the breakdown list printed again after the dates are known, still before any transcript read.

A refusal stops the read that was in progress. Nothing is retried (section 11). The existing reader does this: `paced` in `src/ingest/pages.ts` (one request at a time, at least 500ms apart) and `Refused`. R2 item 4's "only limit" is that spacing. This spec adds no second quota and no new gap.

## Flags

The flags are pure adjustments of a selection. The new list is printed, with the sources, before anything is read for the new set.

`--drop 4` removes the video at position 4 in the printed list. Positions are 1-based, in the printed order: the most-viewed group first, in its rank order, then the newest group, in its order. The example in R2 is this number.

`--add <video>` adds a video. `--more 10` adds the next videos. R2 item 4: "the next 10 videos (next top in 12 months, then next newest)."

How repeated flags, a video that is not long-form, and a video that is not on the snapshot are handled is decision 8. How the next 10 are taken, and whether the `10` can be another number, is decision 7.

The user can also ask an agent to drop or add. The agent re-runs these flags. It does not build the list itself and it does not change a count (principle 1). `skills/channel-breakdown/` is not edited by this spec. It still must not write a transcript breakdown.

## Wording

The list identifies videos. A public title is shown for that, and for nothing else (CONTRIBUTING rule 4). No transcript quote, no description quote, no image.

Fixed lines, on every print:

`Selected for a breakdown. No claim about why a video was watched.`

`Livestreams and premieres are not told apart. A long-form one can be selected.`

One further line, and only one of these:

- The most-viewed group has at least one video: `Most viewed in the last 12 months, by public view count, then the newest.`
- The window was applied and that group is empty: the `windowNote` sentence. It is not the "by public view count" line.
- `windowNotMeasured` is set: that sentence. It is not the "by public view count" line. The newest group is still listed under its own heading.

`Transcripts are read in this order, and only after this list is printed: a file you provide, this machine's cache from the last 7 days, a public caption track, then the transcript panel in Chrome.`

Amended 2026-12-19 (#203): when the selected most-viewed and newest groups match the teardown tables, in the same order, the command prints positions and video ids only. The full titled rows print when those groups differ. Positions stay usable for `--drop`.

No banned words (CONTRIBUTING rule 3). No prediction of views or revenue. No recurrence level. No provisional mark. The 5 and the 5 are the counts R2 states, not a threshold waiting on calibration. The window length, once decision 3 is made, is the definition of the filter, printed by `explain`, not a provisional label.

A row is the position, the UTC date `YYYY-MM-DD` or `n/a`, the view count or `n/a`, the title, and the video id:

`1. 2026-05-01 · 90,000 views · "The second fictional tape" · fict0000002 · most viewed in the last 12 months`

View counts use `toLocaleString("en-US")`, as the teardown already does.

## Output

Markdown for the printed list. JSON from the pure function, so a test can read it without parsing the Markdown:

```
{
  mostViewed: [{ videoId, title, views?, publishedAt?, durationSeconds? }],
  newest: [{ videoId, title, views?, publishedAt?, durationSeconds? }],
  order: [videoId],
  longForm: number,
  dated: number,
  leftOut: { shorts: number, unknownLength: number },
  referenceTime?: string,
  windowNotMeasured?: string,
  windowNote?: string,
  shortfall?: string
}
```

`order` is the printed order, most-viewed group then newest group, with no repeated id. `windowNotMeasured`, when present, is a string: the no-dates sentence or the no-reference-time sentence. `windowNote`, when present, is the string from No dates for a window that was applied and returned fewer than 5. It is absent when `windowNotMeasured` is present. `shortfall`, when present, is the count sentence from Too few videos, and only when the long-form count is under 10. None of these fields is a code.

`publishedAt` on a row is the snapshot's string when it is an exact date, and absent otherwise. `views` is absent when the snapshot has no numeric view count.

The illustration below is what this JSON is if every recommendation is accepted. The tests follow the maintainer's decisions. Where a decision goes another way, the illustration is wrong and the test follows the decision.

## Illustration

Fictional. Reference time `2026-06-01T00:00:00.000Z`. The recommendation in decision 3 is 365 days, so the window starts at `2025-06-01T00:00:00.000Z`, and that instant is inside. Snapshot order is newest first. Every video below is long-form with a known length. `fictOld` is outside the window.

| Order | Id | Date | Views |
|---|---|---|---|
| newest | fict0000001 | 2026-05-20 | 1,000 |
| | fict0000002 | 2026-05-01 | 90,000 |
| | fict0000003 | 2026-04-01 | 80,000 |
| | fict0000004 | 2026-03-01 | 70,000 |
| | fict0000005 | 2026-02-01 | 60,000 |
| | fict0000006 | 2026-01-01 | 50,000 |
| | fict0000007 | 2025-08-01 | 40,000 |
| | fict0000008 | 2025-07-01 | 3,000 |
| | fict0000009 | 2025-06-01 | 2,000 |
| oldest | fictOld | 2024-01-01 | 100,000 |

Most viewed in the window, under the recommendations: fict0000002, fict0000003, fict0000004, fict0000005, fict0000006. `fictOld` has the highest views and is outside the window, so it is not in this group.

The five newest in snapshot order are fict0000001 through fict0000005. fict0000002 through fict0000005 are already in the most-viewed group. Under decision 1's recommendation the newest group skips them and takes the next: fict0000001, fict0000007, fict0000008, fict0000009, fictOld.

Printed positions 1–5 are the most-viewed group. Positions 6–10 are the newest group. `--drop 4` removes fict0000005.

The same snapshot with every `publishedAt` removed: the 12-month group is empty, `windowNotMeasured` is the no-dates sentence with N = 10, and the newest group is fict0000001 through fict0000005. `fictOld` is not given a date.

Three long-form videos, all inside the window: the unique list has 3, `shortfall` is `Fewer than 10 long-form videos: 3 on the channel, 3 in this list.`, and no id is repeated to fill a quota. Under the recommendations those three are all in the most-viewed group, and the newest group is empty because each of them was already taken. The "by public view count" line is printed, because that group has videos. The same three with every date removed print `windowNotMeasured` and do not print the "by public view count" line.

## Files

Implementation, in a later pull request, not this one:

- `src/signals/breakdown-selection.ts` — the two functions.
- `src/config.ts` — the counts 5 and 5, and the window length from decision 3, in one place. These are R2's counts and the window's definition. They are not a calibrated threshold and they carry no provisional flag.
- `src/explain.ts` — an entry that quotes this spec: the two groups, the duplicate rule the maintainer chose, the window, what happens with no dates, and that the function does not read. #14 is on main. The implementation merges `main` first. `src/explain.ts` and `src/config.ts` are files where two branches collide.
- Tests on fictional fixtures, including the cases below.

The command the flags are typed on is decision 9. This pull request does not add those files. It does not change `src/`.

## Misleading results it must not produce

Each one is a test on a fictional fixture. Where the expected value depends on a decision, the test asserts the maintainer's choice. Until that choice is made, the test is not written.

1. **Duplicates.** In the illustration, fict0000002 is in the raw newest five and in the most-viewed five. It appears once. The other group contains the next video, not a second copy. The unique list has 10 ids.
2. **Too few videos.** Three long-form videos produce three ids, a shortfall sentence, and no padding. Zero long-form videos produce two empty groups and `Not measured: no long-form videos.` Shorts are left out and counted.
3. **No dates without a key.** The illustration with every date removed does not fill the 12-month group. The result contains no `publishedAt` the snapshot did not have. The newest group is still present, by decision 4.
4. **A hole is not a date.** One undated video between dated ones stays undated. It is not placed inside the window to fill the most-viewed group.
5. **Outside the window.** `fictOld` is not in the 12-month group. It can still be in the newest group, because that group is not windowed, if decision 4's order reaches it.
6. **No reference time.** The 12-month group is not selected. `windowNotMeasured` is the sentence above. The newest group is unchanged. No clock is read: two calls with no `now` and no `fetchedAt` match, and a different `now` can change only the 12-month group.
7. **Nothing is read before the list.** A recording reader is not called by the selection, the flag adjustment, or the print. The printed text contains the video ids and the four transcript sources, and it contains them before any later read on this path would start.
8. **Flags.** `--drop 4` on the illustration removes fict0000005 and does not read. `--add` of an id already selected does not produce a second row. `--more` adds only videos that are not already selected, in the order from decision 7, and stops at the end of the channel without inventing ids.
9. **Wording.** The print has the fixed lines, has none of the banned words, does not predict views or revenue, does not carry "Unbox estimate · not YouTube data", and does not carry a provisional mark. Titles appear as identification. No transcript text and no description longer than a title appear. When `windowNotMeasured` is set, the print contains that sentence and does not contain "by public view count". When the most-viewed group has at least one video, the print contains "by public view count". A channel under 10 long-form videos prints "Fewer than 10 long-form videos".
10. **Determinism.** The same snapshot, `now`, and flags give the same JSON, including `order`.
11. **Not the enrich sample.** `sampleVideos` is a different function: it has no 12-month window, it sorts missing dates as oldest, and it fills newest before most viewed. A fixture where those rules would pick different ids must not be passed through `sampleVideos` for this selection. This spec does not change `sampleVideos`.
12. **Quiet when the window excludes everyone.** Ten or more long-form videos, every one dated and older than the window. The 12-month group is empty, `windowNote` gives K as 0 and the dated count, `shortfall` is absent, and the newest group still holds 5. No ratio is computed to pull a video back in.

## Decisions

These are open. The docs state the requirement and leave the choice. Each recommendation is what the illustration and the proposed sentences use. None of them is approved until the maintainer decides it. A "duyệt spec" that does not pick one of these leaves that item open, and the implementation waits on it.

1. **Which group keeps a duplicated video.** Needs the maintainer's decision. R2 says to take the next one and does not say which group yields.
   - Option A. Build the 5 most viewed in the window first. The newest group skips those ids and takes the next newest. A video that qualifies for both is printed in the most-viewed group.
   - Option B. Build the 5 newest first. The most-viewed group skips those ids and takes the next most viewed inside the window.
   - Recommendation: A. R2 item 4 names "next top in 12 months, then next newest", so the most-viewed group is the one that keeps the video.

2. **A video with no known length.** Needs the maintainer's decision. R2 says "long-form only". The PRD's explicit long-form line, on first upload, is a known length over 180 seconds (`SHORTS_MAX_SECONDS`). The teardown's current long-form list, title forms, topic groups and thumbnail measures also include an unknown length. A known length of 180 seconds or less is a Short either way.
   - Lengths a no-key snapshot already has are described above, under What is selected. The playlist badge is the usual source. Option A leaves out only a video that still has no length after that.
   - Option A. Known length over 180 seconds only. Unknown length is left out and counted in `leftOut.unknownLength`.
   - Option B. The teardown's current list: everything that is not a known Short, so an unknown length can be selected. This matches title forms, topic groups and thumbnail measures.
   - Recommendation: A. An unknown length can be a Short whose badge was not read. Leaving it out matches the first-upload definition and keeps that video out of the transcript set. A normal no-key channel, with playlist badges, is still selected. The R1 lists in `teardown.ts` stay as they are. Decision 6's page walk is not required to learn the length. A page that is read for a date may fill a missing length, because `enrichSample` already does that, and the function then sees the length. The walk is not extended for length alone.

3. **How long "the last 12 months" is.** Needs the maintainer's decision. The window always ends at the reference time. The PRD does not say how far back, or whether the first instant counts.
   - Option A. 365 days of 86,400,000 ms. The start instant is inside. A video dated exactly 365 days before the reference time is inside. A video one millisecond older is outside.
   - Option B. 12 calendar months, UTC, from the reference time back to the same UTC day and time. The start instant is inside.
   - Option C. 360 days, 12 times the 30-day month used for cadence. That 30-day month is stated for cadence, not for this filter.
   - Recommendation: A. The cut is one number, and a leap day does not move it. Option B matches the words "12 months" more closely and is the right choice if the maintainer wants calendar months.

4. **What "newest" means when dates are missing.** Needs the maintainer's decision. The uploads list has an order and, without a key, no dates. The feed has dates for about 15 videos.
   - Option A. Snapshot order among the long-form videos, newest first. That order is the upload order `teardownChannel` already uses for its newest list (`long.slice(0, top)`). A missing date does not move a video.
   - Option B. Sort by exact date, and treat a missing date as oldest, which is what `sampleVideos` does.
   - Option C. Sort by exact date when both videos have one, and keep snapshot order when either date is missing.
   - Recommendation: A. Principle 5 forbids treating a missing date as a very old date. The newest group does not need a date. The 12-month group is the one that does.

5. **Equal view counts.** Needs the maintainer's decision.
   - Option A. Higher views first, then video id ascending (`localeCompare`). This is the sort `teardownChannel` uses for its most-viewed list.
   - Option B. Higher views first, and leave equal views in snapshot order.
   - Recommendation: A, so the order is the same on every machine. Snapshot order (B) is also stable and is acceptable.

6. **Candidate video pages, and the print.** Needs the maintainer's decision. R2 item 1 says that without a key the 12-month date is read from the candidates' video pages. The issue says nothing is read before the list is printed. Principle 9 says the command says what it will read before it reads it. The candidates are not named.
   - Option A. Two prints. First, name the candidate pages and read those pages. Then run the pure function and print the breakdown list and the transcript sources. Transcript reads stay after the second print. `--confirm` pauses only after the second print, which is the pause section 14 item 12 describes.
   - Option B. One print, the breakdown list, before any page read and any transcript read. Without dates the 12-month group stays empty, including on a no-key channel whose pages were never read. That meets the issue's sentence and does not do the page read R2 item 1 describes.
   - Option C. Print the breakdown list from the dates already on the snapshot, then read pages only for the selected videos, and do not use those dates to change the selection. The 12-month filter then sees only dates the feed or the API already had.
   - Candidates, if option A is chosen. The 5 counts videos that already have an exact date and fall inside the window. The pages still to read are the other long-form videos that have a numeric view count and no exact date, walked most-viewed first, until those 5 are filled or the walk ends. A video that already has an exact date is not fetched again for the date. The newest group is not date-fetched, under decision 4's recommendation. A page with no date leaves the video undated. A `Refused` stops the walk. The function then runs on the dates in hand, and the note says YouTube stopped answering and nothing was retried.
   - Recommendation: option A, with that walk. The first print is what principle 9 requires for the date reads. The second print is what the issue requires before transcripts. Option B leaves the no-key 12-month group empty whenever the feed did not date the high-view videos, which is the usual no-key snapshot. The pure-function test "no dates without a key" is the same under A and B: given no dates, the 12-month group is empty. Option A is the command around that function.

7. **`--more 10`.** Needs the maintainer's decision. R2 says it adds the next 10, "next top in 12 months, then next newest".
   - Option A. Walk the rest of the most-viewed-in-window ranking, skipping ids already selected, then the rest of the newest ranking. Stop after 10 new videos, or when both rankings end. Do not start a fresh 5 and 5.
   - Option B. Add another 5 most viewed in the window and another 5 newest, with the same duplicate rule as the first selection.
   - The number. Option A2: `--more` requires a positive integer, `--more 10` is the form R2 writes, and `--more` with no number is an English error, exit 2, with the selection unchanged. Option B2: `--more` with no number means 10.
   - Recommendation: A and A2. The parenthetical is one sequence, top of the window first, then newest. A bad or missing number fails the way a bad `--top` already fails, and nothing is read.

8. **`--drop` and `--add`.** Needs the maintainer's decision. R2 gives `--drop 4` and `--add <video>`, and says the user drops or swaps.
   - Positions. Recommendation: repeated `--drop` is allowed. Every position refers to the list from before this command's drops, so two drops do not shift each other. A position below 1 or past the end is an English error on stderr, exit 2, and the selection is unchanged. Nothing is read.
   - `--add` refers to a video id of 11 characters (`[\w-]{11}`), or a watch URL from which `parseChannelRef` in `src/ingest/youtube.ts` already takes a `videoId`. A handle or a channel URL is an English error, exit 2.
   - Not on the snapshot. Option A: English error, exit 2, selection unchanged, nothing read. Option B: announce that one page, read it, then add the video if it is long-form and on this channel.
   - A Short, or a length the decision 2 rule leaves out. Option A: refused, English error, selection unchanged. Option B: the user may add it, because they named it.
   - Already selected. Recommendation: English error, exit 2, selection unchanged. A second row is not added.
   - Drop and add together. Recommendation: apply every drop, then every add. Add appends. The list may grow past 10. Used together, a drop and an add are the swap R2 names. Add alone is allowed.
   - Recommendation: the position rule above, ids and watch URLs, refuse a video that is not on the snapshot (option A), refuse a video decision 2 leaves out (option A), error on a duplicate id, and drop-then-append. The page read for a video the snapshot does not contain can wait for the breakdown command. This issue's function never fetches.

9. **Where the flags are typed.** Needs the maintainer's decision. The PRD's default command is the breakdown, and the roadmap item "One sentence to a report" is what makes that the default. That item is not #10. `channel` is the R1 teardown. Its most-viewed list has no 12-month window.
   - Option A. A `breakdown` command that selects and prints, accepts `--from <snapshot.json>`, `--drop`, `--add`, `--more` and `--confirm`, and does not read transcripts. It is not the default. A channel argument is refused in this issue, with an English error, because a live fetch is a later command. Tests use `--from` and fictional fixtures.
   - Option B. The same flags on `channel`. That mixes this selection into the R1 teardown.
   - Option C. No command in the implementation of #10. Tests call the two functions. The flags are typed when the default breakdown command exists.
   - Recommendation: A. The flags in the issue are a command a person can run, and `--from` keeps the test offline. The default command stays `channel` until its own issue. `break_down_channel` is not added. The skill is not changed.
