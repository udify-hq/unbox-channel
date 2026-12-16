# Spec: viewer comment themes, top videos vs the rest

> **Note, 2026-12-16 (#152).** The maintainer dropped every numeric limit on a quote or an excerpt: the transcript limits (25 words, 5 per video, 10% of the transcript, consecutive sections), the R10 limit of 10 consecutive words, the limit of 2 excerpts, and the limit of 10 consecutive words on a description excerpt. A quote is one whole sentence. For a transcript, that is the sentence containing the hook or the section's opening line. For a comment or a description, that is the sentence that carries the theme. There is no model and no number. A transcript quote is never a full script, carries its timestamp and video, and is never offered as a line to reuse. Only a Keep line carries a transcript quote. A comment shows no author name. An @handle or a URL to a user's channel inside the comment is shown as "@…". A theme name is still 1 to 10 words. The text below is the record of the earlier decision and is not rewritten. See [design/specs/2026-12-16-evidence-quotes.md](2026-12-16-evidence-quotes.md).


- Issue: [#39](https://github.com/udify-hq/unbox-channel/issues/39)
- PRD: [R10](../../docs/PRD.md); section 14 item 19; [section 7](../../docs/PRD.md) (the same test as top videos vs the rest, and the number tried is printed); section 9 (20 comments on each of at least 3 top videos and 5 others, otherwise "Not measured"); section 8 (shared-keyword groups and the counts are measured; the theme name is judgment); principles 1, 2, 3, 5, 6 and 8. Principle 8: public comments are cached for 3 days and stay out of the repository, fixtures and reports, apart from excerpts of at most 10 consecutive words and with no author names. R8: the chat summary leaves viewer comment themes out, and when there is no idea the text starts with "No idea with enough evidence".
- Already on main, and not redefined here: the comparison in [2026-12-07-top-vs-rest-and-length.md](2026-12-07-top-vs-rest-and-length.md), the usual level and the outperformer label, and the comment reader in `src/ingest/watch.ts` and `src/ingest/enrich.ts` (first page, most relevant first, top-level comments, author names unread, a kept list cached 3 days, a refusal stops the read). `src/signals/comment-themes.ts` already groups comments and `channel` already prints the section. This pull request does not change that code.
- Not this spec: thumbnail patterns (R11), next video ideas (R7) beyond the sentence "No idea with enough evidence" staying as it is, `--mine` (R9), the chat-summary formatter and the MCP server (issue #41), breakdown quotes (they stay empty), the `watch` command (#30), a live YouTube read, and any edit under `docs/`.
- Status: approved by the maintainer in chat on 2026-12-10, naming head `71c2597` of pull request #136 (squash-merged to `main` as `f85b5d0`). Option A is chosen for questions 1–5. PR #115 closed without merging; [design/plans/2026-12-09-comment-themes.md](../plans/2026-12-09-comment-themes.md) is not this approval.

## What is measured

Public comments, grouped by shared keywords. For each theme, code counts how many kept comments contain the keyword, how many videos those comments come from, and whether the theme is more common among top videos than among the rest.

The comparison is the section 7 rule, through the comparison the approved top-vs-rest spec already defines:

1. At least 3 top videos have the theme.
2. The difference in shares is at least 20 percentage points.
3. The theme passes the permutation test in that spec, including Holm's correction across the themes tried in this part, the fixed seed, and the shuffle count that spec already sets.

The report prints how many themes were tried. The label is "more common among top videos (provisional)" until calibration. This part does not remove that mark.

Top videos and the rest are the groups that comparison already uses, on the channel's whole history. They are the measured videos at or above 3.0× the usual level, and the measured videos below it. They are not the 10 breakdown videos. A video with no ratio is in neither group.

The counts are measured. The agent's name, when one is attached, is judgment. The name never changes a count. The command writes no name and calls no model.

Comments are what some viewers wrote. The section says so. It is not a claim about the audience. It has no score, no view prediction and no revenue.

Wording: "N of M top videos vs K of L others", "more common among top videos (provisional)", "N themes tried". The section does not say a theme makes a video do well. It does not use the banned words in CONTRIBUTING rule 3.

## Minimum

Section 9. The part is measured when at least 3 top videos and 5 others each have 20 kept comments.

A shorter list, a missing list, or comments turned off does not count toward those two numbers. Below the minimum, the themes are not computed and no excerpt is printed. The sentence names the counts and the floors:

`Not measured: 2 top videos and 4 others have 20 comments, 3 and 5 needed.`

When the usual level is not measured, there are no top videos to compare:

`Not measured: views relative to the usual level are not measured, so top videos are not known.`

This part uses its own section 9 row (3 and 5). The main top-vs-rest section keeps its own row (3 and 10). Adding themes does not change how many traits that section tried.

## Excerpts

Up to 2 excerpts per theme. Each excerpt is at most 10 consecutive words of one public comment, with the public title and the video id it comes from. No author name.

Comment text stays in the local cache for 3 days, and on the in-memory snapshot for the run that read it. It does not enter the repository, `examples/`, or a fixture file. The teardown JSON, the breakdown file, the share card and the HTML report do not contain a comments array. The only comment words in a report are those excerpts.

A report holds at most 10 consecutive words of a kept comment, and it holds no author name. The test that locks this is in `test/comment-themes.test.ts`.

## Where the themes appear

**Channel report.** `unbox-channel channel` prints `## Viewer comment themes` after `## Top videos vs the rest` and before `## Limits`. One channel prints it on that channel. With two or more channels, each channel's own teardown includes it. The side-by-side summary does not gain a row for it. The English Evidence block of the HTML report is the English Markdown, so the section is in that block. This issue adds no Vietnamese sentence.

**Chat summary.** The R8 summary leaves viewer comment themes out. When there is no idea, the text starts with `No idea with enough evidence`. This spec does not add themes to that summary, and it does not change that sentence. The files that format the summary stay with issue #41.

**JSON.** `channel --json` includes `commentThemes` on the channel teardown: whether the part was measured, the Not measured sentence when it was not, how many top videos and how many others have 20 comments, how many themes were tried, and for each theme that was tried the keyword, the comment count, the video count, the top and rest counts, whether it was reported, and its excerpts. Excerpts are present only on a reported theme, at most 2, and each `text` is at most 10 words. The comments arrays on the snapshot are not copied onto this object. With two or more channels, the side-by-side JSON does not gain a comment-themes pattern. `teardown_channel` returns the same JSON. It does not become a new tool, and this spec does not edit `src/mcp.ts`.

**Breakdown.** `breakdown` does not gain this heading. Breakdown quotes stay empty.

The first line of the section, when it is printed, is:

`Comments are what some viewers wrote, not the audience. Correlation, not cause.`

A reported theme, before a name is attached:

`- kettle: 14 comments on 4 videos. 3 of 3 top videos vs 1 of 6 others · more common among top videos (provisional).`

Then the tried line, when the part is measured:

`12 themes tried, 1 more common among top videos (significance corrected for 12 tries, 1,000 shuffles).`

When none is reported, the line starts `No theme is clearly more common among top videos` and includes the tried count. That line is printed (principle 6).

## Decisions

Approved by the maintainer in chat on 2026-12-10, naming head `71c2597`. Option A is chosen for questions 1–5. The code on main already follows that choice. A later change to `src/` happens only where a test of that choice fails.

1. **Which command prints the themes.** R10 does not name a command.
   - Option A. `channel` prints the heading, as the "Where the themes appear" section describes. `breakdown` is unchanged.
   - Option B. `breakdown` prints the section. `channel` does not.
   - Chosen: A. Section 7 measures the whole history, and `channel` already prints that comparison.

2. **Which videos' comments a live `channel` reads.** The reader exists. A live fetch today can leave comments off until a later step.
   - Option A. After the snapshot exists, read the first comment page for every measured video already on that snapshot, top videos by ratio descending, then the rest. `--from` does not fetch. The read uses the existing paced fetcher, the 3-day cache, and a stop at the first refusal. It does not stop when the minimum is met.
   - Option B. Use `video.comments` only when the snapshot already has them. A live run does not add a comment read.
   - Chosen: A.

3. **How a shared keyword becomes a theme.** R10 says code groups comments by shared keywords. It does not say what a keyword is, or when a keyword is shared.
   - Option A. One keyword is one theme. Tokens are the topic-group word lists (`words()`, minus stopwords, generic words, digit-only tokens, and tokens shorter than 3 letters). Shared means at least 2 kept comments and at least 2 videos. A keyword on at most 40% of the videos whose comments were read can be a theme.
   - Option B. The same tokens, then merge keywords the way topic groups merge titles.
   - Chosen: A.

4. **How the agent name is attached.** Section 8 says the name is judgment. The command has no model call.
   - Option A. `--comment-theme-names <file.json>` maps a keyword to a name. `teardown_channel` takes the same optional map. With no file, the keyword is printed and there is no name. A name longer than 10 words, a name with a line break, or a name that repeats 4 or more consecutive words of a kept comment, is left off. The counts stay. The name is marked `(judgment)` and does not replace the keyword.
   - Option B. The report shows keywords only. No flag and no map.
   - Chosen: A.

5. **Which 10 words an excerpt uses.** The cap is 2 excerpts of at most 10 consecutive words. The issue does not say which 10 words.
   - Option A. The excerpt starts at the keyword and takes the words after it, up to 10, original casing. Two excerpts prefer two videos. Unreported themes have no excerpt.
   - Option B. The first 10 words of the comment, whether or not they contain the keyword.
   - Chosen: A. The excerpt stays inside 10 consecutive words, and it prints no author name.

## Misleading results a later test must lock

Each one is a test on fictional comments built in memory, in `test/comment-themes.test.ts`. No comment text is written to a fixture file. The tests assert option A, the choice the maintainer made.

1. **Below the minimum.** Fewer than 3 top videos, or fewer than 5 others, have 20 comments. The part is Not measured. The sentence names the counts and the floors 3 and 5. No excerpt is printed. A video with 19 comments does not add to either count.
2. **The section 7 rule, and the tried count.** A keyword that meets the rule is reported with "(provisional)" and "N of M top videos vs K of L others". The tried line names how many themes were tried. A quiet channel, where every shared keyword is about as common in both groups, reports no theme and still prints the tried count.
3. **The cap.** A kept comment has more than 10 words. Markdown and JSON hold at most 10 consecutive words of it, and at most 2 excerpts for that theme. An author display name that the reader does not store is absent from the report.
4. **Where it appears.** The channel Markdown has the heading, and the teardown JSON has `commentThemes`. The chat-summary files and `src/mcp.ts` are not the place that test is added.
