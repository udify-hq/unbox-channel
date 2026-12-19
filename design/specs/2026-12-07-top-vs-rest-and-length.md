# Spec: length, and top videos vs the rest

- Issue: #7
- PRD: R1 (Length), section 7 (Top videos vs the rest), section 9 (minimums), section 13 (zero patterns on shuffled data)
- Depends on: [2026-12-07-outperformer-label.md](2026-12-07-outperformer-label.md) (defines a top video)
- Used by: title forms (#5), topic groups (#6), thumbnail patterns (#40), comment themes (#39), next video ideas (#38)
- Status: approved by the maintainer on 2026-12-07 (#49)

This spec defines one comparison that every "more common among top videos" line in Unbox goes through, and the length part of R1, which is its first user.

## Part 1. Top videos vs the rest

### Groups

From the usual-level part, on the channel's whole history (never the 10 breakdown videos):

- **Top videos:** measured videos labelled "outperformer (provisional)" (ratio ≥ 3.0× as printed).
- **The rest:** measured videos below 3.0×.
- Videos with no ratio are in neither group and are counted under Limits ("12 videos have no ratio and are not compared").

Minimum (section 9): 3 top videos and 10 others. Below it, the whole comparison is "Not measured: 2 top videos and 31 others, 3 and 10 needed".

### Traits

A trait is a yes/no question asked of every video in both groups, computed by code from the snapshot (for example "title contains a number", "length above the channel's median", "in topic group 3"). Each signal module exports its traits as `{ id, label, has: (video) => boolean | undefined }`; `undefined` means "unknown for this video" (no thumbnail, no length), and such a video is left out of that trait's counts only.

A trait whose answer is the same for every compared video is not tried (it cannot differ), and is not counted as tried.

### Rule

A trait is reported as **"more common among top videos (provisional)"** when all hold:

1. At least 3 top videos have it (`TOP_VS_REST.minTopWithTrait`).
2. `share(top) − share(rest) ≥ 20` percentage points (`TOP_VS_REST.minDifferencePoints`).
3. It passes a permutation test: the top/rest labels are shuffled S times (S = 1,000 as in the PRD, more when many traits are tried, below) among the compared videos, with a fixed seed, and the shuffled difference is at least the real difference in few enough shuffles (below).

**p-value:** `p = (1 + shuffles with difference ≥ real) / (1 + S)`.

**Correction for the number of traits tried (decided 2026-12-07).** The PRD's rule is "larger in at least 95% of shuffles", which is p ≤ 0.05 for each trait. With 20 traits tried on a channel with no real pattern, about one would pass by chance, and section 13 requires zero patterns on shuffled data before a release. Rule: apply Holm's correction across all traits tried in one comparison (sort p-values ascending; the i-th of m passes if p ≤ 0.05 / (m − i + 1) and every smaller p passed).

**Enough shuffles for the traits tried.** The smallest possible p is `1 / (shuffles + 1)`, and with Holm the first trait needs `p ≤ 0.05 / m`. So the number of shuffles is `S = max(1,000, ceil(2 × m / 0.05))`, that is 40 per trait: 1,000 up to 25 traits, 4,000 for 100 traits. Without this, past about 50 traits nothing could ever pass and the report would say "no trait is clearly more common" for a reason that is not about the data. The cost is small (a shuffle is a pass over a few hundred booleans). The report prints "N traits tried; significance corrected for N" so the reader sees it.

Only the "more common among top videos" direction is reported, as the PRD says. Traits less common among top videos are not reported (that would double the traits tried for little use).

**Randomness:** a small seeded generator (mulberry32) in `src/stats.ts`, seed `TOP_VS_REST.seed` (fixed constant), shuffles by Fisher–Yates. The shuffle order depends only on the seed and the video order (snapshot order), so the same snapshot always gives the same p-values. Each trait uses the same shuffles.

### Output

For each reported trait: "Title contains a number: 4 of 5 top videos vs 6 of 22 others · more common among top videos (provisional)". Under it, the top videos that have it, as evidence (title and ratio). Then always: "9 traits tried, 1 more common among top videos (significance corrected for 9 tries)." When none passes: "No trait is clearly more common among top videos (9 tried)." That line is printed, never hidden (principle 6).

JSON: `topVsRest: { measured, notMeasured?, top: number, rest: number, tried: number, traits: [{ id, label, top: [n, of], rest: [n, of], differencePoints, p, reported, evidence: [videoId] }] }`. All tried traits are in JSON with their p-values so calibration can check them; only `reported: true` ones reach the report.

Wording: "more common among top videos", "N of M top videos vs K of L others". Never "drives", "works", "makes", "because".

### Configuration

```ts
export const TOP_VS_REST = { minTop: 3, minRest: 10, minTopWithTrait: 3, minDifferencePoints: 20, minShuffles: 1000, shufflesPerTrait: 40, alpha: 0.05, seed: 20261207, correction: "holm" } as const;
```

## Part 2. Length

Measured on long-form videos with a known length (Shorts and unknown lengths are already left out and counted).

- **Distribution:** shortest, the range most videos sit in (the 25th and 75th percentiles), median, longest, printed as clock times. The sentence says "most are between" those two ends. Amended 2026-12-19 (#204).
- **Per period:** median length per period. A period is a calendar quarter when at least 80% of long-form videos have an exact date (API key, or enough sampled pages); otherwise blocks of 10 videos by upload order ("videos 1–10, oldest"), because no-key mode has no dates for most videos. The heading says which.
- **Top vs rest:** the median length of top videos and of the rest, side by side (no test, descriptive), plus two traits sent to Part 1: "longer than the channel's median length" and "shorter than the channel's 25th percentile".

Minimum: the channel teardown minimum of 10 long-form videos with a length (section 9); below it, the distribution is still printed but per period and top-vs-rest say "Not measured". A period with fewer than 3 videos shows "n/a".

## Files

- `src/stats.ts`: `quantile`, `mulberry32`, `shuffle`, `permutationP`, `holm`.
- `src/signals/top-vs-rest.ts`: groups, the rule, output.
- `src/signals/length.ts`: distribution, periods, length traits.
- `src/config.ts`, `src/explain.ts` (entries `top-vs-rest`, `length`).

## Misleading results it must not produce

Tests on fictional fixtures:

1. **Shuffled labels:** a fixture with a strong trait among top videos, with the outperformer labels reassigned at random (fixed seed), reports zero traits. A second check reassigns the labels with 200 different seeds and asserts that few of them report any trait: the corrected error rate is 5%, so about 10 of 200 are expected, and the test allows up to 16 for sampling noise; this is what section 13's "zero on shuffled data" can promise for a test that uses chance.
2. **Pattern-free channel:** 60 videos whose traits are independent of views report zero traits.
3. **Real pattern found:** a fixture where 5 of 6 top videos and 4 of 40 others have a number in the title reports that trait, with p below the corrected threshold.
4. **Fewer than 3 top videos with the trait:** 2 of 3 top vs 0 of 30 others is not reported, even with a large difference.
5. **Below the minimum:** 2 top videos gives "Not measured" with the counts.
6. **Unknown values:** a trait unknown for some videos counts only the known ones, and says "of N" with the right N.
7. **Constant trait:** not tried and not counted.
8. **Determinism:** two runs give identical JSON, p-values included.
9. **Many traits:** a fixture with 120 traits tried and one strong real trait reports it (the shuffle count grows to 4,800), and the report prints the shuffle count.
10. **Length periods:** a no-key fixture uses blocks of 10; an API fixture with dates uses quarters.

## Decisions

1. Holm correction across the traits tried, with the shuffle count growing with them. Decided by the maintainer on 2026-12-07.

## Calibration

Calibration (#17) will report, per channel, how many traits pass on real data and on shuffled data, before and after.
