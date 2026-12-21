# Spec: Patterns without advice, a 3-line summary, and script structure

- Source: the maintainer's review of a breakdown report, 2026-12-21, items 3, 8 and 9
- PRD: G4, principle 7, R3, R4, R7, R8 (amended by this spec)
- Status: approved by the maintainer in the project chat on 2026-12-21, with the recommended answers to the three questions (printed report only; no summary on the share card; provisional thresholds of 3 transcripts and 3 chapters)

Correlation, not cause. Numbers computed by code. No model call. Fictional fixtures only. No version bump.

## A. The report finds patterns and does not advise (item 3)

The maintainer changed the rule on 2026-12-21: Unbox's job is to find the patterns, formulas and habits that go with a channel doing well. Whether to adopt or avoid one is the creator's call. The report does not advise either way.

What changes:

1. **Policy tags leave the pattern lines.** The Channel playbook lines (title frame, thumbnail family, catchphrases, series names, signature elements) print the pattern and its count only. The per-line `Policy: Generic or Repetitive Content (official example)` text is removed from Markdown, HTML, the chat summary and the extension. The JSON keeps `policy` on those lines for agents, unless the maintainer prefers to drop it (question 1).
2. **Ideas are no longer filtered by "stand apart".** Today a next-video idea is withheld when it matches a Change or What-not-to-copy line, which is why the Blueprint looked self-contradictory: a pattern was praised in one place and avoided in another. The `standApart` filter is removed. `standApart` stays on the JSON as an empty list for one release, then goes.
3. **Wording describes, it does not instruct.** `Direction: use the pattern already seen in the stronger videos.` becomes `Pattern in the stronger videos: …`. `In the first 30 seconds, open on a scene.` becomes `Top openings open on a scene (3 of 3).` The Next Video Blueprint and the Channel Blueprint stay: they are prompt kits the creator asked for, built from measured patterns. Their guardrails stay (no reuse of another channel's transcript or titles, no view prediction), because those protect the creator, not advise them.
4. **JSON names.** `change` and `notToCopy` keep their names for one release so the extension and agents do not break. A later release renames them to `patterns` and `signatures`.
5. **PRD.** G4, principle 7 and R3 are amended: the "change to stand apart" part becomes "patterns and signatures", every line still says "seen in N of M" with its evidence, and no line says what to copy or avoid. Principle 3 is unchanged: no cause, no "viral score", no promise of views.

Must not produce: a line that tells the creator to copy or avoid a pattern; a policy verdict on someone else's channel; a promise of views.

## B. Three-line summary at the top (item 8)

A block titled **In short** (Vietnamese: **Tóm tắt**) opens the HTML, the Markdown, the chat summary and the extension panel, above Channel DNA. Three lines, each from a measured field, each with its count:

1. **What the top videos share.** The first that holds: a trait more common among top videos (`Titles that talk to "you": 6 of 6 top videos vs 2 of 12 others`); an opening mark that differs (`Top openings open on a scene: 3 of 3 vs 1 of 3`); the breakout (`One video reached 29.7× the channel's usual views`).
2. **The channel's repeated formula.** The strongest title frame with its count, the usual length range and the upload cadence, in one line.
3. **What viewers ask for most.** The top viewer question or request theme with its count and one sample sentence. When comments were not read: `Comments were not read.`

When a line has nothing measured, it says `No clear pattern yet` and names the reason. The block adds no number that the report does not already compute.

## C. Script structure (item 9)

A new section, **Script structure** (Vietnamese: **Cấu trúc kịch bản**), from the transcripts the breakdown already reads, plus the public description of each selected video. Measured, not judged. It needs at least 3 readable transcripts (provisional floor), otherwise `Not measured` with the count.

Per video, code measures:

| Measure | How |
|---|---|
| Sections | Description chapters (`0:00 Intro` lines) when the description has at least 3; otherwise transcript markers: numbered items (`number 5`, `#3`, `the third`), and turn phrases (`next`, `but here's`, `finally`, `so what`). The source is printed. |
| Section length | Median minutes between section starts. |
| Format | List (numbered items counted up or down), chapters, or one continuous story (no markers). |
| Promise time | First sentence with a promise phrase (`in this video`, `by the end`, `here's why`), as seconds from the start. |
| Re-hooks | Questions or turn phrases after the first 30 seconds, per 5 minutes. |
| Call to action | Position of the first subscribe, comment or like request, as a share of the runtime. |
| Ending | Sign-off with a next-video tease, a summary, or a cut, from the last 60 seconds. |
| Narration pace | Words per minute over the readable transcript. |

Channel level: each measure as `seen in N of M` or a median, then the same top vs bottom comparison the Opening hooks block uses (top 3 vs bottom 3 by ratio to the usual level), named only when the two sides differ.

Evidence: each section count links to its video; a section's opening line may be quoted as one whole sentence with its timestamp, under PRD principle 8. No full script, no line offered for reuse. The Next Video Blueprint's script prompt adds the measured structure (`list of about 7 items, a section every 2–3 minutes, promise by 0:25`).

`--agent-labels` script skeleton stays as the judgment layer on top. Its lines stay marked `judgment`.

Must not produce: a template to copy, a cause ("lists get more views"), a structure claimed from fewer than 3 transcripts, a quote longer than one sentence.

## Questions for the maintainer

1. Policy tags: remove them from the printed report only (the JSON keeps them for agents), or from the JSON too? Recommended: printed report only.
2. Should the summary also appear on the share card? Recommended: no; the card stays about what the creator learned.
3. Script structure thresholds (3 transcripts, 3 description chapters) are provisional until calibration. Is that fine?

## Plan once approved

One pull request per part, in this order: A (wording, filter, PRD), B (summary), C (script structure with its own fictional fixtures and explain entry). Each part gets a plan in `design/plans/` and tests first.
