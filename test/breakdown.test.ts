// Channels and videos are invented. No real channel, video, title or transcript is used.
// Spec: design/specs/2026-12-08-breakdown-keep-change.md. Issue #11.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runBreakdownCommand } from "../src/breakdown-run.ts";
import { BREAKDOWN_LINES, THUMBNAILS, TITLE_FRAMES } from "../src/config.ts";
import { EXPLAIN } from "../src/explain.ts";
import type { PageFetcher } from "../src/ingest/pages.ts";
import { readBreakdownTranscript, type BreakdownBrowserSlot } from "../src/ingest/transcripts.ts";
import { buildBreakdown, renderBreakdownParts, type BreakdownEvidence, type BreakdownInput, type BreakdownKind, type BreakdownLine, type BreakdownResult, type BreakdownVideoInput } from "../src/signals/breakdown.ts";
import { selectBreakdown, type BreakdownAppended, type BreakdownSelection, type BreakdownVideo } from "../src/signals/breakdown-selection.ts";
import { thumbnailPart } from "../src/signals/thumbnails.ts";
import { titleForms } from "../src/signals/title-forms.ts";
import type { ChannelSnapshot, TranscriptSegment, Video } from "../src/types.ts";

const NOW = Date.parse("2026-06-01T00:00:00.000Z");
const PHRASE = "blue kettle whistles at noon";
const BANNED = /\b(clone|viral score|viral|safe|guaranteed|secret|formula|what works)\b|makes a video|penalis|penaliz|breaks a rule/i;
const COPIES = "If your channel copies this";
const ING = [
  "Fixing a dead power bank",
  "Making a test lead pair",
  "Building a crystal radio",
  "Repairing a blown fuse holder",
  "Testing a voltage regulator",
  "Fixing a noisy potentiometer",
  "Building a signal generator",
  "Repairing a broken switch",
  "Making a probe tool",
  "Testing a diode bridge",
  "Fixing a cracked circuit board",
  "Building a power supply",
  "Repairing a faulty connector",
  "Making a cable tester",
];

const idOf = (n: number) => `fict${String(n).padStart(7, "0")}`;
const filler = (id: string, count = 20) => Array.from({ length: count }, (_, index) => `${id}w${index}`).join(" ");
const spoken = (id: string, prefix = "") => (prefix ? `${prefix} ${filler(id, 15)}` : filler(id, 20));

const video = (n: number, over: Partial<Video> = {}): Video => ({
  id: idOf(n),
  title: `Amber lantern anchor ${n}`,
  durationSeconds: 600,
  views: 10_000 - n,
  publishedAt: "2026-05-01T00:00:00.000Z",
  ...over,
});

const snap = (videos: Video[], id = "UCfictional0000000000000"): ChannelSnapshot => ({
  channel: { id, title: "Fictional Bench (fictional)" },
  source: "file",
  fetchedAt: "2026-06-01T00:00:00.000Z",
  videos,
});

function selectionOf(videos: Video[], opts: { order?: string[]; most?: string[]; newest?: string[]; appended?: BreakdownAppended[] } = {}): BreakdownSelection {
  const order = opts.order ?? videos.map((item) => item.id);
  const row = (videoId: string): BreakdownVideo => {
    const found = videos.find((item) => item.id === videoId);
    return { videoId, title: found?.title ?? "", ...(found?.views !== undefined ? { views: found.views } : {}), ...(found?.publishedAt ? { publishedAt: found.publishedAt } : {}) };
  };
  const most = opts.most ?? order.slice(0, Math.min(5, order.length));
  const newest = opts.newest ?? order.filter((id) => !most.includes(id)).slice(0, 5);
  return {
    mostViewed: most.map(row),
    newest: newest.map(row),
    order: [...order],
    longForm: videos.length,
    dated: videos.length,
    leftOut: { shorts: 0, unknownLength: 0 },
    ...(opts.appended ? { appended: opts.appended } : {}),
  };
}

const seg = (id: string, prefix = "", start = 12): BreakdownVideoInput => ({ videoId: id, segments: [{ startSeconds: start, text: spoken(id, prefix) }] });
const readableOf = (ids: readonly string[], prefixFor: (id: string) => string = () => "") => ids.map((id) => seg(id, prefixFor(id)));
const run = (videos: Video[], input: BreakdownInput, selection = selectionOf(videos)) => buildBreakdown(snap(videos), selection, input);
const findId = (result: BreakdownResult, id: string) => [...result.keep, ...result.change, ...result.notToCopy].find((line) => line.id === id);
const quotesEmpty = (result: BreakdownResult) => {
  for (const line of [...result.keep, ...result.change, ...result.notToCopy]) assert.deepEqual(line.quotes, []);
};

function hasKey(value: unknown, key: string): boolean {
  if (Array.isArray(value)) return value.some((item) => hasKey(item, key));
  if (value && typeof value === "object") {
    for (const [name, child] of Object.entries(value)) {
      if (name === key || hasKey(child, key)) return true;
    }
  }
  return false;
}

function flags(ids: readonly string[], seen: number, over: { name?: string; text?: string; kind?: "measured" | "judgment" } = {}) {
  const values: Record<string, boolean> = {};
  ids.forEach((id, index) => {
    values[id] = index < seen;
  });
  return [{ name: over.name ?? "questionEarly", text: over.text ?? "Main question early", kind: over.kind ?? "measured", values }];
}

function assertPolicy(line: BreakdownLine, sections: readonly string[], evidenceLevel: "official example" | "creators' reports", kind: BreakdownKind) {
  assert.equal(line.kind, kind);
  assert.deepEqual(line.policy?.sections, [...sections]);
  assert.equal(line.policy?.evidenceLevel, evidenceLevel);
  assert.equal(line.recurrence, undefined);
  assert.equal(line.provisional, undefined);
  assert.deepEqual(line.quotes, []);
  assert.doesNotMatch(line.text, new RegExp(COPIES.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.doesNotMatch(line.text, /recurrence|provisional|penalis|penaliz|breaks a rule|perceptual hash|\bhash\b/i);
}

type Thumb = NonNullable<Video["thumbnail"]>;
function hashOf(seed: number): string {
  let state = (seed * 2654435761) >>> 0;
  let out = "";
  for (let i = 0; i < 16; i++) {
    state = (state * 1103515245 + 12345) >>> 0;
    out += ((state >>> 16) & 15).toString(16);
  }
  return out;
}
const near = (base: string, bits: number) => (BigInt(`0x${base}`) ^ ((1n << BigInt(bits)) - 1n)).toString(16).padStart(16, "0");
const thumb = (hash: string): Thumb => ({ hash, brightness: 0.5, contrast: 0.4, hues: [{ name: "blue", share: 0.4 }], textShare: 0.02, largestShare: 0.1 });

async function withCache<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "unbox-bd-"));
  const previous = process.env.UNBOX_CACHE_DIR;
  process.env.UNBOX_CACHE_DIR = dir;
  try {
    return await fn(dir);
  } finally {
    if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
    else process.env.UNBOX_CACHE_DIR = previous;
  }
}

test("config and explain record the floor, the cuts, empty quotes, and that the function does not read", () => {
  assert.equal(BREAKDOWN_LINES.readableFloor, 6);
  assert.equal(BREAKDOWN_LINES.recurrenceHigh, 0.8);
  assert.equal(BREAKDOWN_LINES.recurrenceMedium, 0.65);
  assert.equal(BREAKDOWN_LINES.recurrenceLow, 0.5);
  assert.equal(BREAKDOWN_LINES.provisional, true);
  assert.equal(BREAKDOWN_LINES.minSeriesVideos, 3);
  assert.deepEqual(
    Object.keys(BREAKDOWN_LINES).sort(),
    ["minSeriesVideos", "provisional", "readableFloor", "recurrenceHigh", "recurrenceLow", "recurrenceMedium"].sort(),
  );
  const text = EXPLAIN.breakdown;
  assert.match(text, new RegExp(String(BREAKDOWN_LINES.readableFloor)));
  assert.match(text, /0\.8/);
  assert.match(text, /0\.65/);
  assert.match(text, /0\.5/);
  assert.match(text, /provisional/);
  assert.match(text, /5-word/);
  assert.match(text, /stopwords/);
  assert.match(text, /not a line to reuse/);
  assert.doesNotMatch(text, /Breakdown quotes stay empty/);
  assert.match(text, /does not read/);
  assert.match(text, /does not call a model/);
  assert.match(text, /at least 3 videos/);
  assert.doesNotMatch(text, /Series names are not measured/);
  assert.match(text, /policy section/);
  assert.match(text, /evidence level/);
  assert.match(text, /--confirm/);
  assert.match(text, /breakdowns\/<channel id>\.json/);
  assert.doesNotMatch(text, BANNED);
  assert.match(EXPLAIN["breakdown-selection"], /does not read/);
});

test("quiet: ten readable videos and no shared pattern", () => {
  const videos = Array.from({ length: 10 }, (_, index) => video(index + 1));
  const result = run(videos, { videos: readableOf(videos.map((item) => item.id)) });
  const markdown = renderBreakdownParts(result);
  assert.equal(result.readable, 10);
  assert.equal(result.selected, 10);
  assert.equal(result.transcriptsNotMeasured, undefined);
  assert.equal(result.patternsTried, 1);
  assert.equal(result.patternsShown, 0);
  assert.equal(result.keep.length, 0);
  assert.equal(result.change.length, 0);
  assert.equal(result.notToCopy.length, 0);
  assert.match(markdown, /## What drives views/);
  assert.match(markdown, /Transcript patterns count readable videos: 10 of 10\./);
  assert.match(markdown, /A shared system is the part worth learning when most of the content differs/);
  assert.match(markdown, /No clear pattern\./);
  assert.match(markdown, /Looked for 1 pattern\. Showed 0\./);
  assert.match(markdown, /## Channel playbook/);
  assert.match(markdown, /No playbook line\./);
  assert.match(markdown, /## Channel playbook/);
  assert.match(markdown, /No signature element found\./);
  assert.match(markdown, /Not measured: a trend shared by many channels\. This breakdown is one channel\./);
  assert.doesNotMatch(markdown, /A named phrase is not defined/);
  assert.match(markdown, /Channel name and handle are not compared in this read\./);
  assert.match(markdown, /Characters, mascots, art style, logo and palette were not labelled\./);
  assert.doesNotMatch(markdown, /recurrence/);
  assert.doesNotMatch(markdown, /Unbox estimate/);
  assert.doesNotMatch(markdown, BANNED);
  assert.equal(hasKey(result, "transcript"), false);
  assert.equal(hasKey(result, "segments"), false);
});

test("one video is not a pattern, and four shared tokens are not a line", () => {
  const videos = Array.from({ length: 6 }, (_, index) => video(index + 1));
  const once = run(videos, {
    videos: videos.map((item, index) => (index === 0 ? seg(item.id, PHRASE) : seg(item.id))),
  });
  assert.equal(once.notToCopy.some((line) => line.id.startsWith("catchphrase-")), false);

  const four = run(videos, {
    videos: videos.map((item, index) => seg(item.id, index === 0 ? "blue kettle whistles at dusk" : index === 1 ? "blue kettle whistles at dawn" : "")),
  });
  assert.equal(four.notToCopy.some((line) => line.id.startsWith("catchphrase-")), false);

  const twice = run(videos, {
    videos: videos.map((item, index) => (index === 0 ? { videoId: item.id, text: `${spoken(item.id, PHRASE)} ${PHRASE}` } : seg(item.id, index === 1 ? "blue kettle whistles at dusk" : ""))),
  });
  assert.equal(twice.notToCopy.some((line) => line.id.startsWith("catchphrase-")), false);
  assert.equal(JSON.stringify(twice).includes(PHRASE), false);
});

test("a 5-word sequence keeps stopwords, case and order, and strips punctuation from the ends", () => {
  const videos = Array.from({ length: 6 }, (_, index) => video(index + 1));
  const cased = run(videos, {
    videos: videos.map((item, index) => {
      if (index === 0) return { videoId: item.id, text: spoken(item.id, "Blue, kettle whistles at noon") };
      if (index === 1) return { videoId: item.id, text: spoken(item.id, "blue kettle whistles at noon!") };
      return seg(item.id);
    }),
  });
  const casedLines = cased.notToCopy.filter((line) => line.id.startsWith("catchphrase-"));
  assert.equal(casedLines.length, 1);
  assert.equal(casedLines[0]?.seen, 2);
  assert.equal(casedLines[0]?.text.includes(`"${PHRASE}"`), true);
  assert.equal(JSON.stringify(cased).includes(PHRASE), true);

  const stops = run(videos, { videos: videos.map((item, index) => seg(item.id, index < 2 ? "and the of a to" : "")) });
  assert.equal(stops.notToCopy.filter((line) => line.id.startsWith("catchphrase-")).length, 0);
  const keptStops = run(videos, { videos: videos.map((item, index) => seg(item.id, index < 2 ? "blue kettle whistles at noon" : "")) });
  assert.equal(keptStops.notToCopy.filter((line) => line.id.startsWith("catchphrase-")).length, 1);
  assert.equal(keptStops.notToCopy.find((line) => line.id === "catchphrase-1")?.text.includes(`"${PHRASE}"`), true);

  const reversed = run(videos, { videos: videos.map((item, index) => seg(item.id, index === 0 ? PHRASE : index === 1 ? "noon at whistles kettle blue" : "")) });
  assert.equal(reversed.notToCopy.filter((line) => line.id.startsWith("catchphrase-")).length, 0);

  const stemmed = run(videos, { videos: videos.map((item, index) => seg(item.id, index === 0 ? "blue kettle whistle at noon" : index === 1 ? PHRASE : "")) });
  assert.equal(stemmed.notToCopy.filter((line) => line.id.startsWith("catchphrase-")).length, 0);
});

test("one repeated 12-word sentence collapses overlapping windows to one line", () => {
  const sentence = "copper hinges squeak when the oak door swings open at midday sharp";
  assert.equal(sentence.split(" ").length, 12);
  const videos = Array.from({ length: 6 }, (_, index) => video(index + 1));
  const result = run(videos, {
    videos: videos.map((item, index) => (index < 2 ? { videoId: item.id, text: spoken(item.id, sentence) } : seg(item.id))),
  });
  const lines = result.notToCopy.filter((line) => line.id.startsWith("catchphrase-"));
  assert.equal(lines.length, 1);
  assert.equal(lines[0]?.id, "catchphrase-1");
  assert.equal(lines[0]?.seen, 2);
  assert.equal(lines[0]?.quotes.length, 0);
  assert.equal(lines[0]?.recurrence, undefined);
  assert.equal(result.catchphrasesLeftOut, undefined);
  const printed = lines[0]?.text.match(/Repeated in 2 videos: "([^"]+)"/);
  assert.ok(printed);
  assert.equal(printed[1]?.split(" ").length, 5);
  assert.equal(sentence.includes(printed[1] ?? ""), true);
  assert.equal(JSON.stringify(result).includes(sentence), false);
  assert.equal(renderBreakdownParts(result).includes(sentence), false);
  assert.equal(renderBreakdownParts(result).includes(printed[1] ?? ""), true);
});

test("below half: a keep flag on 4 of 10 is tried and not shown", () => {
  const videos = Array.from({ length: 10 }, (_, index) => video(index + 1));
  const ids = videos.map((item) => item.id);
  const result = run(videos, { videos: readableOf(ids), keepFlags: flags(ids, 4) });
  const markdown = renderBreakdownParts(result);
  assert.equal(result.patternsTried, 2);
  assert.equal(result.patternsShown, 0);
  assert.equal(result.keep.length, 0);
  assert.doesNotMatch(markdown, /recurrence|questionEarly|Main question early/);
});

test("recurrence boundaries stay unrounded, and every shown keep line is provisional", () => {
  const cases: { n: number; seen: number; level?: "high" | "medium" | "low" }[] = [
    { n: 10, seen: 8, level: "high" },
    { n: 10, seen: 7, level: "medium" },
    { n: 10, seen: 6, level: "low" },
    { n: 10, seen: 5, level: "low" },
    { n: 10, seen: 4 },
    { n: 20, seen: 13, level: "medium" },
    { n: 100, seen: 64, level: "low" },
    { n: 100, seen: 80, level: "high" },
    { n: 100, seen: 79, level: "medium" },
  ];
  for (const item of cases) {
    const videos = Array.from({ length: item.n }, (_, index) => video(index + 1));
    const ids = videos.map((entry) => entry.id);
    const result = run(videos, { videos: readableOf(ids), keepFlags: flags(ids, item.seen) });
    const line = result.keep.find((entry) => entry.id === "keep:questionEarly");
    if (!item.level) {
      assert.equal(line, undefined, `${item.seen} of ${item.n} must stay hidden`);
      continue;
    }
    assert.ok(line, `${item.seen} of ${item.n} must be shown`);
    assert.equal(line.recurrence, item.level);
    assert.equal(line.provisional, true);
    assert.equal(line.kind, "measured");
    assert.equal(line.policy, undefined);
    assert.equal(line.seen, item.seen);
    assert.equal(line.of, item.n);
    assert.equal(line.ofWhat, "readable videos");
    assert.match(line.text, new RegExp(`Main question early, in ${item.seen} of the ${item.n} videos we read`));
    assert.equal(line.text.includes("questionEarly"), false);
  }
  const videos = Array.from({ length: 10 }, (_, index) => video(index + 1));
  const judged = run(videos, { videos: readableOf(videos.map((item) => item.id)), keepFlags: flags(videos.map((item) => item.id), 8, { kind: "judgment", text: "Late turn", name: "lateTurn" }) });
  const late = findId(judged, "keep:lateTurn");
  assert.equal(late?.kind, "judgment");
  assert.match(late?.text ?? "", /Late turn, in 8 of the 10 videos we read/);
});

test("recurrence uses the readable count at each band, and every shown keep line stays provisional", () => {
  const band = (selected: number, readableCount: number, seen: number, level?: "high" | "medium" | "low") => {
    const videos = Array.from({ length: selected }, (_, index) => video(index + 1));
    const ids = videos.map((item) => item.id);
    const inputs: BreakdownVideoInput[] = ids.map((id, index) => (index < readableCount ? seg(id) : { videoId: id, status: "no captions" }));
    const result = run(videos, { videos: inputs, keepFlags: flags(ids, seen) });
    const line = result.keep.find((entry) => entry.id === "keep:questionEarly");
    assert.equal(result.readable, readableCount);
    if (!level) {
      assert.equal(line, undefined, `${seen} of ${readableCount} readable must stay hidden`);
      assert.doesNotMatch(renderBreakdownParts(result), /Main question early|recurrence/);
      return;
    }
    assert.ok(line, `${seen} of ${readableCount} readable must be shown`);
    assert.equal(line.seen, seen);
    assert.equal(line.of, readableCount);
    assert.equal(line.ofWhat, "readable videos");
    assert.equal(line.recurrence, level);
    assert.equal(line.provisional, true);
    assert.equal(line.policy, undefined);
    assert.deepEqual(line.quotes, []);
    const ratio = seen / readableCount;
    if (level === "high") assert.ok(ratio >= 0.8 && ratio <= 1);
    if (level === "medium") assert.ok(ratio >= 0.65 && ratio < 0.8);
    if (level === "low") assert.ok(ratio >= 0.5 && ratio < 0.65);
    assert.match(line.text, new RegExp(`Main question early, in ${seen} of the ${readableCount} videos we read`));
    assert.doesNotMatch(renderBreakdownParts(result), /recurrence (?:high|medium|low) \(provisional\)/);
  };
  // Denominator is the 8 readable videos. 7/8 is high, 6/8 is medium, 5/8 and 4/8 are low, 3/8 stays hidden.
  band(10, 8, 7, "high");
  band(10, 8, 6, "medium");
  band(10, 8, 5, "low");
  band(10, 8, 4, "low");
  band(10, 8, 3);
  // Denominator is the 20 readable videos. 16/20 is high. 15/20 and 13/20 are medium. 10/20 is low.
  band(22, 20, 16, "high");
  band(22, 20, 15, "medium");
  band(22, 20, 13, "medium");
  band(22, 20, 10, "low");
  assert.equal(BREAKDOWN_LINES.provisional, true);
  assert.match(EXPLAIN.breakdown, /provisional until calibration \(#17\)/);
});

test("the title trait you counts selected videos, including the group split, and an added video stays out of the split", () => {
  const videos = Array.from({ length: 11 }, (_, index) => video(index + 1, { title: index < 7 || index === 10 ? `A you story ${index + 1}` : `Amber lantern anchor ${index + 1}` }));
  const ids = videos.map((item) => item.id);
  const appended: BreakdownAppended = { video: { videoId: idOf(11), title: videos[10]!.title }, place: "added" };
  const selection = selectionOf(videos, { most: ids.slice(0, 5), newest: ids.slice(5, 10), appended: [appended] });
  const result = run(videos, { videos: readableOf(ids) }, selection);
  const line = findId(result, "title-you");
  assert.ok(line);
  assert.equal(line.text, `Titles talk to the viewer as "you" (8 of 11)`);
  assert.equal(line.ofWhat, "selected videos");
  assert.equal(line.provisional, true);
  assert.equal(line.policy, undefined);
  assert.deepEqual(line.evidence.map((item) => item.videoId), [...ids.slice(0, 7), idOf(11)]);
  for (const item of line.evidence) assert.match(item.title, /\byou\b/i);
});

test("below 6 readable transcripts, transcript patterns are not measured, and the floor is a count of 6", () => {
  const videos = Array.from({ length: 10 }, (_, index) => video(index + 1, { title: index < 7 ? `A you story ${index + 1}` : `Amber lantern anchor ${index + 1}` }));
  const ids = videos.map((item) => item.id);
  const inputs: BreakdownVideoInput[] = ids.map((id, index) => (index < 5 ? seg(id, PHRASE) : { videoId: id, status: "no captions" }));
  const result = run(videos, { videos: inputs, keepFlags: flags(ids, 5) });
  assert.equal(result.readable, 5);
  assert.equal(result.transcriptsNotMeasured, "Not measured: transcripts for 5 of 10 selected videos. 6 needed.");
  assert.equal(result.notToCopy.some((line) => line.id.startsWith("catchphrase-")), false);
  assert.equal(result.keep.some((line) => line.id.startsWith("keep:")), false);
  assert.equal(result.patternsTried, 1);
  const you = findId(result, "title-you");
  assert.equal(you?.recurrence, "medium");
  assert.equal(result.videos.filter((item) => item.readable && item.status === undefined).length, 5);
  assert.deepEqual(result.videos.slice(5).map((item) => item.status), Array.from({ length: 5 }, () => "no captions"));
  const markdown = renderBreakdownParts(result);
  assert.match(markdown, /Not measured: transcripts for 5 of 10 selected videos\. 6 needed\./);
  assert.doesNotMatch(markdown, /No signature element found/);
  assert.equal(markdown.includes(PHRASE), false);

  const four = Array.from({ length: 4 }, (_, index) => video(index + 1));
  const short = run(four, { videos: four.map((item) => seg(item.id, PHRASE)) });
  assert.equal(short.transcriptsNotMeasured, undefined);
  const twoOfFour = run(four, { videos: four.map((item, index) => (index < 2 ? seg(item.id, PHRASE) : { videoId: item.id, status: "no captions" as const })) });
  assert.equal(twoOfFour.transcriptsNotMeasured, "Not measured: transcripts for 2 of 4 selected videos. 3 needed.");

  const twenty = Array.from({ length: 20 }, (_, index) => video(index + 1));
  const twentyIds = twenty.map((item) => item.id);
  const six = run(twenty, { videos: twentyIds.map((id, index) => (index < 6 ? seg(id, PHRASE) : { videoId: id, status: "no captions" as const })) });
  const catchphrase = six.notToCopy.find((line) => line.id === "catchphrase-1");
  assert.equal(six.transcriptsNotMeasured, undefined);
  assert.equal(catchphrase?.seen, 6);
  assert.equal(catchphrase?.of, 6);
  const five = run(twenty, { videos: twentyIds.map((id, index) => (index < 5 ? seg(id, PHRASE) : { videoId: id, status: "no captions" as const })) });
  assert.equal(five.transcriptsNotMeasured, "Not measured: transcripts for 5 of 20 selected videos. 6 needed.");
  assert.equal(five.notToCopy.some((line) => line.id.startsWith("catchphrase-")), false);
});

test("a true keep flag on an unreadable video does not count, and a short or sound-tag transcript is no narration", () => {
  const videos = Array.from({ length: 10 }, (_, index) => video(index + 1));
  const ids = videos.map((item) => item.id);
  const values: Record<string, boolean> = {};
  ids.forEach((id, index) => {
    values[id] = index < 6 || index >= 6;
  });
  const inputs: BreakdownVideoInput[] = ids.map((id, index) => (index < 6 ? seg(id) : { videoId: id, status: "no captions" }));
  const result = run(videos, { videos: inputs, keepFlags: [{ name: "questionEarly", text: "Main question early", kind: "measured", values }] });
  const line = findId(result, "keep:questionEarly");
  assert.equal(line?.seen, 6);
  assert.equal(line?.of, 6);
  assert.deepEqual(line?.evidence.map((item) => item.videoId), ids.slice(0, 6));

  const tags = Array.from({ length: 6 }, (_, index) => video(index + 1));
  const tagged = run(tags, {
    videos: tags.map((item, index) => {
      if (index === 0) return { videoId: item.id, segments: [{ startSeconds: 1, text: "[music]" }] };
      if (index === 1) return { videoId: item.id, text: `[music] ${filler(item.id, 19)}` };
      return seg(item.id);
    }),
  });
  assert.equal(tagged.videos[0]?.status, "no narration");
  assert.equal(tagged.videos[1]?.status, "no narration");
  assert.equal(tagged.videos[2]?.readable, true);
  assert.equal(tagged.readable, 4);
});

test("quotes stay empty, the 5-word match is printed, and a longer transcript excerpt is absent from the markdown, the JSON and the saved file", async () => {
  const videos = Array.from({ length: 6 }, (_, index) => video(index + 1));
  const inputs = videos.map((item, index) => (index < 2 ? { videoId: item.id, segments: [{ startSeconds: index === 0 ? 0 : 12, text: spoken(item.id, PHRASE) }] } : seg(item.id)));
  const result = run(videos, { videos: inputs });
  const line = findId(result, "catchphrase-1");
  assert.ok(line);
  assert.deepEqual(line.quotes, []);
  assert.equal(line.evidence[0]?.startSeconds, 0);
  assert.equal(line.evidence[1]?.startSeconds, 12);
  assert.equal(line.id.includes("kettle"), false);
  quotesEmpty(result);
  const body = JSON.stringify(result);
  assert.equal(line.text.includes(`"${PHRASE}"`), true);
  assert.equal(body.includes(PHRASE), true);
  assert.equal(renderBreakdownParts(result).includes(PHRASE), true);
  assert.equal(body.includes(spoken(idOf(1), PHRASE)), false);
  assert.equal(hasKey(result, "transcript"), false);
  assert.equal(hasKey(result, "segments"), false);
  for (const item of line.evidence) assert.deepEqual(Object.keys(item).sort(), ["startSeconds", "title", "videoId"]);

  await withCache(async (dir) => {
    const snapshot = snap(videos, "UC fictional/1");
    const runResult = await runBreakdownCommand({
      files: [],
      refs: [],
      drop: [],
      add: [],
      confirm: false,
      snapshot,
      now: NOW,
      fetchTranscript: async (item) => {
        const input = inputs.find((entry) => entry.videoId === item.id);
        if (input && "segments" in input) return { kind: "segments", segments: input.segments };
        return { kind: "status", status: "no captions" };
      },
      imageFetcher: null,
    });
    assert.equal(runResult.status, 0);
    const path = join(dir, "breakdowns", "UC_fictional_1.json");
    assert.match(runResult.stderr, new RegExp(`Breakdown: ${path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
    const saved = readFileSync(path, "utf8");
    assert.equal(saved.includes(PHRASE), true);
    const parsed = JSON.parse(saved) as BreakdownResult;
    assert.equal(parsed.hookComparison?.measured, true);
    assert.ok([...(parsed.hookComparison?.top ?? []), ...(parsed.hookComparison?.bottom ?? [])].some((video) => video.quote.includes(PHRASE)));
    assert.equal(findId(parsed, "catchphrase-1")?.text.includes(spoken(idOf(1), PHRASE)), false);
    assert.equal(hasKey(parsed, "transcript"), false);
    assert.equal(hasKey(parsed, "segments"), false);
    quotesEmpty(parsed);
    assert.equal(runResult.stdout.includes(PHRASE), true);
    assert.equal(runResult.stdout.includes(spoken(idOf(1), PHRASE)), false);
  });
});

test("a Keep line carries the hook sentence, and a Change line and a What not to copy line do not", async () => {
  const sentence = "Monday brings one blue kettle that whistles at noon while the quiet street stays empty and the little corner shop stays fully shut today indeed now.";
  const rest = "Then the shop opens its door.";
  const videos = Array.from({ length: 6 }, (_, index) => video(index + 1));
  const ids = videos.map((item) => item.id);
  const inputs: BreakdownVideoInput[] = videos.map((item, index) => {
    if (index === 0) {
      return {
        videoId: item.id,
        segments: [
          { startSeconds: 4, text: "Monday brings one blue kettle" },
          { startSeconds: 40, text: "that whistles at noon while the quiet street stays empty and the little corner shop stays fully shut today indeed now." },
          { startSeconds: 48, text: rest },
        ],
      };
    }
    if (index < 3) return { videoId: item.id, text: `${PHRASE} ${filler(item.id, 20)}` };
    return { videoId: item.id, text: filler(item.id, 24) };
  });
  const values = Object.fromEntries(ids.map((id) => [id, true]));
  const keepFlags = [{ name: "questionEarly", text: "Main question early", kind: "measured" as const, values, hook: true as const }];
  const labels = { beatOrder: Object.fromEntries(ids.slice(0, 3).map((id) => [id, "question then turn"])) };
  const result = run(videos, { videos: inputs, keepFlags, labels });
  const keep = findId(result, "keep:questionEarly");
  assert.ok(keep);
  assert.equal(keep.seen, 6);
  assert.equal(keep.of, 6);
  assert.equal(keep.recurrence, "high");
  assert.equal(keep.quotes.length, 1);
  assert.equal(keep.quotes[0]?.text, sentence);
  assert.equal(keep.quotes[0]?.role, "hook");
  assert.equal(keep.quotes[0]?.videoId, ids[0]);
  assert.equal(keep.quotes[0]?.startSeconds, 4);
  assert.equal(keep.text.includes(sentence), false);
  assert.doesNotMatch(keep.text, /reuse/);
  const markdown = renderBreakdownParts(result);
  assert.equal(markdown.split(sentence).length - 1, 1);
  assert.match(markdown, new RegExp(`${ids[0]} at 0:04`));
  assert.equal(markdown.includes(rest), false);
  const change = result.change.find((line) => line.id.startsWith("script-skeleton-"));
  assert.ok(change);
  assert.deepEqual(change.quotes, []);
  const leave = findId(result, "catchphrase-1");
  assert.ok(leave);
  assert.deepEqual(leave.quotes, []);
  assert.equal(leave.text.includes(`"${PHRASE}"`), true);
  assert.equal(markdown.includes(PHRASE), true);
  assert.equal(markdown.includes(sentence), true);
  assert.equal(JSON.stringify(result).includes(rest), false);

  await withCache(async () => {
    const runResult = await runBreakdownCommand({
      files: [],
      refs: [],
      drop: [],
      add: [],
      confirm: false,
      snapshot: snap(videos),
      now: NOW,
      keepFlags,
      labels,
      fetchTranscript: async (item) => {
        const input = inputs.find((entry) => entry.videoId === item.id);
        if (input && "segments" in input) return { kind: "segments", segments: input.segments };
        if (input && "text" in input) return { kind: "text", text: input.text };
        return { kind: "status", status: "no captions" };
      },
      imageFetcher: null,
    });
    assert.equal(runResult.status, 0, runResult.stderr);
    assert.equal(runResult.stdout.split(sentence).length - 1, 1);
    assert.match(runResult.stdout, new RegExp(`${ids[0]} at 0:04`));
    assert.equal(runResult.stdout.includes(rest), false);
    assert.match(runResult.stdout, /Pattern(?: in the stronger videos)?: /);
    const reportLine = runResult.stderr.split("\n").find((line) => line.startsWith("Report: "));
    assert.ok(reportLine);
    const html = readFileSync(reportLine.slice("Report: ".length), "utf8");
    assert.equal(html.includes(sentence), true);
    assert.match(html, new RegExp(`href="https://www.youtube.com/watch\\?v=${ids[0]}&amp;t=4s"`));
    assert.match(html, /rel="noopener noreferrer"/);
    assert.equal(html.includes("<img"), false);
    assert.equal(html.includes(rest), false);
    const saved = readFileSync(join(process.env.UNBOX_CACHE_DIR ?? "", "breakdowns", "UCfictional0000000000000.json"), "utf8");
    assert.equal(saved.includes(sentence), true);
    assert.equal(saved.includes(rest), false);
    assert.equal(saved.includes(PHRASE), true);
  });
});

test("a caller string that repeats a five-token window is dropped", () => {
  const videos = Array.from({ length: 6 }, (_, index) => video(index + 1));
  const ids = videos.map((item) => item.id);
  const values = Object.fromEntries(ids.map((id) => [id, PHRASE]));
  const booleans = Object.fromEntries(ids.map((id) => [id, true]));
  const result = run(videos, {
    videos: videos.map((item) => seg(item.id, PHRASE)),
    labels: { beatOrder: values, premise: values, signature: values, layout: values, readsOut: booleans },
    keepFlags: [{ name: PHRASE, text: PHRASE, kind: "measured", values: booleans }],
  });
  const body = JSON.stringify(result);
  assert.equal(result.change.some((line) => line.id.startsWith("script-skeleton-") || line.id.startsWith("premise-")), false);
  assert.equal(result.notToCopy.some((line) => line.id.startsWith("signature-") || line.id.startsWith("layout-")), false);
  assert.equal(result.keep.some((line) => line.id.startsWith("keep:")), false);
  assert.equal(result.patternsTried, 1);
  const reading = findId(result, "reads-out");
  assert.equal(reading?.seen, 6);
  assert.equal(result.notMeasured.includes("Characters, mascots, art style, logo and palette were not labelled."), false);
  const catchphrase = findId(result, "catchphrase-1");
  assert.ok(catchphrase);
  assert.equal(catchphrase.text.includes(`"${PHRASE}"`), true);
  for (const line of [...result.keep, ...result.change, ...result.notToCopy.filter((item) => !item.id.startsWith("catchphrase-"))]) {
    assert.equal(line.text.includes(PHRASE), false);
  }
  assert.equal(body.includes(PHRASE), true);
});

test("change lines carry the policy section and the evidence level, and stay at the existing title and thumbnail shares", () => {
  const framed = [
    ...ING.map((title, index) => video(index + 1, { title })),
    ...Array.from({ length: 13 }, (_, index) => video(index + 15, { title: `qa${index} qb${index} qc${index} ${index}` })),
  ];
  const forms = titleForms(snap(framed));
  assert.equal(forms.titles, 27);
  assert.equal(forms.frames[0]?.titles.length, 14);
  const shown = run(framed, { videos: framed.map((item) => ({ videoId: item.id, status: "no captions" as const })) });
  const frame = findId(shown, "title-frame");
  assert.ok(frame);
  assert.equal(frame.seen, 14);
  assert.equal(frame.of, 27);
  assert.equal(frame.ofWhat, "titles");
  assertPolicy(frame, ["Generic or Repetitive Content"], "creators' reports", "measured");
  assert.match(frame.text, /Title frame ".*" , seen in 14 of 27 titles\.|Title frame ".*", seen in 14 of 27 titles\./);
  assert.equal(shown.patternsTried, 1);
  assert.equal(shown.change.length, 1);
  assert.ok(frame.evidence.some((item) => !shown.order.slice(0, 10).includes(item.videoId)) || frame.evidence.length === 14);

  const quietFrame = [
    ...ING.slice(0, 7).map((title, index) => video(index + 1, { title })),
    ...Array.from({ length: 20 }, (_, index) => video(index + 8, { title: `qa${index} qb${index} qc${index} ${index}` })),
  ];
  const fewForms = titleForms(snap(quietFrame));
  assert.equal(fewForms.frames[0]?.titles.length, 7);
  assert.equal(fewForms.titles, 27);
  const hidden = run(quietFrame, { videos: quietFrame.map((item) => ({ videoId: item.id, status: "no captions" as const })) });
  assert.equal(findId(hidden, "title-frame"), undefined);

  const base = hashOf(1);
  const familyVideos = Array.from({ length: 18 }, (_, index) => video(index + 1, { thumbnail: index < 11 ? thumb(near(base, index)) : thumb(hashOf(50 + index)) }));
  const measured = thumbnailPart(snap(familyVideos)).part;
  assert.equal(measured.measured, true);
  assert.equal(measured.read, 18);
  assert.equal(measured.families[0]?.videos.length, 11);
  const family = run(familyVideos, { videos: familyVideos.map((item) => ({ videoId: item.id, status: "no captions" as const })) });
  const thumbLine = findId(family, "thumbnail-family");
  assert.ok(thumbLine);
  assert.equal(thumbLine.seen, 11);
  assert.equal(thumbLine.of, 18);
  assert.equal(thumbLine.ofWhat, "thumbnails");
  assertPolicy(thumbLine, ["Generic or Repetitive Content"], "creators' reports", "measured");
  assert.match(thumbLine.text, /Thumbnail family, seen in 11 of 18 thumbnails\./);
  assert.equal(JSON.stringify(family).includes(base), false);
  for (const item of thumbLine.evidence) assert.deepEqual(Object.keys(item).sort(), ["title", "videoId"]);

  const eight = Array.from({ length: 18 }, (_, index) => video(index + 1, { thumbnail: index < 8 ? thumb(near(base, index)) : thumb(hashOf(80 + index)) }));
  assert.equal(thumbnailPart(snap(eight)).part.families[0]?.videos.length, 8);
  assert.equal(findId(run(eight, { videos: eight.map((item) => ({ videoId: item.id, status: "no captions" as const })) }), "thumbnail-family"), undefined);

  const nine = Array.from({ length: 9 }, (_, index) => video(index + 1, { thumbnail: thumb(near(base, index)) }));
  assert.equal(thumbnailPart(snap(nine)).part.measured, false);
  assert.equal(findId(run(nine, { videos: nine.map((item) => ({ videoId: item.id, status: "no captions" as const })) }), "thumbnail-family"), undefined);
  assert.equal(THUMBNAILS.minMeasured, 10);
  assert.equal(TITLE_FRAMES.changeLineMinShare, 0.3);
  assert.equal(THUMBNAILS.familyChangeShare, 0.5);
});

type PolicyRow = { section: string; usedFor: string; evidence: string };

function policyRows(markdown: string): PolicyRow[] {
  const rows: PolicyRow[] = [];
  for (const line of markdown.split("\n")) {
    if (!line.startsWith("| [")) continue;
    const cells = line.split("|").slice(1, -1).map((cell) => cell.trim());
    if (cells.length < 4) continue;
    const heading = cells[0] ?? "";
    const link = /\[([^\]]+)\]/.exec(heading);
    const afterLink = heading.includes(")") ? heading.slice(heading.indexOf(")") + 1).trim() : "";
    const section = link ? `${link[1]}${afterLink === "" ? "" : ` ${afterLink}`}` : heading;
    rows.push({ section, usedFor: cells[2] ?? "", evidence: cells[3] ?? "" });
  }
  return rows;
}

function policyFromMap(rows: readonly PolicyRow[], use: string): { sections: string[]; evidenceLevel: "official example" | "creators' reports" } {
  const sections: string[] = [];
  const levels = new Set<"official example" | "creators' reports">();
  const needle = use.toLowerCase();
  for (const row of rows) {
    if (!row.usedFor.toLowerCase().includes(needle)) continue;
    sections.push(row.section);
    const creators = /creators' reports for ([^.]+)/i.exec(row.evidence);
    const officialFor = /official example for ([^.]+)/i.exec(row.evidence);
    const named = (clause: string | undefined) => clause !== undefined && clause.toLowerCase().includes(needle);
    if (named(creators?.[1])) levels.add("creators' reports");
    else if (named(officialFor?.[1])) levels.add("official example");
    else if (/official example/i.test(row.evidence)) levels.add("official example");
  }
  assert.ok(sections.length > 0, `policy map has no row for ${use}`);
  assert.equal(levels.size, 1, `policy map disagrees on ${use}`);
  const evidenceLevel = [...levels][0];
  assert.ok(evidenceLevel);
  return { sections, evidenceLevel };
}

test("every change line takes its policy section and evidence level from docs/policy-map.md", () => {
  const map = readFileSync(fileURLToPath(new URL("../docs/policy-map.md", import.meta.url)), "utf8");
  const rows = policyRows(map);
  assert.ok(rows.length >= 4);
  assert.equal(map.toLowerCase().includes("inference only"), false);
  const base = hashOf(1);
  const framed = [
    ...ING.map((title, index) => video(index + 1, { title, thumbnail: index < 11 ? thumb(near(base, index)) : thumb(hashOf(50 + index)) })),
    ...Array.from({ length: 13 }, (_, index) => {
      const position = index + ING.length;
      return video(index + ING.length + 1, {
        title: `qa${index} qb${index} qc${index} ${index}`,
        ...(position < 18 ? { thumbnail: thumb(hashOf(50 + position)) } : {}),
      });
    }),
  ];
  const order = framed.slice(0, 10).map((item) => item.id);
  const same = Object.fromEntries(order.map((id) => [id, "Open, example, close"]));
  const worry = Object.fromEntries(order.map((id) => [id, "Same worry, same relief"]));
  const result = run(
    framed,
    {
      videos: readableOf(order),
      labels: { beatOrder: same, premise: worry, readsOut: Object.fromEntries(order.map((id) => [id, true])) },
    },
    selectionOf(framed, { order, most: order.slice(0, 5), newest: order.slice(5, 10) }),
  );
  const uses: { id: string; use: string }[] = [
    { id: "title-frame", use: "title frames" },
    { id: "thumbnail-family", use: "thumbnail families" },
    { id: "script-skeleton-1", use: "script skeleton" },
    { id: "premise-1", use: "emotional premise" },
    { id: "reads-out", use: "reading out material you did not write" },
  ];
  assert.deepEqual(result.change.map((line) => line.id), uses.map((item) => item.id));
  for (const item of uses) {
    const line = findId(result, item.id);
    assert.ok(line);
    assert.equal(line.part, "change");
    const expected = policyFromMap(rows, item.use);
    assert.deepEqual(line.policy?.sections, expected.sections);
    assert.equal(line.policy?.evidenceLevel, expected.evidenceLevel);
    assert.equal(line.recurrence, undefined);
    assert.equal(line.provisional, undefined);
    assert.deepEqual(line.quotes, []);
    assert.match(line.text, /seen in \d+ of \d+/);
    // The JSON keeps the policy section; the printed report does not (spec 2026-12-21-patterns-summary-script-structure, part A).
    assert.doesNotMatch(renderBreakdownParts(result), /Policy:/);
  }
  for (const line of result.keep) assert.equal(line.policy, undefined);
  assert.equal(result.change.some((line) => line.id === "trend"), false);
  assert.ok(result.notMeasured.includes("Not measured: a trend shared by many channels. This breakdown is one channel."));
  assert.equal(JSON.stringify(result).toLowerCase().includes("inference only"), false);
});

test("script skeleton, premise and reading out are counted from labels, and the function takes no model", () => {
  assert.equal(buildBreakdown.length, 3);
  const videos = Array.from({ length: 10 }, (_, index) => video(index + 1));
  const ids = videos.map((item) => item.id);
  const calls = { model: 0, frames: 0, thumbs: 0 };
  const input: BreakdownInput = { videos: readableOf(ids) };
  const wider = Object.assign(input, {
    model: () => {
      calls.model += 1;
    },
    readFrames: () => {
      calls.frames += 1;
    },
    downloadThumbnail: () => {
      calls.thumbs += 1;
    },
  });
  const none = buildBreakdown(snap(videos), selectionOf(videos), wider);
  assert.equal(calls.model, 0);
  assert.equal(calls.frames, 0);
  assert.equal(calls.thumbs, 0);
  assert.equal(none.change.some((line) => line.id.startsWith("script-skeleton-")), false);
  assert.equal(none.patternsTried, 1);

  const label = (count: number) => Object.fromEntries(ids.filter((_, index) => index < count).map((id) => [id, "Open, example, close"]));
  const four = run(videos, { videos: readableOf(ids), labels: { beatOrder: label(4) } });
  assert.equal(four.change.some((line) => line.id.startsWith("script-skeleton-")), false);
  const five = run(videos, { videos: readableOf(ids), labels: { beatOrder: label(5), premise: label(5), readsOut: Object.fromEntries(ids.map((id, index) => [id, index < 5])) } });
  const skeleton = findId(five, "script-skeleton-1");
  const premise = findId(five, "premise-1");
  const reading = findId(five, "reads-out");
  assert.ok(skeleton && premise && reading);
  assert.equal(skeleton.seen, 5);
  assert.equal(skeleton.of, 10);
  assertPolicy(skeleton, ["Generic or Repetitive Content"], "official example", "measured+judgment");
  assert.match(skeleton.text, /Script skeleton "Open, example, close", seen in 5 of 10 videos\./);
  assertPolicy(premise, ["Generic or Repetitive Content", "Unsatisfying or Off-putting Content"], "official example", "judgment");
  assertPolicy(reading, ["Reused content"], "official example", "judgment");
  assert.equal(five.patternsTried, 1);
  const below = run(videos, { videos: readableOf(ids), labels: { readsOut: Object.fromEntries(ids.map((id, index) => [id, index < 4])) } });
  assert.equal(findId(below, "reads-out"), undefined);
});

test("one channel is not a trend, and a supplied label does not become one", () => {
  const videos = Array.from({ length: 10 }, (_, index) => video(index + 1));
  const ids = videos.map((item) => item.id);
  const premise = Object.fromEntries(ids.map((id) => [id, "This format is crowded"]));
  const result = run(videos, { videos: readableOf(ids), labels: { premise } });
  assert.equal(result.notMeasured[0], "Not measured: a trend shared by many channels. This breakdown is one channel.");
  assert.equal(result.change.some((line) => line.id === "trend" || line.text.startsWith("Not measured: a trend")), false);
  const line = findId(result, "premise-1");
  assert.match(line?.text ?? "", /Emotional premise "This format is crowded"/);
  assert.match(renderBreakdownParts(result), /Not measured: a trend shared by many channels\. This breakdown is one channel\./);
});

test("the channel name and unlabelled signature visuals are not measured, and a signature is not also a layout", () => {
  const videos = Array.from({ length: 6 }, (_, index) => video(index + 1));
  const ids = videos.map((item) => item.id);
  const bare = run(videos, { videos: readableOf(ids) });
  assert.equal(bare.notMeasured.some((sentence) => sentence.includes("A named phrase is not defined")), false);
  assert.ok(bare.notMeasured.includes("Channel name and handle are not compared in this read."));
  assert.ok(bare.notMeasured.includes("Characters, mascots, art style, logo and palette were not labelled."));
  assert.equal(bare.notToCopy.some((line) => line.id.startsWith("signature-")), false);

  const one = run(videos, { videos: readableOf(ids), labels: { signature: { [ids[0]!]: "Mascot" } } });
  assert.equal(one.notToCopy.some((line) => line.id.startsWith("signature-")), false);
  assert.equal(one.notMeasured.some((sentence) => sentence.includes("were not labelled")), false);
  assert.match(renderBreakdownParts(one), /No signature element found\./);

  const both = Object.fromEntries(ids.slice(0, 2).map((id, index) => [id, index === 0 ? "Mascot" : " mascot "]));
  const layout = Object.fromEntries(ids.map((id) => [id, "Mascot"]));
  const signed = run(videos, { videos: readableOf(ids), labels: { signature: both, layout } });
  const signature = findId(signed, "signature-1");
  assert.ok(signature);
  assert.equal(signature.seen, 2);
  assert.equal(signature.of, 6);
  assert.equal(signature.ofWhat, "selected videos");
  assertPolicy(signature, ["Impersonation (Community Guidelines)"], "official example", "judgment");
  assert.match(signature.text, /Mascot, seen in 2 of 6 videos\./);
  assert.equal(signed.notToCopy.some((line) => line.id.startsWith("layout-")), false);
  assert.equal(signed.notMeasured.some((sentence) => sentence.includes("characters, mascots")), false);

  const wide = Object.fromEntries(ids.slice(0, 2).map((id) => [id, "Wide card"]));
  const laid = run(videos, { videos: readableOf(ids), labels: { layout: wide } });
  const layoutLine = findId(laid, "layout-1");
  assert.ok(layoutLine);
  assertPolicy(layoutLine, ["Generic or Repetitive Content"], "creators' reports", "measured+judgment");
  assert.match(layoutLine.text, /Layout "Wide card", seen in 2 of 6 videos\./);
  assert.ok(laid.notMeasured.some((sentence) => sentence.includes("were not labelled")));
});

test("the read is after the list, only for the selection, and a refusal stops the walk", async () => {
  await withCache(async (dir) => {
    const videos = Array.from({ length: 12 }, (_, index) => video(index + 1, index === 2 ? { transcript: filler(idOf(3), 20) } : {}));
    const snapshot = snap(videos);
    const selected = selectBreakdown(snapshot, NOW);
    const calls: string[] = [];
    let listed = false;
    const runResult = await runBreakdownCommand({
      files: [],
      refs: [],
      drop: [],
      add: [],
      confirm: false,
      snapshot,
      now: NOW,
      write: (text) => {
        if (text.includes("Selected for a breakdown")) {
          assert.equal(calls.length, 0);
          listed = true;
        }
      },
      fetchTranscript: async (item) => {
        assert.equal(listed, true);
        calls.push(item.id);
        return { kind: "status", status: "no captions" };
      },
      imageFetcher: null,
    });
    assert.equal(runResult.status, 0);
    assert.deepEqual(calls, selected.order.filter((id) => id !== idOf(3)));
    assert.equal(calls.includes(idOf(11)), false);
    assert.equal(calls.includes(idOf(12)), false);
    assert.equal(calls.includes(idOf(3)), false);
    assert.match(runResult.stderr, /Read transcript 1 of 10/);
    assert.match(runResult.stderr, /Read transcript 10 of 10/);
    assert.match(runResult.stdout, /## What drives views/);
    assert.ok(existsSync(join(dir, "breakdowns", `${snapshot.channel.id}.json`)));

    const pausedCalls: string[] = [];
    const paused = await runBreakdownCommand({
      files: [],
      refs: [],
      drop: [],
      add: [],
      confirm: true,
      snapshot,
      now: NOW,
      fetchTranscript: async (item) => {
        pausedCalls.push(item.id);
        return { kind: "status", status: "no captions" };
      },
    });
    assert.equal(paused.status, 0);
    assert.equal(pausedCalls.length, 0);
    assert.equal(paused.stderr, "Paused before reading transcripts. Run the same command without --confirm to read them.\n");
    assert.match(paused.stdout, /Selected for a breakdown/);
    assert.doesNotMatch(paused.stdout, /## What drives views/);

    const four = [1, 2, 3, 4].map((n) => video(n, n === 4 ? { transcriptSegments: [{ startSeconds: 12, text: spoken(idOf(4), PHRASE) }] } : {}));
    const refusedCalls: string[] = [];
    const refused = await runBreakdownCommand({
      files: [],
      refs: [],
      drop: [],
      add: [],
      confirm: false,
      snapshot: snap(four),
      now: NOW,
      fetchTranscript: async (item) => {
        refusedCalls.push(item.id);
        if (item.id === idOf(2)) return { kind: "refused", message: "YouTube answered HTTP 429." };
        return { kind: "status", status: "no captions" };
      },
    });
    assert.deepEqual(refusedCalls, [idOf(1), idOf(2)]);
    assert.match(refused.stderr, /YouTube stopped answering \(YouTube answered HTTP 429\.\)\. Nothing was retried\./);
    assert.match(refused.stderr, /Read transcript 4 of 4/);
    const saved = JSON.parse(readFileSync(join(dir, "breakdowns", `${snapshot.channel.id}.json`), "utf8")) as BreakdownResult;
    assert.equal(saved.videos.find((item) => item.videoId === idOf(3))?.status, "could not fetch");
    assert.equal(saved.videos.find((item) => item.videoId === idOf(4))?.readable, true);
    assert.equal(JSON.stringify(saved).includes(PHRASE), false);
  });
});

test("two videos share one paced gap between the last request and the next", async () => {
  await withCache(async () => {
    const times: number[] = [];
    const page = (id: string) =>
      `<!DOCTYPE html><script>var ytInitialPlayerResponse = {"videoDetails":{"videoId":"${id}","title":"T","lengthSeconds":"600"}};</script>`;
    const runResult = await runBreakdownCommand({
      files: [],
      refs: [],
      drop: [],
      add: [],
      confirm: false,
      snapshot: snap([video(1), video(2)]),
      now: NOW,
      cache: false,
      openBrowser: async () => {
        throw new Error("browser");
      },
      fetcher: async (url) => {
        times.push(Date.now());
        const id = /[?&]v=([^&]+)/.exec(String(url))?.[1] ?? "";
        return { ok: true, status: 200, text: async () => page(decodeURIComponent(id)) };
      },
    });
    assert.equal(runResult.status, 0);
    assert.equal(times.length, 2);
    const gap = times[1]! - times[0]!;
    assert.ok(gap >= 480, `gap between videos was ${gap}ms`);
  });
});

test("a missing browser is could not fetch, once, and caption results use the existing reader", async () => {
  await withCache(async () => {
    let opens = 0;
    const locked = [1, 2].map((n) => video(n, { captions: "locked" }));
    const missing = await runBreakdownCommand({
      files: [],
      refs: [],
      drop: [],
      add: [],
      confirm: false,
      snapshot: snap(locked),
      now: NOW,
      fetcher: async () => {
        throw new Error("page fetch");
      },
      openBrowser: async () => {
        opens += 1;
        return { reason: "Google Chrome was not found on this machine" };
      },
    });
    assert.equal(missing.status, 0);
    assert.equal(opens, 1);
    assert.match(missing.stderr, /Breakdown:/);
    assert.doesNotMatch(missing.stderr, /page fetch/);
    const saved = JSON.parse(readFileSync(join(process.env.UNBOX_CACHE_DIR ?? "", "breakdowns", "UCfictional0000000000000.json"), "utf8")) as BreakdownResult;
    assert.deepEqual(saved.videos.map((item) => item.status), ["could not fetch", "could not fetch"]);

    const browser: BreakdownBrowserSlot = {};
    const noButton = await readBreakdownTranscript(video(1, { captions: "locked" }), {
      fetcher: async () => {
        throw new Error("should not fetch");
      },
      now: NOW,
      cache: false,
      browser,
      openBrowser: async () => ({
        async read() {
          return { reason: "the page has no transcript button" };
        },
        async close() {},
      }),
    });
    assert.deepEqual(noButton, { kind: "status", status: "no captions" });
    await browser.reader?.close();

    const emptyBrowser: BreakdownBrowserSlot = {};
    const unreadable = await readBreakdownTranscript(video(1, { captions: "locked" }), {
      fetcher: async () => {
        throw new Error("should not fetch");
      },
      now: NOW,
      cache: false,
      browser: emptyBrowser,
      openBrowser: async () => ({
        async read() {
          return { segments: [] };
        },
        async close() {},
      }),
    });
    assert.deepEqual(unreadable, { kind: "status", status: "unreadable" });
    await emptyBrowser.reader?.close();

    const calls: string[] = [];
    const words = filler("fict0000099", 20);
    const fetcher: PageFetcher = async (url) => {
      const href = String(url);
      calls.push(href);
      if (href.includes("timedtext")) return { ok: true, status: 200, text: async () => JSON.stringify({ events: [{ tStartMs: 12000, segs: [{ utf8: words }] }] }) };
      if (!href.includes("watch")) return { ok: false, status: 404, text: async () => "" };
      return { ok: true, status: 200, text: async () => `<!DOCTYPE html><script>var ytInitialPlayerResponse = {"videoDetails":{"videoId":"fict0000099","title":"T","lengthSeconds":"600"},"captions":{"playerCaptionsTracklistRenderer":{"captionTracks":[{"baseUrl":"https://www.youtube.com/api/timedtext?v=fict0000099&lang=en","languageCode":"en"}]}}};</script>` };
    };
    const slot: BreakdownBrowserSlot = {};
    const first = await readBreakdownTranscript(video(99), { fetcher, now: NOW, cache: true, browser: slot, openBrowser: async () => { throw new Error("browser"); } });
    assert.equal(first.kind, "segments");
    if (first.kind === "segments") assert.equal(first.segments[0]?.startSeconds, 12);
    assert.equal(slot.reader, undefined);
    const after = calls.length;
    const second = await readBreakdownTranscript(video(99), {
      fetcher: async () => {
        throw new Error("cache miss");
      },
      now: NOW,
      cache: true,
      browser: {},
      openBrowser: async () => {
        throw new Error("browser");
      },
    });
    assert.equal(second.kind, "segments");
    assert.equal(calls.length, after);
    assert.ok(after >= 2);

    const refused = await readBreakdownTranscript(video(98), {
      fetcher: async () => ({ ok: false, status: 429, text: async () => "" }),
      now: NOW,
      cache: false,
      browser: {},
      openBrowser: async () => {
        throw new Error("browser");
      },
    });
    assert.equal(refused.kind, "refused");

    const none = await readBreakdownTranscript(video(97), {
      fetcher: async () => ({ ok: true, status: 200, text: async () => `<!DOCTYPE html><script>var ytInitialPlayerResponse = {"videoDetails":{"videoId":"fict0000097","title":"T","lengthSeconds":"600"}};</script>` }),
      now: NOW,
      cache: false,
      browser: {},
      openBrowser: async () => {
        throw new Error("browser");
      },
    });
    assert.deepEqual(none, { kind: "status", status: "no captions" });

    const short = await readBreakdownTranscript(video(96), {
      fetcher: async (url) => {
        const href = String(url);
        if (href.includes("timedtext")) return { ok: true, status: 200, text: async () => JSON.stringify({ events: [{ tStartMs: 1000, segs: [{ utf8: "only three words" }] }] }) };
        return { ok: true, status: 200, text: async () => `<!DOCTYPE html><script>var ytInitialPlayerResponse = {"videoDetails":{"videoId":"fict0000096","title":"T","lengthSeconds":"600"},"captions":{"playerCaptionsTracklistRenderer":{"captionTracks":[{"baseUrl":"https://www.youtube.com/api/timedtext?v=fict0000096&lang=en","languageCode":"en"}]}}};</script>` };
      },
      now: NOW,
      cache: false,
      browser: {},
      openBrowser: async () => {
        throw new Error("browser");
      },
    });
    assert.deepEqual(short, { kind: "status", status: "no narration" });
  });
});

test("wording stays inside the fixed sentences, and shown change lines have no recurrence level", () => {
  const videos = Array.from({ length: 10 }, (_, index) => video(index + 1, { title: index < 7 ? `A you story ${index + 1}` : `Amber lantern anchor ${index + 1}` }));
  const ids = videos.map((item) => item.id);
  const result = run(videos, {
    videos: videos.map((item, index) => (index < 2 ? seg(item.id, PHRASE, index === 0 ? 12 : 40) : seg(item.id))),
    keepFlags: flags(ids, 8),
    labels: { beatOrder: Object.fromEntries(ids.map((id) => [id, "Open then close"])) },
  });
  const markdown = renderBreakdownParts(result);
  assert.doesNotMatch(markdown, BANNED);
  assert.doesNotMatch(markdown, /Unbox estimate|predict|revenue/);
  assert.equal(markdown.includes("copies"), false);
  assert.match(markdown, /in \d+ of the \d+ videos we read/);
  assert.doesNotMatch(markdown, /recurrence high \(provisional\)|recurrence medium \(provisional\)/);
  const playbook = markdown.slice(markdown.indexOf("## Channel playbook"));
  assert.doesNotMatch(playbook, /recurrence/);
  assert.doesNotMatch(playbook, new RegExp(COPIES));
  for (const line of [...result.change, ...result.notToCopy]) assert.equal(line.recurrence, undefined);
  for (const line of result.keep) assert.equal(line.provisional, true);
});

test("the same input gives the same JSON, and catchphrase order follows count, time, then video id", () => {
  const videos = Array.from({ length: 6 }, (_, index) => video(index + 1));
  const phraseA = "alpha bravo charlie delta echo";
  const phraseB = "zulu yankee xray whiskey victor";
  const inputs: BreakdownVideoInput[] = [
    { videoId: idOf(1), segments: [{ startSeconds: 40, text: phraseA }, { startSeconds: 10, text: `${phraseB} ${filler(idOf(1), 15)}` }] },
    { videoId: idOf(2), segments: [{ startSeconds: 11, text: `${phraseB} ${filler(idOf(2), 15)}` }] },
    { videoId: idOf(3), segments: [{ startSeconds: 50, text: `${phraseA} ${filler(idOf(3), 15)}` }] },
    seg(idOf(4)),
    seg(idOf(5)),
    seg(idOf(6)),
  ];
  const first = run(videos, { videos: inputs });
  const second = run(videos, { videos: inputs });
  assert.equal(JSON.stringify(first), JSON.stringify(second));
  const before = JSON.stringify(snap(videos));
  run(videos, { videos: inputs });
  assert.equal(JSON.stringify(snap(videos)), before);
  const earlier = findId(first, "catchphrase-1");
  const later = findId(first, "catchphrase-2");
  assert.deepEqual(earlier?.evidence.map((item) => item.videoId), [idOf(1), idOf(2)]);
  assert.equal(earlier?.evidence[0]?.startSeconds, 10);
  assert.deepEqual(later?.evidence.map((item) => item.videoId), [idOf(1), idOf(3)]);
  assert.equal(later?.evidence[0]?.startSeconds, 40);
  assert.equal(earlier?.text.includes(`"${phraseB}"`), true);
  assert.equal(later?.text.includes(`"${phraseA}"`), true);
  assert.equal(JSON.stringify(first).includes(phraseA), true);
  assert.equal(JSON.stringify(first).includes(phraseB), true);

  const tiedA = "cedar maple olive pine quartz";
  const tiedB = "raven stone timber umber violet";
  const tiedInputs: BreakdownVideoInput[] = [
    { videoId: idOf(1), segments: [{ startSeconds: 10, text: `${tiedA} ${filler(idOf(1), 15)}` }] },
    { videoId: idOf(2), segments: [{ startSeconds: 10, text: `${tiedB} ${filler(idOf(2), 15)}` }] },
    { videoId: idOf(3), segments: [{ startSeconds: 10, text: `${tiedA} ${filler(idOf(3), 15)}` }] },
    { videoId: idOf(4), segments: [{ startSeconds: 10, text: `${tiedB} ${filler(idOf(4), 15)}` }] },
    seg(idOf(5)),
    seg(idOf(6)),
  ];
  const tied = run(videos, { videos: tiedInputs });
  assert.deepEqual(findId(tied, "catchphrase-1")?.evidence.map((item) => item.videoId), [idOf(1), idOf(3)]);
  assert.deepEqual(findId(tied, "catchphrase-2")?.evidence.map((item) => item.videoId), [idOf(2), idOf(4)]);
});

test("evidence belongs to its line, a window can span segments, and a title-frame video outside the selection is not read", async () => {
  const videos = Array.from({ length: 6 }, (_, index) => video(index + 1, { title: index < 3 ? `A you story ${index + 1}` : `Amber lantern anchor ${index + 1}` }));
  const spanned: BreakdownVideoInput[] = videos.map((item, index) => {
    if (index > 1) return seg(item.id);
    return {
      videoId: item.id,
      segments: [
        { startSeconds: 12, text: "blue kettle" },
        { startSeconds: 40, text: `whistles at noon ${filler(item.id, 16)}` },
      ],
    };
  });
  const result = run(videos, { videos: spanned });
  const you = findId(result, "title-you");
  assert.ok(you);
  assert.equal(you.evidence.length, 3);
  for (const item of you.evidence) assert.match(item.title, /\byou\b/);
  const catchphrase = findId(result, "catchphrase-1");
  assert.deepEqual(catchphrase?.evidence.map((item: BreakdownEvidence) => item.videoId), [idOf(1), idOf(2)]);
  assert.equal(catchphrase?.evidence[0]?.startSeconds, 12);
  assert.equal(catchphrase?.evidence[1]?.startSeconds, 12);
  assert.equal(catchphrase?.evidence.some((item) => item.videoId === idOf(3)), false);

  const framed = [
    ...Array.from({ length: 13 }, (_, index) => video(index + 1, { title: `qa${index} qb${index} qc${index} ${index}`, views: 20_000 - index })),
    ...ING.map((title, index) => video(index + 14, { title, views: 100 - index })),
  ];
  const snapshot = snap(framed);
  const selected = selectBreakdown(snapshot, NOW);
  const built = buildBreakdown(snapshot, selected, { videos: selected.order.map((id) => ({ videoId: id, status: "no captions" as const })) });
  const frame = findId(built, "title-frame");
  assert.ok(frame);
  const outside = frame.evidence.map((item) => item.videoId).filter((id) => !selected.order.includes(id));
  assert.ok(outside.length > 0);
  const calls: string[] = [];
  await withCache(async () => {
    await runBreakdownCommand({
      files: [],
      refs: [],
      drop: [],
      add: [],
      confirm: false,
      snapshot,
      now: NOW,
      fetchTranscript: async (item) => {
        calls.push(item.id);
        return { kind: "status", status: "no captions" };
      },
      imageFetcher: null,
    });
  });
  assert.deepEqual(calls, selected.order);
  for (const id of outside) assert.equal(calls.includes(id), false);
});

test("the command allows --json, pauses on --confirm, and reads a fictional snapshot without a live fetch", () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-bd-cli-"));
  const file = join(dir, "channel.json");
  const videos = [1, 2].map((n) => video(n, { transcript: filler(idOf(n), 20) }));
  writeFileSync(file, JSON.stringify(snap(videos)));
  const block = join(dir, "block-live.mjs");
  writeFileSync(block, "globalThis.fetch = async () => { throw new Error('live fetch blocked in test'); };\n");
  const cli = (args: string[]) =>
    spawnSync(process.execPath, ["src/cli.ts", ...args], {
      encoding: "utf8",
      timeout: 60_000,
      env: { ...process.env, UNBOX_CACHE_DIR: dir, NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --import ${block}`.trim() },
    });

  const paused = cli(["breakdown", "--from", file, "--confirm", "--json"]);
  assert.equal(paused.status, 0, paused.stderr);
  assert.equal(paused.stdout, "");
  assert.match(paused.stderr, /Selected for a breakdown/);
  assert.match(paused.stderr, /Paused before reading transcripts\. Run the same command without --confirm to read them\./);
  assert.equal(existsSync(join(dir, "breakdowns", "UCfictional0000000000000.json")), false);

  const printed = cli(["breakdown", "--from", file, "--json"]);
  assert.equal(printed.status, 0, printed.stderr);
  const parsed = JSON.parse(printed.stdout) as BreakdownResult;
  assert.equal(parsed.readable, 2);
  assert.equal(parsed.transcriptsNotMeasured, "Not measured: transcripts for 2 of 2 selected videos. 3 needed.");
  assert.match(printed.stderr, /Selected for a breakdown/);
  assert.match(printed.stderr, /Read transcript 2 of 2/);
  assert.match(printed.stderr, /Breakdown:/);
  assert.doesNotMatch(printed.stdout, /Selected for a breakdown/);
  assert.equal(printed.stdout.includes(filler(idOf(1), 20)), false);
  const saved = readFileSync(join(dir, "breakdowns", "UCfictional0000000000000.json"), "utf8");
  assert.equal(saved, printed.stdout);

  const help = cli(["--help"]);
  assert.match(help.stdout, /reads those videos' transcripts/);
  assert.match(help.stdout, /--confirm/);
  assert.match(help.stdout, /--json/);
  assert.doesNotMatch(help.stdout, /does not read transcripts/);

  const rejected = cli(["breakdown", "--from", file, "--top", "3"]);
  assert.equal(rejected.status, 2);
  assert.match(rejected.stderr, /breakdown takes a channel or --from, and --drop, --add, --more, --confirm, --json, --format, --mine, --lang, --html, --no-open and --agent-labels/);
});

test("three numbered titles are one series line, and the selection need not include them", () => {
  const videos = [
    video(1, { title: "Hidden History #12" }),
    video(2, { title: "hidden history #4" }),
    video(3, { title: "HIDDEN HISTORY #7" }),
    video(4, { title: "Amber lantern anchor 4" }),
    video(5, { title: "Cedar hinge anchor 5" }),
  ];
  const result = run(videos, { videos: [] }, selectionOf(videos, { order: [idOf(4), idOf(5)] }));
  const line = findId(result, "series-1");
  assert.ok(line);
  assert.equal(result.notToCopy.filter((item) => item.id.startsWith("series-")).length, 1);
  assert.equal(line.part, "not-to-copy");
  assert.equal(line.seen, 3);
  assert.equal(line.of, 5);
  assert.equal(line.ofWhat, "titles");
  assert.equal(line.text, `Series name "Hidden History", seen in 3 of 5 titles.`);
  assert.doesNotMatch(line.text, /#12/);
  assertPolicy(line, ["Generic or Repetitive Content"], "creators' reports", "measured");
  assert.deepEqual(
    line.evidence.map((item) => item.videoId).sort(),
    [idOf(1), idOf(2), idOf(3)].sort(),
  );
  assert.deepEqual(
    line.evidence.map((item) => item.title).sort(),
    ["Hidden History #12", "hidden history #4", "HIDDEN HISTORY #7"].sort(),
  );
  assert.equal(line.evidence.every((item) => item.startSeconds === undefined), true);
  const markdown = renderBreakdownParts(result);
  assert.equal(markdown.split(line.text).length - 1, 1);
  assert.doesNotMatch(markdown, /A named phrase is not defined/);
  assert.equal(JSON.stringify(result).includes("Hidden History #12"), true);
  assert.equal(result.notMeasured.some((sentence) => sentence.includes("series names")), false);
});

test("a series line counts as a signature element once transcripts are measured", () => {
  const videos = [
    video(1, { title: "Hidden History #12" }),
    video(2, { title: "Hidden History #4" }),
    video(3, { title: "Hidden History #7" }),
    ...[4, 5, 6].map((n) => video(n)),
  ];
  const ids = videos.map((item) => item.id);
  const result = run(videos, { videos: readableOf(ids) });
  assert.equal(result.transcriptsNotMeasured, undefined);
  assert.ok(findId(result, "series-1"));
  assert.doesNotMatch(renderBreakdownParts(result), /No signature element found/);
  assert.doesNotMatch(renderBreakdownParts(result), /A named phrase is not defined/);
});

test("two numbered titles stay quiet", () => {
  const videos = [
    video(1, { title: "Hidden History #12" }),
    video(2, { title: "Hidden History #4" }),
    video(4, { title: "Amber lantern anchor 4" }),
    video(5, { title: "Cedar hinge anchor 5" }),
  ];
  const result = run(videos, { videos: [] });
  assert.equal(result.notToCopy.some((line) => line.id.startsWith("series-")), false);
  assert.doesNotMatch(renderBreakdownParts(result), /Hidden History/);
  assert.doesNotMatch(renderBreakdownParts(result), /A named phrase is not defined/);
});

test("a bracket label in three titles is one series line, and repeated ordinary words are not", () => {
  const videos = [
    video(1, { title: "Monday [Deep Dive] kettle" }),
    video(2, { title: "Tuesday [Deep Dive] valve" }),
    video(3, { title: "Friday [deep dive] fuse" }),
    video(4, { title: "Fixing a kettle switch" }),
    video(5, { title: "Fixing a kettle switch again" }),
  ];
  const result = run(videos, { videos: [] });
  const series = result.notToCopy.filter((line) => line.id.startsWith("series-"));
  assert.equal(series.length, 1);
  assert.equal(series[0]?.text, `Series name "[Deep Dive]", seen in 3 of 5 titles.`);
  assert.doesNotMatch(series[0]?.text ?? "", /Fixing a kettle/);
});

test("the same numbered stem in three opening lines is one series line, and the rest of the transcript stays out", () => {
  const rest = "Then the kettle cools on the quiet street today indeed.";
  const fourth = "Fourth marker stays unread in this fictional line.";
  const videos = [1, 2, 3].map((n) => video(n, { title: `Amber lantern anchor ${n}` }));
  const input = {
    videos: videos.map((item, index) => ({
      videoId: item.id,
      segments: [
        { startSeconds: 4, text: `Hidden History #${index + 3}.` },
        { startSeconds: 40, text: `${rest} ${filler(item.id, 16)} ${fourth}` },
      ],
    })),
  };
  const result = run(videos, input);
  const line = findId(result, "series-1");
  assert.ok(line);
  assert.equal(result.notToCopy.some((item) => item.text.includes(rest) || item.text.includes(fourth)), false);
  assert.equal(line.ofWhat, "readable videos");
  assert.equal(line.seen, 3);
  assert.equal(line.of, 3);
  assert.equal(line.text, `Series name "Hidden History", seen in 3 of 3 readable videos.`);
  assert.deepEqual(line.quotes, []);
  assert.equal(line.evidence.every((item) => item.startSeconds === 4), true);
  const markdown = renderBreakdownParts(result);
  const saved = JSON.stringify(result);
  assert.equal(markdown.includes("Hidden History"), true);
  assert.equal(markdown.includes(rest), false);
  assert.equal(markdown.includes(fourth), false);
  assert.equal(saved.includes(rest), false);
  assert.equal(saved.includes(fourth), false);
  assert.doesNotMatch(line.text, /blue kettle|whistles at noon/);
});

test("one numbered title and a stopword stem stay quiet", () => {
  const one = run([video(1, { title: "Hidden History #12" }), video(2, { title: "Amber lantern anchor 2" })], { videos: [] });
  assert.equal(one.notToCopy.some((line) => line.id.startsWith("series-")), false);
  const stopwords = run(
    [1, 2, 3].map((n) => video(n, { title: `The #${n}` })),
    { videos: [] },
  );
  assert.equal(stopwords.notToCopy.some((line) => line.id.startsWith("series-")), false);
  const functionWords = run(
    [1, 2, 3].map((n) => video(n, { title: `The And #${n}` })),
    { videos: [] },
  );
  assert.equal(functionWords.notToCopy.some((line) => line.id.startsWith("series-")), false);
});
