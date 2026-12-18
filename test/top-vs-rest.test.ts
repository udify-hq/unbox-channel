// Channels and videos are invented. No real channel or video is named.
// Spec: design/specs/2026-12-07-top-vs-rest-and-length.md
import assert from "node:assert/strict";
import { test } from "node:test";
import { TOP_VS_REST } from "../src/config.ts";
import { lengthPart, lengthTraits } from "../src/signals/length.ts";
import { topVsRest, topVsRestLines } from "../src/signals/top-vs-rest.ts";
import type { Trait } from "../src/signals/traits.ts";
import { usualLevel } from "../src/signals/usual-level.ts";
import { holm, mulberry32, quantile, shuffle } from "../src/stats.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-01T00:00:00Z");
const id = (i: number) => `vid${String(i).padStart(8, "0")}`;

/** n long-form videos, newest first, one a week; videos in `high` are at 5× a usual level of 10,000. */
const channel = (n: number, high: Set<number>, over: (i: number) => Partial<Video> = () => ({})): ChannelSnapshot => ({
  channel: { id: "UCfictional0000000000000", title: "Fictional" },
  source: "youtube-data-api",
  videos: Array.from({ length: n }, (_, i): Video => ({ id: id(i), title: `Fictional video ${i}`, durationSeconds: 600, views: high.has(i) ? 50_000 : 10_000, publishedAt: new Date(NOW - (40 + 7 * i) * DAY).toISOString(), ...over(i) })),
});
const trait = (tid: string, has: (v: Video) => boolean | undefined): Trait => ({ id: tid, label: tid, phrase: tid, has });
const run = (s: ChannelSnapshot, traits: Trait[]) => topVsRest(s, usualLevel(s, NOW), traits);
const idx = (v: Video) => Number(v.id.slice(3));

/** Top videos at measured positions (5..54 of 60 get a ratio). */
const TOP6 = new Set([8, 15, 22, 29, 36, 43]);

test("stats helpers: seeded generator, shuffle, quantile and Holm", () => {
  const a = mulberry32(7);
  const b = mulberry32(7);
  assert.deepEqual([a(), a(), a()], [b(), b(), b()]);
  assert.deepEqual(shuffle([1, 2, 3, 4, 5], mulberry32(1)).sort(), [1, 2, 3, 4, 5]);
  assert.equal(quantile([1, 2, 3, 4, 5], 0.25), 2);
  assert.equal(quantile([10, 20], 0.5), 15);
  assert.deepEqual(holm([0.01, 0.04, 0.03], 0.05), [true, false, false]);
  assert.deepEqual(holm([0.001, 0.02, 0.04], 0.05), [true, true, true]);
});

test("the thresholds are the ones in the approved spec", () => {
  assert.deepEqual(TOP_VS_REST, { minTop: 3, minRest: 10, minTopWithTrait: 3, minDifferencePoints: 20, minShuffles: 1000, shufflesPerTrait: 40, alpha: 0.05, seed: 20261207, correction: "holm" });
});

test("case 3: a real pattern is found, with its counts and evidence", () => {
  const others = new Set([3, 12, 25, 50]);
  const s = channel(60, TOP6, (i) => ({ title: TOP6.has(i) && i !== 43 ? `Fixing 3 radios ${i}` : others.has(i) ? `Fixing 2 amps ${i}` : `Fixing a radio ${i}` }));
  const r = run(s, [trait("number", (v) => /\d/.test(v.title.replace(/ \d+$/, "")))]);
  assert.equal(r.measured, true);
  assert.equal(r.top, 6);
  const t = r.traits[0]!;
  assert.deepEqual(t.top, [5, 6]);
  assert.equal(t.rest[1], 44);
  assert.equal(t.reported, true);
  assert.ok(t.p < 0.01);
  assert.equal(t.evidence.length, 5);
  const lines = topVsRestLines(r, (x) => x);
  assert.match(lines[0]!, /number: 5 of 6 top videos vs \d+ of 44 others · more common among top videos \(provisional\)/);
  assert.match(lines.at(-2)!, /1 traits tried, 1 more common among top videos \(significance corrected for 1 tries, 1,000 shuffles\)\./);
});

test("case 1: with the top videos placed at random, nothing is reported on the committed placement, and few of 200 placements report anything", () => {
  const withTrait = (v: Video) => idx(v) % 3 === 0;
  const traits = [trait("every-third", withTrait), trait("even", (v) => idx(v) % 2 === 0), trait("first-half", (v) => idx(v) < 30)];
  let anyReported = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const rand = mulberry32(seed);
    const positions = shuffle(Array.from({ length: 50 }, (_, k) => k + 5), rand).slice(0, 6);
    const r = run(channel(60, new Set(positions)), traits);
    if (r.traits.some((t) => t.reported)) anyReported++;
    if (seed === 1) assert.equal(r.traits.filter((t) => t.reported).length, 0, "the committed seed reports nothing");
  }
  // The corrected error rate is 5%; 200 placements give 10 expected, and 16 allows for sampling noise (about 1.5 points).
  assert.ok(anyReported <= 16, `${anyReported} of 200 placements reported a trait`);
});

test("case 2: a channel whose traits are independent of views reports nothing", () => {
  const rand = mulberry32(99);
  const flags = Array.from({ length: 60 }, () => [rand() < 0.5, rand() < 0.3, rand() < 0.7]);
  const s = channel(60, TOP6);
  const r = run(s, [0, 1, 2].map((k) => trait(`t${k}`, (v) => flags[idx(v)]![k])));
  assert.equal(r.traits.filter((t) => t.reported).length, 0);
  assert.match(topVsRestLines(r, (x) => x).join("\n"), /No trait is clearly more common among top videos \(3 tried\)\./);
});

test("case 4: fewer than 3 top videos with the trait is not reported, however large the difference", () => {
  const s = channel(60, new Set([8, 22, 36]));
  const r = run(s, [trait("x", (v) => idx(v) === 8 || idx(v) === 22)]);
  assert.deepEqual(r.traits[0]!.top, [2, 3]);
  assert.equal(r.traits[0]!.reported, false);
});

test("case 5: fewer than 3 top videos is not measured, with the counts", () => {
  const r = run(channel(60, new Set([8, 22])), [trait("x", () => true)]);
  assert.equal(r.measured, false);
  assert.equal(r.notMeasured, "Not measured: 2 top videos and 48 others, 3 and 10 needed.");
});

test("case 6: an unknown answer leaves the video out of that trait's counts only", () => {
  const s = channel(60, TOP6);
  const r = run(s, [trait("x", (v) => (idx(v) === 8 ? undefined : idx(v) % 2 === 0))]);
  assert.equal(r.traits[0]!.top[1], 5);
  assert.equal(r.traits[0]!.rest[1], 44);
});

test("case 7: a trait that is the same for every video is not tried", () => {
  const r = run(channel(60, TOP6), [trait("always", () => true), trait("never", () => false), trait("half", (v) => idx(v) % 2 === 0)]);
  assert.equal(r.tried, 1);
  assert.deepEqual(r.traits.map((t) => t.id), ["half"]);
});

test("case 8: the same snapshot gives identical results, p-values included", () => {
  const s = channel(60, TOP6);
  const traits = [trait("half", (v) => idx(v) % 2 === 0), trait("third", (v) => idx(v) % 3 === 0)];
  assert.equal(JSON.stringify(run(s, traits)), JSON.stringify(run(structuredClone(s), traits)));
});

test("case 9: with 120 traits tried, one strong trait still passes and the shuffle count grows", () => {
  const strong = new Set([...TOP6, 12, 40]);
  const traits = [trait("strong", (v) => strong.has(idx(v))), ...Array.from({ length: 119 }, (_, k) => trait(`noise${k}`, (v) => (idx(v) + k) % 4 === 0))];
  const r = run(channel(60, TOP6), traits);
  assert.equal(r.tried, 120);
  assert.equal(r.shuffles, 4800);
  assert.equal(r.traits.find((t) => t.id === "strong")!.reported, true);
});

/** Direct Fisher–Yates count, the definition the sparse counter has to match. */
function directAtLeast(answers: (boolean | undefined)[][], labels: boolean[], observed: number[], shuffles: number): number[] {
  const diff = (row: (boolean | undefined)[], group: boolean[]) => {
    let th = 0, tk = 0, rh = 0, rk = 0;
    for (let i = 0; i < row.length; i++) {
      if (row[i] === undefined) continue;
      if (group[i]) {
        tk++;
        if (row[i]) th++;
      } else {
        rk++;
        if (row[i]) rh++;
      }
    }
    return tk && rk ? th / tk - rh / rk : Number.NaN;
  };
  const atLeast = new Array<number>(answers.length).fill(0);
  const rand = mulberry32(TOP_VS_REST.seed);
  for (let s = 0; s < shuffles; s++) {
    const shuffled = shuffle(labels, rand);
    for (let k = 0; k < answers.length; k++) if (diff(answers[k]!, shuffled) >= observed[k]! - 1e-12) atLeast[k]!++;
  }
  return atLeast;
}

test("permutation counts match a direct shuffle when unanswered videos are shared and when they are not", () => {
  const s = channel(60, TOP6);
  const usual = usualLevel(s, NOW);
  const ratioOf = new Map(usual.videos.map((v) => [v.id, v] as const));
  const compared = s.videos.filter((v) => ratioOf.has(v.id));
  const labels = compared.map((v) => ratioOf.get(v.id)!.outperformer);
  const shared = [trait("strong", (v) => TOP6.has(idx(v)) || idx(v) === 12), ...Array.from({ length: 40 }, (_, k) => trait(`n${k}`, (v) => (idx(v) + k) % 5 === 0))];
  const split = [
    trait("known-most", (v) => (idx(v) === 8 ? undefined : idx(v) % 2 === 0)),
    trait("known-other", (v) => (idx(v) === 15 ? undefined : idx(v) % 3 === 0)),
  ];
  for (const traits of [shared, split]) {
    const r = run(s, traits);
    const answers = traits.map((t) => compared.map((v) => t.has(v)));
    const observed = answers.map((row) => {
      let th = 0, tk = 0, rh = 0, rk = 0;
      for (let i = 0; i < row.length; i++) {
        if (row[i] === undefined) continue;
        if (labels[i]) {
          tk++;
          if (row[i]) th++;
        } else {
          rk++;
          if (row[i]) rh++;
        }
      }
      return tk && rk ? th / tk - rh / rk : Number.NaN;
    });
    const atLeast = directAtLeast(answers, labels, observed, r.shuffles);
    assert.deepEqual(r.traits.map((t) => t.p), atLeast.map((n) => (1 + n) / (1 + r.shuffles)));
  }
});

test("case 10: length periods are blocks of 10 without dates and quarters with them; length traits are channel-relative", () => {
  const noDates = channel(25, new Set(), (i) => ({ publishedAt: undefined, durationSeconds: 300 + i * 60 }));
  const a = lengthPart(noDates, usualLevel(noDates, NOW));
  assert.equal(a.periodKind, "blocks");
  assert.deepEqual(a.periods.map((p) => p.label), ["videos 1–10 (oldest)", "videos 11–20", "videos 21–25"]);
  assert.equal(a.periods[0]!.medianSeconds, 300 + 19.5 * 60, "oldest block holds the 10 oldest videos");
  assert.deepEqual(a.distribution, { shortest: 300, q25: 660, median: 1020, q75: 1380, longest: 1740 });
  const dated = channel(25, new Set());
  const b = lengthPart(dated, usualLevel(dated, NOW));
  assert.equal(b.periodKind, "quarters");
  assert.ok(b.periods.every((p) => /^\d{4} Q[1-4]$/.test(p.label)));
  const [above, below] = lengthTraits(a);
  assert.equal(above!.has({ id: "x", title: "", durationSeconds: 1100 }), true);
  assert.equal(below!.has({ id: "x", title: "", durationSeconds: 600 }), true);
  assert.equal(above!.has({ id: "x", title: "" }), undefined);
  const twoTop = channel(60, new Set([8, 22]));
  assert.equal(lengthPart(twoTop, usualLevel(twoTop, NOW)).topVsRest, undefined, "below 3 top videos, no top-vs-rest medians");
  const sixTop = channel(60, TOP6);
  assert.deepEqual(lengthPart(sixTop, usualLevel(sixTop, NOW)).topVsRest, { top: 6, rest: 44, topMedianSeconds: 600, restMedianSeconds: 600 });
  const small = channel(9, new Set());
  assert.match(lengthPart(small, usualLevel(small, NOW)).notMeasured!, /9 long-form videos with a known length, 10 needed/);
});

test("the teardown carries length and top vs rest, and explain names every threshold", async () => {
  const { teardownChannel, renderMarkdown } = await import("../src/teardown.ts");
  const { EXPLAIN } = await import("../src/explain.ts");
  const t = teardownChannel(channel(60, TOP6, (i) => ({ durationSeconds: TOP6.has(i) ? 1500 : 600 + (i % 5) * 10 })), { now: NOW });
  assert.equal(t.topVsRest.measured, true);
  assert.equal(t.topVsRest.traits.find((x) => x.id === "length-above-median")!.reported, true);
  const md = renderMarkdown(t);
  assert.match(md, /## Length\n\n60 long-form videos\./);
  assert.match(md, /- Longer than the channel's median length: 6 of 6 top videos vs \d+ of 44 others · more common among top videos \(provisional\)/);
  for (const v of [TOP_VS_REST.minTop, TOP_VS_REST.minRest, TOP_VS_REST.minTopWithTrait, TOP_VS_REST.minDifferencePoints, TOP_VS_REST.minShuffles, TOP_VS_REST.shufflesPerTrait, TOP_VS_REST.alpha]) assert.match(EXPLAIN["top-vs-rest"]!, new RegExp(String(v).replace(".", "\\.")));
  assert.match(EXPLAIN.length!, /80%/);
});
