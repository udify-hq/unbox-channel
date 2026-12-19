import { TOP_VS_REST } from "../config.ts";
import { holm, mulberry32, shuffle } from "../stats.ts";
import type { ChannelSnapshot, Video } from "../types.ts";
import type { Trait } from "./traits.ts";
import type { UsualLevel } from "./usual-level.ts";

/**
 * Top videos vs the rest (PRD section 7). Spec: design/specs/2026-12-07-top-vs-rest-and-length.md.
 * Top videos are the measured videos labelled "outperformer (provisional)"; the rest are the other measured videos.
 * A trait is "more common among top videos (provisional)" when at least 3 top videos have it, the difference in
 * shares is at least 20 points, and it passes a permutation test corrected for the number of traits tried (Holm).
 * Pure: snapshot, usual level and traits in, numbers out. The shuffles come from a fixed seed.
 */

export interface TraitResult {
  id: string;
  label: string;
  phrase: string;
  judgment: boolean;
  /** [videos with the trait, videos whose answer is known] among top videos. */
  top: [number, number];
  rest: [number, number];
  differencePoints: number;
  p: number;
  reported: boolean;
  /** Top videos that have the trait, by ratio descending. */
  evidence: string[];
}

export interface TopVsRest {
  measured: boolean;
  notMeasured?: string;
  top: number;
  rest: number;
  /** Measured-or-not videos that have no ratio and are in neither group. */
  noRatio: number;
  tried: number;
  shuffles: number;
  /** Every tried trait, in the order given; only `reported` ones reach the report. */
  traits: TraitResult[];
}

/** Numeric floors are `number` so comment themes can pass minRest 5. The default stays TOP_VS_REST, whose minRest is 10. */
type Cfg = { [K in keyof typeof TOP_VS_REST]: (typeof TOP_VS_REST)[K] extends number ? number : (typeof TOP_VS_REST)[K] };

const PERMUTATION_EPS = 1e-12;

/**
 * Same one-sided count as shuffling the top/rest labels and recomputing each trait.
 * When every trait leaves the same videos unanswered, the count depends only on how
 * many of a trait's videos land in the top group, so each shuffle walks the videos
 * that were labelled top instead of every trait. The random draws are the same
 * Fisher–Yates sequence as `shuffle` with this seed. Traits with different
 * unanswered videos keep the direct loop.
 */
function permutationAtLeast(answers: (boolean | undefined)[][], labels: boolean[], observed: number[], shuffles: number, rand: () => number): number[] {
  if (answers.length === 0) return [];
  return sharedKnown(answers) ? sparsePermutationAtLeast(answers, labels, observed, shuffles, rand) : directPermutationAtLeast(answers, labels, observed, shuffles, rand);
}

function sharedKnown(answers: (boolean | undefined)[][]): boolean {
  const first = answers[0]!;
  for (let k = 1; k < answers.length; k++) {
    const row = answers[k]!;
    for (let i = 0; i < first.length; i++) if ((row[i] === undefined) !== (first[i] === undefined)) return false;
  }
  return true;
}

function directPermutationAtLeast(answers: (boolean | undefined)[][], labels: boolean[], observed: number[], shuffles: number, rand: () => number): number[] {
  const atLeast = new Array<number>(answers.length).fill(0);
  for (let s = 0; s < shuffles; s++) {
    const shuffled = shuffle(labels, rand);
    for (let k = 0; k < answers.length; k++) if (traitDifference(answers[k]!, shuffled) >= observed[k]! - PERMUTATION_EPS) atLeast[k]!++;
  }
  return atLeast;
}

function traitDifference(answers: (boolean | undefined)[], labels: boolean[]): number {
  let th = 0, tk = 0, rh = 0, rk = 0;
  for (let i = 0; i < answers.length; i++) {
    if (answers[i] === undefined) continue;
    if (labels[i]) {
      tk++;
      if (answers[i]) th++;
    } else {
      rk++;
      if (answers[i]) rh++;
    }
  }
  return tk && rk ? th / tk - rh / rk : Number.NaN;
}

/** Smallest top-group hits whose difference is at least the observed one, for a fixed known-top count. */
function minimumTopHits(observed: number, topKnown: number, positives: number, known: number): number {
  const restKnown = known - topKnown;
  if (!topKnown || !restKnown || Number.isNaN(observed)) return 0x7fffffff;
  const passes = (hits: number) => hits / topKnown - (positives - hits) / restKnown >= observed - PERMUTATION_EPS;
  const highest = Math.min(topKnown, positives);
  if (!passes(highest)) return 0x7fffffff;
  if (passes(0)) return 0;
  let low = 0;
  let high = highest;
  while (low + 1 < high) {
    const mid = (low + high) >> 1;
    if (passes(mid)) high = mid;
    else low = mid;
  }
  return high;
}

function sparsePermutationAtLeast(answers: (boolean | undefined)[][], labels: boolean[], observed: number[], shuffles: number, rand: () => number): number[] {
  const traits = answers.length;
  const videos = labels.length;
  const known: number[] = [];
  const first = answers[0]!;
  for (let i = 0; i < videos; i++) if (first[i] !== undefined) known.push(i);
  const knownCount = known.length;
  const positives: number[] = [];
  const counts = new Uint32Array(videos);
  for (let k = 0; k < traits; k++) {
    let hits = 0;
    const row = answers[k]!;
    for (let i = 0; i < videos; i++) if (row[i] === true) {
      hits++;
      counts[i]!++;
    }
    positives.push(hits);
  }
  const offsets = new Uint32Array(videos + 1);
  for (let i = 0; i < videos; i++) offsets[i + 1] = offsets[i]! + counts[i]!;
  const inverted = new Uint32Array(offsets[videos]!);
  const cursor = offsets.slice();
  for (let k = 0; k < traits; k++) {
    const row = answers[k]!;
    for (let i = 0; i < videos; i++) if (row[i] === true) {
      const at = cursor[i]!;
      inverted[at] = k;
      cursor[i] = at + 1;
    }
  }
  const stride = knownCount + 1;
  const minimumHits = new Int32Array(traits * stride);
  minimumHits.fill(0x7fffffff);
  for (let k = 0; k < traits; k++) {
    for (let topKnown = 1; topKnown < knownCount; topKnown++) {
      minimumHits[k * stride + topKnown] = minimumTopHits(observed[k]!, topKnown, positives[k]!, knownCount);
    }
  }

  const original = new Uint8Array(videos);
  for (let i = 0; i < videos; i++) original[i] = labels[i] ? 1 : 0;
  const labelled = new Uint8Array(videos);
  const topHits = new Uint32Array(traits);
  const touched = new Uint32Array(traits);
  const extreme = new Uint32Array(traits);
  const shufflesByTopKnown = new Uint32Array(stride);
  const topVideos = new Uint32Array(videos);

  for (let s = 0; s < shuffles; s++) {
    labelled.set(original);
    for (let i = videos - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const swap = labelled[i]!;
      labelled[i] = labelled[j]!;
      labelled[j] = swap;
    }
    let topKnown = 0;
    let topCount = 0;
    for (let u = 0; u < knownCount; u++) {
      const video = known[u]!;
      if (!labelled[video]) continue;
      topKnown++;
      topVideos[topCount++] = video;
    }
    if (topKnown === 0 || topKnown === knownCount) continue;
    shufflesByTopKnown[topKnown]!++;
    let touchedCount = 0;
    for (let t = 0; t < topCount; t++) {
      const video = topVideos[t]!;
      const end = offsets[video + 1]!;
      for (let p = offsets[video]!; p < end; p++) {
        const trait = inverted[p]!;
        const hits = ++topHits[trait]!;
        if (hits === 1) touched[touchedCount++] = trait;
      }
    }
    for (let t = 0; t < touchedCount; t++) {
      const trait = touched[t]!;
      const needed = minimumHits[trait * stride + topKnown]!;
      if (needed > 0 && topHits[trait]! >= needed) extreme[trait]!++;
      topHits[trait] = 0;
    }
  }

  const atLeast = new Array<number>(traits);
  for (let k = 0; k < traits; k++) {
    let always = 0;
    const row = k * stride;
    for (let topKnown = 1; topKnown < knownCount; topKnown++) if (minimumHits[row + topKnown]! <= 0) always += shufflesByTopKnown[topKnown]!;
    atLeast[k] = extreme[k]! + always;
  }
  return atLeast;
}

export function topVsRest(snapshot: ChannelSnapshot, usual: UsualLevel, traits: Trait[], cfg: Cfg = TOP_VS_REST): TopVsRest {
  const byId = new Map(snapshot.videos.map((v) => [v.id, v] as const));
  const ratioIds = new Set(usual.videos.map((v) => v.id));
  // Compared videos in snapshot order, so the shuffles depend only on the seed and that order.
  const compared: { video: Video; isTop: boolean; ratio: number }[] = [];
  const ratioOf = new Map(usual.videos.map((v) => [v.id, v] as const));
  for (const v of snapshot.videos) {
    const line = ratioOf.get(v.id);
    if (line) compared.push({ video: byId.get(v.id)!, isTop: line.outperformer, ratio: line.ratio });
  }
  const top = compared.filter((c) => c.isTop).length;
  const rest = compared.length - top;
  const base = { top, rest, noRatio: snapshot.videos.length - ratioIds.size, tried: 0, shuffles: 0, traits: [] as TraitResult[] };
  if (!usual.measured) {
    const reason = usual.notMeasured ?? "views relative to the usual level are not measured.";
    return { ...base, measured: false, notMeasured: reason.startsWith("Not measured:") ? reason : `Not measured: ${reason}` };
  }
  if (top < cfg.minTop || rest < cfg.minRest)
    return { ...base, measured: false, notMeasured: `Not measured: ${top} top videos and ${rest} others, ${cfg.minTop} and ${cfg.minRest} needed.` };

  // Answers per trait; a trait answered the same for every known video cannot differ and is not tried.
  const answers = traits
    .map((t) => ({ t, a: compared.map((c) => t.has(c.video)) }))
    .filter(({ a }) => {
      const known = a.filter((x) => x !== undefined);
      return known.some((x) => x) && known.some((x) => !x);
    });
  const m = answers.length;
  const shuffles = Math.max(cfg.minShuffles, cfg.shufflesPerTrait * m);

  const diff = (a: (boolean | undefined)[], group: boolean[]) => {
    let th = 0, tk = 0, rh = 0, rk = 0;
    for (let i = 0; i < a.length; i++) {
      if (a[i] === undefined) continue;
      if (group[i]) {
        tk++;
        if (a[i]) th++;
      } else {
        rk++;
        if (a[i]) rh++;
      }
    }
    return { th, tk, rh, rk, d: tk && rk ? th / tk - rh / rk : Number.NaN };
  };

  const labels = compared.map((c) => c.isTop);
  const real = answers.map(({ a }) => diff(a, labels));
  const atLeast = permutationAtLeast(answers.map(({ a }) => a), labels, real.map((r) => r.d), shuffles, mulberry32(cfg.seed));
  const ps = atLeast.map((n) => (1 + n) / (1 + shuffles));
  const passes = holm(ps, cfg.alpha);

  const results: TraitResult[] = answers.map(({ t, a }, k) => {
    const r = real[k]!;
    const differencePoints = Number.isNaN(r.d) ? 0 : Math.round(r.d * 1000) / 10;
    const reported = r.th >= cfg.minTopWithTrait && r.d * 100 >= cfg.minDifferencePoints - 1e-9 && passes[k]!;
    const evidence = compared
      .filter((c, i) => c.isTop && a[i] === true)
      .sort((x, y) => y.ratio - x.ratio || (x.video.id < y.video.id ? -1 : 1))
      .map((c) => c.video.id);
    return { id: t.id, label: t.label, phrase: t.phrase, judgment: t.judgment === true, top: [r.th, r.tk], rest: [r.rh, r.rk], differencePoints, p: ps[k]!, reported, evidence };
  });
  return { ...base, measured: true, tried: m, shuffles, traits: results };
}

/** Markdown lines for the comparison. "(provisional)" is always printed with a reported trait. */
export function topVsRestLines(r: TopVsRest, titleOf: (id: string) => string): string[] {
  if (!r.measured) return [r.notMeasured!];
  const out: string[] = [];
  for (const t of r.traits.filter((x) => x.reported)) {
    out.push(`- ${t.label}: ${t.top[0]} of ${t.top[1]} top videos vs ${t.rest[0]} of ${t.rest[1]} others · more common among top videos (provisional)${t.judgment ? " · judgment" : ""}`);
    out.push(`  Evidence: ${t.evidence.map(titleOf).join("; ")}`);
  }
  const n = r.traits.filter((x) => x.reported).length;
  out.push(
    n
      ? `${r.tried} traits tried, ${n} more common among top videos (significance corrected for ${r.tried} tries, ${r.shuffles.toLocaleString("en-US")} shuffles).`
      : `No trait is clearly more common among top videos (${r.tried} tried).`,
  );
  if (r.noRatio) out.push(`${r.noRatio} videos have no ratio and are not compared.`);
  return out;
}
