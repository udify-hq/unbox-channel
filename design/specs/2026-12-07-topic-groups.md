# Spec: topic groups

- Issue: #6
- PRD: R1 (Topic groups), R7 (a topic is a group measured over several videos), R8 (headline, inflection before/after), section 8 (group names are judgment)
- Depends on: [2026-12-07-outperformer-label.md](2026-12-07-outperformer-label.md), [2026-12-07-top-vs-rest-and-length.md](2026-12-07-top-vs-rest-and-length.md)
- Status: approved by the maintainer on 2026-12-07 (#49)

## What is measured

Long-form videos are put into **groups** by shared keywords in their titles, with descriptions used only to confirm a keyword. Per group: video count, median views, median ratio to the usual level, and how many of its videos are outperformers (provisional). Reports say "group", never "cluster". Code makes the groups; the agent may give each a name (judgment), shown next to its keywords, never instead of them.

## Keywords

For each long-form video:

1. **Title keywords:** words of the title, lowercased, minus `STOPWORDS`, minus numbers, minus words of 2 letters or fewer; a plural "-s" / "-es" is stripped when the stripped form also occurs in the channel's titles ("radios" → "radio"). No other stemming. Amended 2026-12-19 (#203): a trailing contraction is removed before the stopword check, so `here's`, `that's` and `don't` are not keywords. Catchphrase matching still uses the original word.
2. **Description keywords:** words of the description's first 300 characters, cleaned the same way, kept only when the word is also a title keyword of at least one video of the channel and appears in fewer than 30% of the channel's descriptions. This lets "radio" in a description confirm a radio video whose title says "receiver", and keeps boilerplate ("subscribe", "patreon", the channel's name) out.

A video's keyword set is the union. A video with no keyword is counted as "no keyword".

## Candidate topics

A keyword is a **candidate** when it is in at least 3 videos (`TOPICS.minVideos`) and in at most 40% of the channel's videos (`TOPICS.maxShare`): a word in almost every video is the channel's subject, not a topic.

Two candidates are **merged** when the sets of videos that have them overlap with Jaccard ≥ 0.6 ("crystal" and "set" on a channel with several crystal-set videos). Merging repeats until no pair passes, comparing candidates in a fixed order (by video count descending, then alphabetically). A merged topic keeps all its keywords, shown as "crystal · set".

## Groups

Each video belongs to one group at most, so that medians are not counted twice:

1. Sort topics by number of videos, descending, then by first keyword alphabetically.
2. Walk the list; each topic takes the videos that have one of its keywords and are not yet in a group.
3. A topic left with fewer than 3 videos is dropped; its videos return to the pool and can be taken by a later topic.
4. Videos in no group are "other" and counted.

At most 12 groups are shown (`TOPICS.maxGroups`); further groups are folded into "other" and the count says so.

## Per group

- Videos: count, and "N of M long-form videos".
- Median views.
- Median ratio and outperformers: from the usual-level part, over the group's videos that have a ratio; shown only when at least 3 of them have one, else "n/a (2 with a ratio)". Labelled "Unbox estimate · not YouTube data".
- Outperformers: "2 of 7 at 3.0× or more (provisional)".
- Newest and oldest upload in the group (date, or position in upload order).
- Evidence: the videos (titles identify them).

## Traits sent to top vs rest

`topic:<id>` for every group: "in this group". Reported lines read "Group 'crystal · set': 3 of 5 top videos vs 2 of 30 others · more common among top videos (provisional)". This is the only way a group is called more common among top videos; a high median ratio alone is shown as a number, without a label.

## Output

```
## Topic groups

Groups by shared title keywords. 27 long-form videos: 19 in 5 groups, 8 other.
Median ratio: Unbox estimate · not YouTube data.

| Group (keywords) | Videos | Median views | Median ratio | Outperformers (provisional) |
|---|---|---|---|---|
| radio · crystal | 6 | 11,400 | 1.9× | 2 of 5 |
| power · bank | 4 | 6,100 | n/a (2 with a ratio) | n/a |
```

When no group passes: "No clear group: titles share no keyword in 3 or more videos." The agent's name, when given, is printed as `radio · crystal — "early radio builds" (judgment)`.

JSON: `topics: { measured, groups: [{ id, keywords, videos: [videoId], medianViews, medianRatio?, withRatio, outperformers }], other, notMeasured? }`.

Minimum: the channel teardown minimum of 10 long-form videos; below, "Not measured".

## Configuration

```ts
export const TOPICS = { minVideos: 3, maxShare: 0.4, mergeJaccard: 0.6, descriptionMaxShare: 0.3, descriptionChars: 300, maxGroups: 12 } as const;
```

## Files

`src/signals/topics.ts`, `src/config.ts`, `src/explain.ts` (entry `topic-groups`).

## Misleading results it must not produce

Tests on fictional fixtures:

1. **No shared keywords:** 20 titles with all different content words give "No clear group".
2. **Channel subject is not a topic:** a channel where "repair" is in 90% of titles does not get a "repair" group.
3. **Boilerplate description:** every description ends "Subscribe for weekly repairs"; no group is built from it.
4. **Description confirms:** a video titled "Restoring a 1930s receiver" with "radio" in its description joins the "radio" group when "radio" is a title keyword elsewhere.
5. **No double counting:** group sizes plus "other" equal the number of long-form videos.
6. **Small groups:** a keyword in 2 videos makes no group.
7. **Fewer than 3 ratios in a group:** a group with 2 videos that have a ratio shows "n/a", never a median of 2.
8. **Determinism:** the same snapshot gives the same groups, ids and order; shuffling the order of the snapshot's keyword discovery does not change the groups (the order is fixed by counts and alphabet).
