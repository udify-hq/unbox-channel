# Spec: breakdown, keep and change to stand apart

> **Note, 2026-12-16 (#153).** The maintainer defined a series name: the same named phrase in the titles or opening lines of at least 3 videos of the reference channel, listed under What not to copy. Decision 7 below is the record of the earlier gap and is not rewritten. See [design/specs/2026-12-16-series-names.md](2026-12-16-series-names.md).
>
> **Note, 2026-12-16 (#152).** The maintainer dropped every numeric limit on a quote or an excerpt: the transcript limits (25 words, 5 per video, 10% of the transcript, consecutive sections), the R10 limit of 10 consecutive words, the limit of 2 excerpts, and the limit of 10 consecutive words on a description excerpt. A quote is one whole sentence. For a transcript, that is the sentence containing the hook or the section's opening line. For a comment or a description, that is the sentence that carries the theme. There is no model and no number. A transcript quote is never a full script, carries its timestamp and video, and is never offered as a line to reuse. Only a Keep line carries a transcript quote. A comment shows no author name. An @handle or a URL to a user's channel inside the comment is shown as "@…". A theme name is still 1 to 10 words. The text below is the record of the earlier decision and is not rewritten. See [design/specs/2026-12-16-evidence-quotes.md](2026-12-16-evidence-quotes.md).


> **Note, 2026-12-19 (#201).** The maintainer approved printing the 5-word match on each catchphrase line, so a creator can tell which repeated line it is. The match is not a line to reuse, and no longer transcript excerpt is printed. The withholding rules below are the record of the earlier decision and are not rewritten except where this note and the amended bullets say otherwise.
>
> **Note, 2026-12-19 (#202).** The user-facing headings are What drives views and Channel playbook. The copies sentence is not printed. Keep, Change, and What not to copy below are the record of the earlier headings. See [2026-12-19-reverse-engineering-report.md](2026-12-19-reverse-engineering-report.md).

- Issue: #11
- PRD: [R3](../../docs/PRD.md) (keep, change to stand apart, what not to copy); [R2](../../docs/PRD.md) item 3 (read the selected transcripts and return the breakdown); principles 1, 2, 3, 4, 5, 6, 7, 8 and 9; section 8 (measured or judgment, transcript sources, the 7-day cache); section 9 (transcripts for 6 of the 10; a keep pattern seen in at least half of the readable videos); section 11 (spaced requests, stop at the first refusal); section 14 items 9, 10 and 21; [docs/policy-map.md](../../docs/policy-map.md). The quote cap is principle 8 and issue #28. This spec does not set it.
- Already on main, and not redefined here: the selection and the `breakdown` command (`src/signals/breakdown-selection.ts`, `src/breakdown-run.ts`, `src/cli.ts`). The command prints the list and the transcript sources. It does not read transcripts. `--confirm` is accepted and does not pause, because nothing is read. Title frames and the title trait `you` (`design/specs/2026-12-07-title-forms.md`, `TITLE_FRAMES.changeLineMinShare` at 30%). Thumbnail families (`design/specs/2026-12-07-thumbnail-patterns.md`, `THUMBNAILS.familyChangeShare` at 50%, `THUMBNAILS.minMeasured` at 10). The transcript reader (`src/ingest/transcripts.ts`): source order, segment timestamps, the 7-day cache, the usable check of at least 20 words, `paced` requests, stop on `Refused`. `attachFetchedTranscripts` samples videos across the channel with `pickSpread`. The breakdown does not use that sample.
- Not this spec: the R4 video teardown (#12), the quote function and the cap (#28), visual style and preview frames (#29, R6), `--mine` (#35, R9), next video ideas (R7), the HTML report and the chat summary (R8), the differentiation check (R5), `break_down_channel`, a change to `skills/channel-breakdown/`, making `breakdown` the default command, a browser extension, and any edit to the selection rules.
- Status: approved. The maintainer approved this spec on PR #89 and accepted all nine recommendations (decisions 1–9: A, A, B, C, A, A, A, A, A). The illustration matches those choices.

## Where the transcript read sits

The read of the selected videos' transcripts is part of #11. It is not a separate issue before #11, and it is not left until #12.

R2 item 3 is the step that reads those transcripts and returns the breakdown (R3). The approved selection spec stopped before that read and said a later issue adds it on this path, after the list is printed, with `--confirm` pausing between them. The handover's next issue is #11. There is no issue between #10 and #11 whose job is that read. Section 8's reader is already on main. What is missing is calling it for the selected ids.

The parenthetical in R2 item 3, "reads the 10 transcripts (R4, section 8)", names the reader rules those sections already state: the source order, and timestamps kept on each segment. Calling that reader does not produce the R4 report.

Issue #11 turns per-video analysis into the breakdown. In this spec that analysis is the input of the pure function below: segments or a status for each selected video, titles, thumbnail measures already on the snapshot, and labels the caller supplies. The command's read fills the segments. The function counts. It does not write the R4 teardown (hook, structure, pace, visual style, a per-video report, quotes).

Approving this spec approves that placement.

## The pure function

`buildBreakdown(snapshot, selection, input)`. Snapshot, the selection `breakdown` already returns, and the per-video input, in. Keep lines, change lines, what-not-to-copy lines, and the not-measured sentences, out. No network, no clock, no model, no cache, no browser.

`input.videos` has one entry per id in `selection.order`. Each entry is either usable transcript segments (`startSeconds` may be null), a plain transcript string, or a status. A video is readable when its text passes the usable check already in `src/ingest/transcripts.ts` (at least 20 words after the reader's cleaning). This spec does not retune that check. A plain string with no segments can be readable. It has no timestamps. The function does not invent a time (principle 5). It does not estimate one from word counts. That estimate is R4's sentence for a teardown position.

`input.labels`, when present, is data the caller already decided. Each value is attached to a selected video id. The function counts values. It does not write them, merge synonyms, or call a model (principles 1 and 2). A judgment never changes a count. The fields are `beatOrder` (string), `premise` (string), `readsOut` (boolean), `signature` (string: character, mascot, art style, logo or palette), and `layout` (string: a distinctive layout the caller describes). A keep flag, under decision 3, is a separate field: a name, a `text` the caller supplies for the line, a boolean per selected video, and the kind the caller assigns (`measured` or `judgment`). The function prints `text`. It does not turn the name into a sentence. All flags of one name share one kind and one `text`. A mix is not shown. The function does not upgrade a kind.

The same snapshot, selection, and input give the same JSON.

Title frames and thumbnail families are the functions already on main, called on the snapshot. Their thresholds stay the constants already in `src/config.ts`. A missing thumbnail measure is not fetched. #11 does not download a thumbnail, decode an image, or read a preview frame.

## Transcript read, on the command

After `renderBreakdown` has been emitted, and only then, the command reads transcripts for `selection.order`. Principle 9 and the selection spec: the list and the four sources are already printed before this read. `--confirm` is decision 1. Without it, the read starts once the list is printed. It does not wait.

The read uses the source order in `src/ingest/transcripts.ts` and section 8, for each selected id that does not already have a usable transcript on the snapshot:

1. text or segments already on that video (a file the user attached before this command runs)
2. this machine's cache from the last 7 days
3. a public caption track
4. the transcript panel in the installed Chrome, hidden, with a temporary profile

A video that already has a usable transcript on the snapshot is not fetched. The command does not add a new flag for files. The snapshot fields the reader already accepts are the file.

Selected ids only, in the printed order. `pickSpread` is not used. A video outside the selection is not read.

One selected video at a time. Caption and page requests go through the existing `paced` reader. A `Refused` stops the walk. Nothing is retried (section 11). Videos not yet read are `could not fetch`, with the reason that YouTube stopped answering. This spec adds no second quota and no new gap.

A missing Chrome is not a YouTube refusal. The browser route marks the remaining videos that still need it as `could not fetch` and does not retry. Captions already read stay.

Progress, one line per selected video as it finishes, including a video taken from the snapshot or the cache: `Read transcript 4 of 10`. The second number is the size of `selection.order`.

Statuses use the four words in section 8:

| Reader outcome already on main | Status in this breakdown |
| --- | --- |
| `no-captions` | no captions |
| `could-not-fetch`, a refusal, or Chrome missing | could not fetch |
| the panel or the track came back empty or could not be parsed | unreadable |
| text that fails the usable check (under 20 words, including a clip that is only a sound tag) | no narration |

The command does not add a fifth status.

## Minimums

Section 9. Transcript patterns need at least 6 readable videos. How that count works when the selection is not 10 is decision 2. Under the recommendation, the floor is 6 readable transcripts, whatever the selection size. Below it, every transcript pattern says not measured, with each selected video's status. Title lines and thumbnail lines are not transcript patterns. They can still appear.

A keep pattern is shown only when it is seen in at least half of its own M (section 9). Below that it is not shown. The result still prints how many keep patterns were tried and how many were shown.

M is the set that pattern is counted on, and the line names the set:

- a transcript pattern: readable videos
- the title trait `you` on this selection: selected videos
- the title frame: long-form titles, the count the title-frame signal already uses
- the thumbnail family: measured thumbnails, the count the thumbnail signal already uses

A transcript pattern's M is not the selected count when some videos were unreadable. The line says `seen in N of M videos` and the heading states that M is the readable count.

## Keep

Shared traits, not a specific object and not a title to reuse. The PRD's wrong example, "Use the title 'Why You Wake Up at 3AM'", is not a line this function can emit.

Each shown keep line has `seen in N of M`, the evidence video ids and public titles, `measured` or `judgment` or `measured+judgment`, and a recurrence level. It has no policy section. Policy on a line is for change and what not to copy (principle 7, the R3 tables).

One fixed sentence under the heading, from the PRD's keep basis and the policy map's "what the policy allows":

`A shared system is the part worth learning when most of the content differs, when each video has its own focus, or when there is an angle of its own. This compares a pattern with published examples.`

The sentence does not say the reference channel is eligible, in violation, or safe.

**Title addresses the viewer.** The existing title trait `you` (you / your / you're / yourself, case-insensitive), counted on the selected videos' titles. Shown at half or more of the selected videos. Evidence videos are the selected videos whose titles have the trait. When both the most-viewed group and the newest group are non-empty, the line adds the split the PRD's example uses, counted on those two groups only: `and in A of B most viewed in the last 12 months vs C of D newest`. An appended video with place `added` stays in the overall N of M and in neither side of the split. A video is not moved into a group to fill the split. This split is not section 7's top-vs-rest, and it is not the outperformer label.

**Other keep lines** are decision 3. The PRD's other keep examples (main question before 0:35, narration 160–190 words per minute, late turn at 77–84% of runtime) are wording examples. They are not thresholds in this spec. This spec does not encode 0:35, 160–190, or 77–84. Those measurements are R4's. Under the recommendation, a caller may pass a keep flag: a name, a display `text`, a boolean on each selected video, and a kind. The function counts how many selected videos the caller set to true. That count is computed by code from the flags. It is not a measurement this function made from the snapshot. The line prints the caller's `text` and the caller's kind, so a reader can see the tally is of supplied flags. With no flag, those lines are absent. A keep flag is a transcript pattern. While `transcriptsNotMeasured` is set, keep flags are not shown and are not in `patternsTried`. The title trait `you` still is.

`patternsTried` counts keep rows only. The title trait `you` is one tried row whenever `selection.order` has at least one video. Each keep-flag name is one tried row when at least one selected video carries that name. A name on no video is not tried. A tried row below half is in `patternsTried` and not in `patternsShown`. Change rows and what-not-to-copy rows are outside this count. A script-skeleton row with no `beatOrder` value is not in `patternsTried`.

When no keep line is shown: `No clear pattern.` The tried count is still printed: `Looked for T patterns. Showed S.` Amended 2026-12-19 (#203).

## Change to stand apart

What would make the user's channel look like the reference. Every shown change line has `seen in N of M`, evidence videos (id and public title), a kind, the policy section, and the evidence level. The section and the level are the ones in the R3 table and `docs/policy-map.md`. No line uses "inference only". The map has no R3 row at that level, and this spec does not add one.

Fixed closing sentence on every shown change line, the PRD's wording:

`If your channel copies this, it will look like <the pattern>.`

The word "copies" appears only in that sentence. The line does not say the reference channel breaks a rule, will be penalised, or is a copy. It does not use the banned words in CONTRIBUTING rule 3 (clone, copy what works, viral score, safe, guaranteed, secret, formula) and it does not say a feature makes a video perform.

| Row | When it is shown | Kind | Policy section | Evidence level |
| --- | --- | --- | --- | --- |
| Title frame | The most used frame already meets `TITLE_FRAMES.changeLineMinShare` of long-form titles | measured | Generic or Repetitive Content | creators' reports |
| Thumbnail family | Thumbnails are measured and the largest family already meets `THUMBNAILS.familyChangeShare` of measured thumbnails | measured | Generic or Repetitive Content | creators' reports |
| Script skeleton | Decision 4. A beat-order label the caller supplied, counted by code | measured+judgment | Generic or Repetitive Content | official example |
| Emotional premise | Decision 4. A premise label the caller supplied, counted by code | judgment | Generic or Repetitive Content, and Unsatisfying or Off-putting Content | official example |
| Reading out material the channel did not write | Decision 4. A boolean the caller supplied, counted by code | judgment | Reused content | official example |
| A trend or format many channels already do | Not computed. One breakdown is one channel. The PRD ties this row to how many studied channels share the pattern | judgment | Unsatisfying or Off-putting Content | official example |

The title-frame pattern in the line is the masked frame the title signal already shows. It is not a title to fill in. The thumbnail line does not contain a hash, a picture, or a path to a picture.

The trend row is always this sentence, and never a change line:

`Not measured: a trend shared by many channels. This breakdown is one channel.`

A supplied label cannot turn that sentence into a line. There is no second channel in this command to count.

When no change line is shown: `No change line.` The trend sentence is still printed. It is not a change line and it has no recurrence level.

## What not to copy

The reference channel's signature, kept apart from change (section 14 item 21). These are elements that identify that channel. None is offered as something to reuse. The same fixed sentence as change: `If your channel copies this, it will look like <the pattern>.` The same ban on saying the reference channel breaks a rule or will be penalised.

| Row | In this spec | Kind | Policy section | Evidence level |
| --- | --- | --- | --- | --- |
| Catchphrases, opening and closing lines repeated verbatim | Computed. A shared 5-word sequence between readable transcripts. Decision 5 is the token rule. Decision 6 is how many videos. | measured | Generic or Repetitive Content | official example |
| Series names and recurring segment names | Decision 7. The PRD says "repeated named phrases" and does not define a named phrase | measured | Generic or Repetitive Content | creators' reports |
| Characters, mascots, art style, logo, palette | Only from `signature` on at least two selected videos. This command does not look at thumbnails or preview frames | judgment | Impersonation (Community Guidelines) | official example |
| Channel name and handle | Not computed. The comparison is `--mine` (R9). This command does not take `--mine` | measured | Impersonation (Community Guidelines) | official example |
| Distinctive thumbnail style or unique layout | The hash family stays a change line and is not copied here. A layout line exists only from `layout` on at least two selected videos. A `signature` value does not fill this row | measured+judgment | Generic or Repetitive Content | creators' reports |

Catchphrases, under the recommendations in decisions 5 and 6:

- Text is the segments joined by a space, or the plain string when there are no segments.
- Split on whitespace. Lowercase. Strip characters that are not letters or digits from the ends of each token. Drop a token that becomes empty.
- A window is five consecutive tokens, in order. Stopwords stay. The function does not stem and does not skip words.
- A window counts once per video. It is a line when it occurs in at least two readable videos.
- Overlapping windows from the same repeated passage, sharing at least two videos, collapse to one line. What not to copy shows at most 8 of those lines, and says how many more repeated phrases were found.
- Evidence is those video ids, their public titles, and the `startSeconds` of the segment that holds the first token, when that time is a number. A null time is omitted, not guessed. A window that spans two segments starts at the first token's segment.
- Amended 2026-12-19: the five tokens are printed on the catchphrase line, in quotes, to identify the repeated line. The id still does not contain the words. The line is not a quote and not a line to reuse. No longer transcript excerpt is written into the line, the markdown, or the JSON. See Quotes.

Lines are ordered by N descending, then by the earliest numeric `startSeconds` (a missing time sorts last), then by the first evidence video id ascending (`localeCompare`). The id is `catchphrase-1`, `catchphrase-2`, in that order. The id does not contain the words.

Series names, name and handle, and signature visuals that were not labelled:

`Not measured: series names. A named phrase is not defined.`

`Channel name and handle are not compared in this read.` Amended 2026-12-19 (#203).

`Not measured: characters, mascots, art style, logo and palette. No signature labels were supplied, and this breakdown does not read preview frames.`

The last sentence is omitted when at least one `signature` value was supplied. The lines that value produces are shown, and this sentence is not added beside them. A `layout` value does not omit it.

When catchphrases were computed and none were found, and no `signature` or `layout` value produced a line: `No signature element found.` The not-measured sentences above are still printed. They are not signature lines.

`signature` and `layout` use the catchphrase minimum under decision 6's recommendation: the same value on at least two selected videos. The printed value is the caller's string after trim, compared case-insensitively, with no synonym merge. A string that contains a five-token transcript window is dropped under Quotes. A `signature` value is not also listed as a layout.

## Recurrence

On keep lines only, until decision 8. Computed from N/M, unrounded. The function does not round to a percent before it compares.

| Level | Unrounded N/M | Issue's boundary |
| --- | --- | --- |
| high | at least 0.80 | 8 of 10 |
| medium | at least 0.65 and below 0.80 | 7 of 10 is 0.70, medium. 13 of 20 is 0.65, medium |
| low | at least 0.50 and below 0.65 | 5 of 10. 6 of 10 is 0.60, low. 64 of 100 is 0.64, low |
| not shown | below 0.50 | 4 of 10 |

The level sits next to the count, in the PRD's form: `seen in 8 of 10 videos · recurrence high (provisional)`.

The mark is unconditional in this issue. `provisional` stays true in `src/config.ts`. This issue does not add a way to turn it off. Removing the mark is #17, and only with calibration numbers. A keep line is not shown without the mark while the flag is true.

Change lines and what-not-to-copy lines do not carry a recurrence level under decision 8's recommendation. R8's summary is a later issue. A level shown before that decision is made would be a second rule this spec does not have.

No line carries "Unbox estimate · not YouTube data". These are counts of titles, transcripts, hashes and labels. That label is for a score or an estimate (principle 4). The provisional mark is the one principle 4 requires on a level before calibration.

## Quotes

#11 does not quote a transcript. #28 is the shared function that picks a hook line or a section opener and checks the cap. It is later in the handover, and its spec is not written. Principle 8 says the cap is proposed and is set in the R4 spec. This spec does not invent a cap, a word limit, or a sentence cutter.

The PRD says a repeated line is shown within that cap, and that the 5-word match is shown to identify the line. Amended 2026-12-19: the catchphrase line prints that 5-word match. A catchphrase line still carries no quote. The match is not a line to reuse, and it is not a longer transcript excerpt.

Every line has `quotes` present and empty, except a Keep line that carries the hook sentence. Amended 2026-12-19: a catchphrase line's text contains the 5-word match. The markdown, the JSON, and any file this command writes contain no longer transcript excerpt. A public title may appear, to identify a video. A masked title frame may appear. It is not a transcript.

Any caller-supplied string that contains such a window is dropped, and the line that would have printed it is not shown. This is one rule for every caller-supplied string: `beatOrder`, `premise`, `signature`, `layout`, a keep flag's `text`, and a keep flag's name. `readsOut` is a boolean and has no string to drop. The function does not build any of these strings from transcript text. A video whose `beatOrder` or `premise` was dropped does not count toward that label.

The issue's done-when test, "quotes stay within the cap of #28", is #28's test. #11 does not replace it with a private cap. Amended 2026-12-19: a catchphrase line has an empty `quotes` array and prints the 5-word match. A longer transcript excerpt stays absent.

## Saved JSON

A breakdown is saved on the user's machine so R5 can reuse it (R3). Analysis results, public titles, and measurements only. No transcript, no segments, no caption body, no image, no preview frame. The path is decision 9.

The selection list stays the command's first output, as it is on main. After the read, Markdown on stdout continues with the three parts, in this order: Keep, Change to stand apart, What not to copy. `--json` prints the breakdown JSON instead of that Markdown. The selection list is still emitted before any transcript read: on stdout when the output is Markdown, on stderr when the output is `--json`. The JSON file is written on a run that finished the read or stopped at a refusal. It is not written when `--confirm` stops before the read (decision 1's recommendation).

The file is not committed. A test writes it under a temporary cache directory and asserts that a catchphrase line stores the 5-word match and that a longer transcript excerpt is absent.

## Output

JSON from the pure function. The illustration uses the recommendations. Where a decision goes another way, the illustration is wrong on that point and the test follows the decision.

```
{
  channelId: string,
  order: [videoId],
  selected: number,
  readable: number,
  transcriptsNotMeasured?: string,
  videos: [{ videoId, title, readable, status? }],
  patternsTried: number,
  patternsShown: number,
  keep: [Line],
  change: [Line],
  notToCopy: [Line],
  notMeasured: [string]
}
```

`status`, when present, is `no captions`, `could not fetch`, `unreadable`, or `no narration`.

```
Line = {
  id: string,
  part: "keep" | "change" | "not-to-copy",
  text: string,
  seen: number,
  of: number,
  ofWhat: "readable videos" | "selected videos" | "titles" | "thumbnails",
  kind: "measured" | "judgment" | "measured+judgment",
  evidence: [{ videoId, title, startSeconds? }],
  recurrence?: "high" | "medium" | "low",
  provisional?: true,
  policy?: { sections: string[], evidenceLevel: "official example" | "creators' reports" },
  quotes: []
}
```

`recurrence` and `provisional` are present on a keep line and absent on the others, under decision 8's recommendation. `policy` is present on change and what-not-to-copy lines and absent on keep lines. `quotes` is empty on every line except a Keep line that carries the hook sentence. Amended 2026-12-19: a catchphrase line's text holds the 5-word match. No field holds a longer transcript excerpt.

## Illustration

Fictional. Ten selected videos, all readable. Reference titles are `Fictional tape 1` through `Fictional tape 10`. None of those titles contains the tokens below.

The caller supplies a keep flag named `questionEarly`, with `text` `Main question early` and kind `measured`, set true on eight videos and false on two. The function counts those eight. It does not read the transcripts to decide the flag. The line, under decision 3's recommendation, is the supplied text plus the count: `Main question early, seen in 8 of 10 videos · recurrence high (provisional)`. Kind is `measured` because the caller set that, and the function does not change it. The name `questionEarly` is not turned into the sentence. Evidence is those eight ids. `quotes` is `[]`.

Seven of the ten titles contain `you`. Keep line: `Titles address the viewer ("you"), seen in 7 of 10 videos · recurrence medium (provisional)`. If five of those seven sit in the most-viewed group and two in the newest group, the line adds `and in 5 of 5 most viewed in the last 12 months vs 2 of 5 newest`.

Videos `fict0000001` and `fict0000002` share the five tokens `blue kettle whistles at noon`, starting at 12 seconds and 40 seconds. What-not-to-copy line id `catchphrase-1`: `Repeated in 2 videos: "blue kettle whistles at noon". If your channel copies this, it will look like this line.` Evidence is the two ids, the two titles, and the two start seconds. The JSON contains that 5-word match and no longer transcript excerpt.

A title frame the existing signal already reports at 14 of 27 titles is a change line. A largest thumbnail family at 11 of 18 measured thumbnails is a change line. A family at 8 of 18 is not. A frame at 7 of 27 is not.

A second fixture has ten selected videos. `fict0000001` through `fict0000005` are readable and share `blue kettle whistles at noon`. `fict0000006` through `fict0000010` have status `no captions` and no transcript. `readable` is 5. `transcriptsNotMeasured` is `Not measured: transcripts for 5 of 10 selected videos. 6 needed.` There is no catchphrase line and no recurrence from that window. The five readable videos have `readable: true` and no status. The other five have status `no captions`.

## Wording

Correlation, never cause. Counts are `seen in N of M`. A keep level is `recurrence high (provisional)`, `recurrence medium (provisional)`, or `recurrence low (provisional)`, next to that count.

The command still prints the selection lines already on main, including `Selected for a breakdown. No claim about why a video was watched.` This spec does not change those lines.

No prediction of views or revenue. No viral score. No ranking of channels. Public titles identify videos. Descriptions are not quoted.

## Files

Implementation, in a later pull request, not this one:

- `src/signals/breakdown.ts` — `buildBreakdown`. The selection functions stay in `src/signals/breakdown-selection.ts`.
- `src/breakdown-run.ts` — after the list is emitted, the read described above, then the pure function, then the Markdown or JSON. `--confirm` follows decision 1.
- `src/cli.ts` — `--json` on `breakdown`. The help text that says this command does not read transcripts is updated when the read exists. A channel argument stays refused.
- `src/config.ts` — the recurrence cuts 0.80, 0.65 and 0.50, `provisional: true`, and the readable floor 6. These are the PRD's levels and section 9's floor. They are not a new threshold. The implementation does not set `provisional` to false.
- `src/explain.ts` — an entry for this breakdown: the three parts, the recurrence cuts, the provisional mark, the readable floor, the 5-word rule, the policy section and evidence level on change and what-not-to-copy lines, empty quotes until #28, and that the function does not read and does not call a model. The selection entry stays. The implementation merges `main` first. `src/explain.ts` and `src/config.ts` are files where two branches collide.
- Tests on fictional fixtures, including the cases below.

This pull request does not add those files. It does not change `src/`.

The channel teardown's existing change lines, in `src/report/`, stay as they are. They already fire on the 30% title frame and the 50% thumbnail family, without a policy section. #11 does not edit `src/report/` to add one. The breakdown JSON is the output that carries the policy section and the evidence level. Wiring that JSON into the HTML report is R8.

`skills/channel-breakdown/` is not edited. It still must not write a transcript breakdown. `break_down_channel` is not added.

## Misleading results it must not produce

Each one is a test on a fictional fixture. Where the expected value depends on a decision, the test asserts the maintainer's choice. Until that choice is made, that test is not written.

1. **Quiet.** Ten selected videos, all readable, no title with `you` at half the set, no title frame at the existing share, no thumbnail family at the existing share, no shared five-token window, no labels and no keep flags. Keep is `No clear pattern.` Change is `No change line.` What not to copy is `No signature element found.` The not-measured sentences for the rows this spec does not compute are present. No recurrence word appears on an absent line. `quotes` is empty. `patternsTried` is 1, the title trait `you`, and `patternsShown` is 0. Change rows are not in that count.
2. **A single video is not a pattern.** The five tokens `blue kettle whistles at noon` occur in one transcript only. No catchphrase line. A four-token overlap across two transcripts is not a line. The same five tokens twice inside one transcript still count as one video.
3. **Below half.** A supplied keep flag set true on 4 of 10 readable videos is not a keep line. That flag name is tried. With the title trait, `patternsTried` is 2 when no title has `you` at half the set. The flag line is not shown. No level is printed for it.
4. **Recurrence boundaries.** 8 of 10 is high, 7 of 10 is medium, 6 of 10 is low, 5 of 10 is low, 4 of 10 is not shown. 13 of 20 is medium. 64 of 100 is low. 80 of 100 is high. 79 of 100 is medium. Every shown keep line contains `(provisional)`. The comparison uses the unrounded ratio.
5. **Below 6 readable.** The second illustration fixture: five readable videos share `blue kettle whistles at noon`, and five have status `no captions`. `transcriptsNotMeasured` is `Not measured: transcripts for 5 of 10 selected videos. 6 needed.` There is no catchphrase line and no recurrence from that window. A title `you` line can still appear, because it is not a transcript pattern. A keep flag on the five readable videos is not shown and is not in `patternsTried`, because a keep flag is a transcript pattern. The title trait `you` is still in `patternsTried`.
6. **No quote and no transcript in the output.** The window `blue kettle whistles at noon` is absent from the markdown, the JSON, the line ids, and the saved file. `quotes` is `[]` on every line. The saved JSON has no transcript field and no segments. Evidence may carry video ids, public titles, and start seconds.
7. **A caller string cannot smuggle the window.** A `premise`, a `beatOrder`, a `signature`, a `layout`, and a keep flag `text` or name, each set equal to those five tokens, are dropped. No line prints them. The same five tokens in one of those fields does not form a script-skeleton line, a premise line, a signature line, a layout line, or a keep line.
8. **Change lines carry policy.** Every shown change line and every shown what-not-to-copy line has the section and the evidence level from the table above. A keep line has no policy field. A title frame at the existing share names Generic or Repetitive Content and creators' reports. A frame below that share is absent. A thumbnail family below its share is absent. Fewer than 10 measured thumbnails produces no thumbnail change line, because the thumbnail signal is not measured. Neither line says the reference channel will be penalised or breaks a rule. A `signature` value is not copied into the layout row.
9. **Script skeleton is counted, not written.** The same beat-order label on enough videos, under decision 4, is one change line, kind `measured+judgment`. Four of ten, under the recommendation, is not a line. No `beatOrder` values at all: no script-skeleton line, and that row is not in `patternsTried`, because `patternsTried` is keep rows only. The function has no model argument. A test that passes a recording caller asserts the function never calls it.
10. **One channel is not a trend.** A label that says the format is crowded does not produce a trend line. The not-measured sentence for that row is present.
11. **No `--mine`, no frames, no pictures.** No name or handle line. No character line without a signature label. The thumbnail change line's evidence has ids and titles only. A recording frame reader and a recording thumbnail downloader are not called.
12. **The read is after the list, and only for the selection.** A recording transcript reader is not called before the selection text is emitted. It is not called for an id outside `order`. It is not called for an id that already has a usable transcript on the snapshot. It is not `pickSpread`. With `--confirm`, under decision 1's recommendation, it is not called at all. A `Refused` on the second video does not fetch the third.
13. **Wording.** The three parts have none of the banned words, do not predict views or revenue, and do not carry "Unbox estimate · not YouTube data". Shown keep lines carry the provisional recurrence. The fixed change sentence is present on shown change and what-not-to-copy lines.
14. **Determinism.** The same snapshot, selection, segments, and labels give the same JSON, including catchphrase ids and evidence order.
15. **Evidence belongs to the line.** A keep line for `you` does not cite a selected video whose title lacks the trait. A catchphrase does not cite a video that lacks the window. A title-frame line may cite a video outside the selection, because that signal counts the channel's titles. That video is not passed to the transcript reader.

## Decisions

These are open. The docs state the requirement and leave the choice. Each recommendation is what the illustration uses. None of them is approved until the maintainer decides it. A "duyệt spec" that does not pick one of these leaves that item open, and the implementation waits on it.

The placement of the transcript read is not in this list. It is settled above, under Where the transcript read sits.

1. **How `--confirm` pauses.** Needs the maintainer's decision. Section 14 item 12 restores the pause after the list and before any transcript read. The selection spec says the same. It does not say whether the process waits on stdin.
   - Option A. With `--confirm`, print the list and exit 0. Do not read, and do not write the breakdown JSON. Stderr says `Paused before reading transcripts. Run the same command without --confirm to read them.` Without `--confirm`, print the list and then read.
   - Option B. With `--confirm`, print the list and wait for one line on stdin, then read. A closed stdin exits 2 with an English error and does not read.
   - Recommendation: A. A second run is the continuation. Tests and agents do not need a terminal. Option B is the right choice if the maintainer wants one process to pause and then continue.

2. **The readable floor when the selection is not 10.** Needs the maintainer's decision. Section 9 says "Transcripts for 6 of the 10 videos". `--more` can make a longer list. A short channel can make a shorter one.
   - Option A. At least 6 readable transcripts, whatever the selection size. A list of 4 never meets it. A list of 20 still needs 6, not 12.
   - Option B. At least 6, and at least 60% of the selected videos. A list of 20 needs 12. A list of 4 never meets it.
   - Option C. At least 60% of the selected videos. A list of 4 with 4 readable meets it.
   - Recommendation: A. The table states a count of 6. `--more` is a deeper read, and it does not raise the floor. A short list stays not measured for transcript patterns until 6 transcripts exist.

3. **Keep lines other than the title trait `you`.** Needs the maintainer's decision. The PRD's keep examples include a main-question time, a words-per-minute band, and a late turn. Those numbers are not in `src/config.ts`. Defining them is R4's measurement, which this spec does not take on.
   - Option A. The only keep line #11 computes is the title trait `you` on the selected videos, plus the title frame and thumbnail family as change lines, plus catchphrases as what not to copy. The other keep examples wait for R4.
   - Option B. The function also counts keep flags the caller supplies, one keep line per flag name. The caller supplies the display `text` and the kind. The function counts the true flags and prints that text and that kind. It does not turn the name into a sentence, does not decide the cutoffs, and does not upgrade the kind. The count is of the flags, not a measurement this function made from the snapshot. With no flags, those lines are absent.
   - Option C. Encode the example numbers as proposed thresholds: main question before 0:35, narration 160–190 words per minute, late turn at 77–84% of runtime.
   - Recommendation: B. The issue's goal is to turn per-video analysis into lines. The examples show the sentence shape. They are not a threshold table. Option C would invent the cuts the PRD does not set.

4. **The floor for a change row that has no percent of its own.** Needs the maintainer's decision. Title frames stay at 30% of titles. Thumbnail families stay at 50% of measured thumbnails. The script-skeleton row says "repeated in most videos". The premise row and the reading-out row do not give a percent. Section 9's half is written for a keep pattern.
   - Option A. The same half as keep, of readable videos. Below it, the row is not shown. "Most" means that half.
   - Option B. Any count of 1 or more is shown, with `seen in N of M`.
   - Option C. Title frame and thumbnail family keep their existing floors. The other change rows use option A's half.
   - Recommendation: C. It does not move a threshold that is already on main. One labelled video does not become a change line for the channel.

5. **What a 5-word sequence is.** Needs the maintainer's decision. The PRD says "shared 5-word sequences between transcripts" and does not say how a word is cut.
   - Option A. The token rule under What not to copy: whitespace, lowercase, punctuation stripped from the ends, stopwords kept, order kept, no stemming.
   - Option B. The same, but drop stopwords before taking five tokens, so a function-word opening does not match.
   - Option C. Case-sensitive, punctuation kept, so `Noon` and `noon` differ.
   - Recommendation: A. An opening line is often function words. Dropping them (B) would miss the lines this row is for. The match is still five tokens in order, in at least two videos.

6. **How many videos make a catchphrase, and a signature label.** Needs the maintainer's decision. Section 9's half is for a keep pattern. This part "lists each one found". "Repeated" means more than one video.
   - Option A. At least two readable videos for a catchphrase. At least two selected videos for the same signature label. The line still says `seen in N of M`. A sequence in one video is not listed.
   - Option B. The keep floor: at least half of the readable videos. Two of ten is not listed.
   - Recommendation: A. The PRD lists each signature it finds, and it gives the half-floor to keep only. A line at two of ten is a small count with its evidence, not a recurrence level.

7. **Series names.** Needs the maintainer's decision. The PRD says code finds "repeated named phrases in titles and transcripts" and does not say what a named phrase is.
   - Option A. Do not compute the row. Print `Not measured: series names. A named phrase is not defined.`
   - Option B. A sequence of two or more words shared by at least two selected titles, case-insensitive, not only function words. Transcripts are not used, so the row does not quote. The words are title words.
   - Recommendation: A. Option B invents a detector the PRD does not state, and it repeats title words for a purpose other than identifying one video. Catchphrases already cover verbatim repetition in transcripts, without printing the words.

8. **Recurrence on change and what-not-to-copy lines.** Needs the maintainer's decision. The issue and the R3 keep paragraph put the level on keep lines. R8's summary also names a level on change lines and on what-not-to-copy lines. R8 is a later issue.
   - Option A. Keep lines only. Change and what-not-to-copy lines have `seen in N of M` and no recurrence level.
   - Option B. The same three levels and the provisional mark on every shown line in all three parts.
   - Recommendation: A. This issue's done-when test is the keep boundaries. Putting the level on the other parts is R8's spec, where the summary is defined.

9. **Where the JSON file is written.** Needs the maintainer's decision. The PRD says a JSON file on the user's machine. It does not give a path.
   - Option A. `<cache dir>/breakdowns/<channel id>.json`, using the cache directory the reader already uses. The path is printed on stderr. The next run of that channel overwrites the file. `--json` prints the same object to stdout.
   - Option B. Only stdout when `--json` is set. No file unless the user passes a path.
   - Option C. A required `--out <file>` and no default path.
   - Recommendation: A. R5 needs a saved breakdown without a second flag. The cache stays on the machine, which is where section 11 already puts transcripts and reports. The file contains no transcript.
