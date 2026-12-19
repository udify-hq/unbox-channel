// Channels and videos are invented. No real channel, video, title or transcript is used.
// Spec: design/specs/2026-12-09-your-channel.md at 0a76aaa on PR #112. Issue #35. Decisions 1A–7A.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { runBreakdownCommand } from "../src/breakdown-run.ts";
import { BREAKDOWN_LINES, TITLE_FRAMES } from "../src/config.ts";
import { EXPLAIN, SIGNALS } from "../src/explain.ts";
import { buildBreakdown, type BreakdownKeepFlag, type BreakdownResult } from "../src/signals/breakdown.ts";
import { selectBreakdown } from "../src/signals/breakdown-selection.ts";
import { compareMine, renderMine, type MineComparison, type MineRow } from "../src/signals/mine.ts";
import { quantile, uploadGapsDays } from "../src/stats.ts";
import { cadencePart } from "../src/signals/cadence.ts";
import { titleForms } from "../src/signals/title-forms.ts";
import type { ChannelSnapshot, TranscriptSegment, Video } from "../src/types.ts";

const DAY = 86_400_000;
const START = Date.parse("2025-01-01T00:00:00.000Z");
const FETCHED = "2026-06-01T00:00:00.000Z";
const REF_ID = "UCfictionalRef0000000001";
const MINE_ID = "UCfictionalMine000000001";
const KETTLE = "blue kettle whistles at noon";
const BANNED = /\b(clone|viral score|viral|safe|guaranteed|secret|formula|what works)\b|makes a video|penalis|penaliz|breaks a rule/i;
const HANDLE = "Not measured: the snapshot has no handle.";
const OLD = "Channel name and handle are not compared in this read.";
const LIVE = "breakdown does not fetch --mine. Give a snapshot JSON file. A live fetch is a later command.";
const FIXED = "Your channel is a column next to this reference. Looks alike means the row matches a pattern listed under Change, inside the reference range. Shares the system means the row matches a pattern listed under Keep, inside the range. Differs means the user's measurement is outside that range. On the name row, differs means the two channel names are not the same, and a name row is not a keep or change pattern. Inside the reference range, on a row that is not a keep or change line, is not either of those. This is not a score and it does not predict views.";
const COPIES = 'Same channel name "Fictional Mine".';
const OPENINGS = "Not measured: openings. An opening technique is judgment, and this comparison does not name one.";
const LATE = "Not measured: late turn. No share is defined.";
const FRAME = "[-ing word] a […]";

const idOf = (prefix: string, n: number) => `${prefix}${String(n).padStart(7, "0")}`;
const filler = (id: string, count = 20) => Array.from({ length: count }, (_, index) => `${id}w${index}`).join(" ");
const spoken = (id: string, extra = "") => (extra ? `${extra} ${filler(id, 16)}` : filler(id, 20));

function datesFromGaps(gaps: readonly number[]): string[] {
  const times = [START];
  for (const gap of gaps) times.push(times[times.length - 1]! + Math.round(gap * DAY));
  return times.reverse().map((ms) => new Date(ms).toISOString());
}

function video(prefix: string, n: number, title: string, over: Partial<Video> = {}): Video {
  return {
    id: idOf(prefix, n),
    title,
    durationSeconds: 600,
    views: 10_000 - n,
    publishedAt: "2026-05-01T00:00:00.000Z",
    ...over,
  };
}

function snap(title: string, id: string, videos: Video[], over: Partial<ChannelSnapshot> = {}): ChannelSnapshot {
  return { channel: { id, title }, source: "file", fetchedAt: FETCHED, videos, ...over };
}

function plainTitle(n: number): string {
  return `Fixing a alpha${n} beta${n}`;
}

function youTitle(n: number): string {
  return `Fixing a kettle${n} for you`;
}

function longTitle(n: number): string {
  return `Quiet morning notes about garden wax and linen cloth ${n}`;
}

function otherFrame(n: number): string {
  return `Making the gamma${n} delta${n}`;
}

const refLengths = [480, 540, 600, 660, 720, 780, 840, 900, 960, 1020];
const refGaps = [5, 6, 6, 7, 7, 8, 8, 9, 14];

function lengthChannel(title: string, id: string, lengths: readonly number[], gaps: readonly number[], prefix: string): ChannelSnapshot {
  const dates = datesFromGaps(gaps);
  const videos = lengths.map((durationSeconds, index) =>
    video(prefix, index + 1, `Amber lantern anchor ${index + 1}`, {
      durationSeconds,
      publishedAt: dates[index],
      views: 424242,
    }),
  );
  return snap(title, id, videos);
}

function compare(reference: ChannelSnapshot, mine: ChannelSnapshot, breakdown: BreakdownResult, input: Parameters<typeof compareMine>[3] = { videos: [] }): { result: MineComparison; markdown: string } {
  const result = compareMine(reference, mine, breakdown, input);
  return { result, markdown: renderMine(result) };
}

function row(result: MineComparison, id: string): MineRow {
  const found = result.rows.find((item) => item.id === id);
  assert.ok(found, id);
  return found;
}

function section(markdown: string): string {
  const at = markdown.indexOf("## Your channel");
  return at === -1 ? markdown : markdown.slice(at);
}

const built = (snapshot: ChannelSnapshot, input: Parameters<typeof buildBreakdown>[2] = { videos: [] }) =>
  buildBreakdown(snapshot, selectBreakdown(snapshot), input);

test("explain names the comparison, the floor of 5, and that the function does not fetch or score", () => {
  assert.equal(SIGNALS[SIGNALS.indexOf("next-video-blueprint") + 1], "mine");
  assert.equal(SIGNALS[SIGNALS.length - 1], "mine");
  const text = EXPLAIN.mine;
  assert.match(text, /5/);
  assert.match(text, /25th percentile/);
  assert.match(text, /75th percentile/);
  assert.match(text, new RegExp(String(TITLE_FRAMES.changeLineMinShare)));
  assert.match(text, new RegExp(String(BREAKDOWN_LINES.recurrenceLow)));
  assert.match(text, new RegExp(String(TITLE_FRAMES.minSeen)));
  assert.match(text, /Not measured: late turn\. No share is defined\./);
  assert.match(text, /does not fetch/);
  assert.match(text, /does not score/);
  assert.doesNotMatch(text, BANNED);
  const config = readFileSync(new URL("../src/config.ts", import.meta.url), "utf8");
  assert.equal(config.includes("export const MINE"), false);
  const source = readFileSync(new URL("../src/signals/mine.ts", import.meta.url), "utf8");
  assert.equal(/\bfetch\s*\(/.test(source), false);
  assert.equal(source.includes("Date.now"), false);
  assert.equal(source.includes("node:fs"), false);
  assert.equal(compareMine.length, 4);
});

test("1. below 5 long-form videos prints one sentence and no verdict", () => {
  const reference = lengthChannel("Fictional Reference", REF_ID, refLengths, refGaps, "ref");
  const four = [1, 2, 3, 4].map((n) => video("mine", n, longTitle(n), { durationSeconds: 400 }));
  const { result, markdown } = compare(reference, snap("Fictional Mine", MINE_ID, four), built(reference));
  assert.equal(result.notMeasured, "Not measured: 4 long-form videos, 5 needed.");
  assert.deepEqual(result.rows, []);
  assert.doesNotMatch(section(markdown), /differs|looks alike|shares the system|same name|inside the reference range/i);

  const unknown = [1, 2, 3, 4].map((n) => video("unk", n, longTitle(n), { durationSeconds: undefined }));
  const unknownResult = compareMine(reference, snap("Fictional Mine", MINE_ID, unknown), built(reference), { videos: [] });
  assert.equal(unknownResult.notMeasured, "Not measured: 0 long-form videos, 5 needed. Left out: 4 videos with no known length.");
  assert.deepEqual(unknownResult.rows, []);

  const shorts = [
    ...four,
    video("short", 1, "Short tape one", { durationSeconds: 180 }),
    video("short", 2, "Short tape two", { durationSeconds: 30 }),
  ];
  const withShorts = compareMine(reference, snap("Fictional Mine", MINE_ID, shorts), built(reference), { videos: [] });
  assert.equal(withShorts.notMeasured, "Not measured: 4 long-form videos, 5 needed. Left out: 2 Shorts.");
  assert.deepEqual(withShorts.rows, []);

  const oneEach = [
    ...four,
    video("short", 3, "Short tape three", { durationSeconds: 90 }),
    video("unk", 5, "No length tape", { durationSeconds: undefined }),
  ];
  const mixed = compareMine(reference, snap("Fictional Mine", MINE_ID, oneEach), built(reference), { videos: [] });
  assert.equal(mixed.notMeasured, "Not measured: 4 long-form videos, 5 needed. Left out: 1 Short and 1 video with no known length.");
});

test("illustration: length and cadence use the 25th and 75th percentiles", () => {
  const reference = lengthChannel("Fictional Reference", REF_ID, refLengths, refGaps, "ref");
  const breakdown = built(reference);
  const outside = lengthChannel("Fictional Mine", MINE_ID, Array.from({ length: 10 }, () => 1200), Array.from({ length: 9 }, () => 20), "out");
  const inside = lengthChannel("Fictional Mine", MINE_ID, Array.from({ length: 10 }, () => 720), Array.from({ length: 9 }, () => 7), "in");
  const out = compare(reference, outside, breakdown);
  const inn = compare(reference, inside, breakdown);
  const outLength = row(out.result, "mine:length");
  const inLength = row(inn.result, "mine:length");
  assert.equal(outLength.referenceRange, "10:15 to 14:45");
  assert.equal(outLength.userText, "20:00 · differs");
  assert.equal(outLength.verdict, "differs");
  assert.equal(outLength.rangeLow, 615);
  assert.equal(outLength.rangeHigh, 885);
  assert.equal(outLength.userValue, 1200);
  assert.equal(inLength.userText, "12:00 · inside the reference range");
  assert.equal(inLength.verdict, "inside the reference range");
  assert.equal(inLength.part, "neither");

  const gaps = uploadGapsDays(
    datesFromGaps(refGaps)
      .slice()
      .reverse()
      .map((iso) => Date.parse(iso)),
  );
  assert.equal(quantile(gaps, 0.25), 6);
  assert.equal(quantile(gaps, 0.75), 8);
  const outCadence = row(out.result, "mine:cadence");
  const inCadence = row(inn.result, "mine:cadence");
  assert.equal(outCadence.referenceRange, "6 to 8 days");
  assert.equal(outCadence.userText, "20 days · differs");
  assert.equal(outCadence.verdict, "differs");
  assert.equal(outCadence.rangeLow, 6);
  assert.equal(outCadence.rangeHigh, 8);
  assert.equal(outCadence.userValue, 20);
  assert.equal(inCadence.userText, "7 days · inside the reference range");
  assert.equal(inCadence.verdict, "inside the reference range");
  assert.equal(outCadence.part, "neither");
  assert.equal(outCadence.recurrence, undefined);
});

test("6. rounding does not decide the cadence or length verdict", () => {
  const lowGaps = [1, 2, 6.2, 7, 8, 9, 10, 11, 12];
  const userGaps = [1, 2, 3, 4, 6.1, 8, 9, 10, 11];
  const reference = lengthChannel("Fictional Reference", REF_ID, refLengths, lowGaps, "ref");
  const mine = lengthChannel("Fictional Mine", MINE_ID, refLengths, userGaps, "mine");
  const cadence = row(compare(reference, mine, built(reference)).result, "mine:cadence");
  assert.equal(cadence.rangeLow, 6.2);
  assert.equal(cadence.userValue, 6.1);
  assert.equal(cadence.verdict, "differs");
  assert.match(cadence.referenceRange ?? "", /^6 to /);
  assert.match(cadence.userText ?? "", /^6 days · differs$/);

  const refLens = [190, 200, 600, 601.6, 700, 800, 900, 1000, 1100, 1200];
  const referenceLength = lengthChannel("Fictional Reference", REF_ID, refLens, refGaps, "ref");
  const userLength = lengthChannel("Fictional Mine", MINE_ID, [400, 500, 599.6, 700, 800], [7, 7, 7, 7], "mine");
  const length = row(compare(referenceLength, userLength, built(referenceLength)).result, "mine:length");
  assert.equal(length.rangeLow, 600.4);
  assert.equal(length.userValue, 599.6);
  assert.equal(length.verdict, "differs");
  assert.match(length.referenceRange ?? "", /^10:00 to /);
  assert.equal(length.userText, "10:00 · differs");
});

test("7. cadence keeps its own floor of 10 while length is still compared", () => {
  const reference = lengthChannel("Fictional Reference", REF_ID, refLengths, refGaps, "ref");
  const dates = datesFromGaps([7, 7, 7, 7]);
  const mine = snap(
    "Fictional Mine",
    MINE_ID,
    [1, 2, 3, 4, 5].map((n) => video("mine", n, longTitle(n), { durationSeconds: 720, publishedAt: dates[n - 1] })),
  );
  const result = compare(reference, mine, built(reference)).result;
  const cadence = row(result, "mine:cadence");
  assert.equal(cadence.verdict, undefined);
  assert.equal(cadence.notMeasured, cadencePart(mine).notMeasured);
  assert.match(cadence.notMeasured ?? "", /10 needed/);
  assert.doesNotMatch(cadence.notMeasured ?? "", /80/);
  assert.match(cadence.referenceRange ?? "", /to/);
  assert.equal(cadence.rangeLow, undefined);
  const length = row(result, "mine:length");
  assert.ok(length.verdict);
  assert.equal(result.notMeasured, undefined);
  assert.ok(result.rows.length > 0);
});

test("3 and 4. a title frame prints the reference count and uses the change floor", () => {
  const videos = [
    ...Array.from({ length: 14 }, (_, index) => video("ref", index + 1, plainTitle(index + 1), { durationSeconds: 600 })),
    ...Array.from({ length: 13 }, (_, index) => video("ref", index + 20, `Amber${index} lantern${index} anchor${index} stone${index}`, { durationSeconds: 600 })),
  ];
  const reference = snap("Fictional Reference", REF_ID, videos);
  const breakdown = built(reference);
  const frameLine = breakdown.change.find((line) => line.id === "title-frame");
  assert.ok(frameLine);
  assert.equal(frameLine.seen, 14);
  assert.equal(frameLine.of, 27);

  const six = snap(
    "Fictional Mine",
    MINE_ID,
    [
      ...Array.from({ length: 6 }, (_, index) => video("six", index + 1, plainTitle(index + 1))),
      ...Array.from({ length: 4 }, (_, index) => video("six", index + 7, `Amber${index} lantern${index} anchor${index} stone${index}`)),
    ],
  );
  const alike = compare(reference, six, breakdown);
  const alikeRow = row(alike.result, "mine:frame");
  assert.match(alikeRow.referenceRange ?? "", /seen in 14 of 27 titles/);
  assert.match(alikeRow.referenceRange ?? "", /\[-ing word\] a \[…\]/);
  assert.equal(alikeRow.userText, "seen in 6 of 10 titles · looks alike");
  assert.equal(alikeRow.verdict, "looks alike");
  assert.equal(alikeRow.part, "change");
  assert.equal(alikeRow.recurrence, undefined);
  assert.doesNotMatch(alike.markdown, /40% to 60%/);
  assert.equal(JSON.stringify(alike.result).includes("424242"), false);
  assert.equal(JSON.stringify(alike.result).includes("score"), false);

  const two = snap(
    "Fictional Mine",
    MINE_ID,
    [
      ...Array.from({ length: 2 }, (_, index) => video("two", index + 1, plainTitle(index + 1))),
      ...Array.from({ length: 8 }, (_, index) => video("two", index + 3, longTitle(index + 3))),
    ],
  );
  assert.equal(row(compare(reference, two, breakdown).result, "mine:frame").verdict, "differs");

  const threeOfTwenty = snap(
    "Fictional Mine",
    MINE_ID,
    [
      ...Array.from({ length: 3 }, (_, index) => video("twenty", index + 1, plainTitle(index + 1))),
      ...Array.from({ length: 17 }, (_, index) => video("twenty", index + 4, longTitle(index + 4))),
    ],
  );
  const threeRow = row(compare(reference, threeOfTwenty, breakdown).result, "mine:frame");
  assert.equal(threeRow.userSeen, 3);
  assert.equal(threeRow.userOf, 20);
  assert.equal(threeRow.verdict, "differs");

  const second = snap(
    "Fictional Mine",
    MINE_ID,
    [
      ...Array.from({ length: 6 }, (_, index) => video("mix", index + 1, plainTitle(index + 1))),
      ...Array.from({ length: 7 }, (_, index) => video("mix", index + 7, otherFrame(index + 7))),
    ],
  );
  const forms = titleForms(second);
  assert.equal(forms.frames[0]?.pattern, "[-ing word] the […]");
  assert.equal(forms.frames[0]?.titles.length, 7);
  assert.equal(forms.frames[1]?.pattern, FRAME);
  assert.equal(forms.frames[1]?.titles.length, 6);
  const secondRow = row(compare(reference, second, breakdown).result, "mine:frame");
  assert.equal(secondRow.verdict, "looks alike");
  assert.equal(secondRow.userText, "seen in 6 of 13 titles · looks alike");
});

test("5. a listed you trait is not a keep line, and a shown title-you line uses the keep floor", () => {
  const listed = snap(
    "Fictional Reference",
    REF_ID,
    Array.from({ length: 10 }, (_, index) => video("ref", index + 1, index < 2 ? youTitle(index + 1) : plainTitle(index + 1))),
  );
  const listedBreakdown = built(listed);
  assert.equal(listedBreakdown.keep.some((line) => line.id === "title-you"), false);
  assert.ok(titleForms(listed).traits.some((trait) => trait.id === "you"));
  const userLists = snap(
    "Fictional Mine",
    MINE_ID,
    Array.from({ length: 5 }, (_, index) => video("mine", index + 1, index < 2 ? youTitle(index + 1) : longTitle(index + 1))),
  );
  const listedRow = row(compare(listed, userLists, listedBreakdown).result, "mine:trait:you");
  assert.equal(listedRow.verdict, "inside the reference range");
  assert.equal(listedRow.part, "neither");
  assert.equal(listedRow.recurrence, undefined);
  assert.doesNotMatch(listedRow.userText ?? "", /recurrence|shares the system/);

  const shown = snap(
    "Fictional Reference",
    REF_ID,
    Array.from({ length: 10 }, (_, index) => video("ref", index + 1, index < 7 ? `How you fix a loose kettle ${index}` : plainTitle(index + 1))),
  );
  const shownBreakdown = built(shown);
  const keep = shownBreakdown.keep.find((line) => line.id === "title-you");
  assert.ok(keep);
  assert.equal(keep.seen, 7);
  assert.equal(keep.of, 10);
  assert.equal(keep.recurrence, "medium");
  assert.equal(keep.provisional, true);

  const few = snap(
    "Fictional Mine",
    MINE_ID,
    Array.from({ length: 5 }, (_, index) => video("few", index + 1, index < 2 ? `How you fix a loose kettle ${index}` : longTitle(index + 1))),
  );
  const many = snap(
    "Fictional Mine",
    MINE_ID,
    Array.from({ length: 5 }, (_, index) => video("many", index + 1, index < 4 ? `How you fix a loose kettle ${index}` : longTitle(index + 1))),
  );
  const fewRow = row(compare(shown, few, shownBreakdown).result, "mine:trait:you");
  const manyRow = row(compare(shown, many, shownBreakdown).result, "mine:trait:you");
  assert.equal(fewRow.verdict, "differs");
  assert.equal(fewRow.userText, "seen in 2 of 5 videos · differs");
  assert.equal(manyRow.verdict, "shares the system");
  assert.equal(manyRow.part, "keep");
  assert.equal(manyRow.userText, "seen in 4 of 5 videos · shares the system");
  assert.equal(manyRow.recurrence, "medium");
  assert.equal(manyRow.provisional, true);
  assert.match(manyRow.referenceRange ?? "", /seen in 7 of 10 videos/);
  assert.match(manyRow.referenceRange ?? "", /recurrence medium \(provisional\)/);
  assert.doesNotMatch(manyRow.userText ?? "", /recurrence/);
  assert.equal(compare(shown, many, shownBreakdown).result.rows.filter((item) => item.id === "mine:trait:you").length, 1);
});

test("14. beat order on the function, and a command run names no beat order", () => {
  const reference = snap(
    "Fictional Reference",
    REF_ID,
    Array.from({ length: 10 }, (_, index) => video("ref", index + 1, plainTitle(index + 1))),
  );
  const ids = reference.videos.map((item) => item.id);
  const readable = ids.map((id) => ({ videoId: id, text: spoken(id) }));
  const labels = Object.fromEntries(ids.slice(0, 6).map((id) => [id, "opening then turn"]));
  const breakdown = built(reference, { videos: readable, labels: { beatOrder: labels } });
  const skeleton = breakdown.change.find((line) => line.id === "script-skeleton-1");
  assert.ok(skeleton);
  assert.match(skeleton.text, /seen in 6 of 10 videos/);

  const userIds = [1, 2, 3, 4, 5, 6].map((n) => idOf("beat", n));
  const mine = snap(
    "Fictional Mine",
    MINE_ID,
    userIds.map((id, index) => video("beat", index + 1, longTitle(index + 1))),
  );
  const userVideos = userIds.map((id) => ({ videoId: id, text: spoken(id) }));
  const two = Object.fromEntries(userIds.map((id, index) => [id, index < 2 ? "opening then turn" : "closed ending"]));
  const four = Object.fromEntries(userIds.map((id, index) => [id, index < 4 ? "Opening Then Turn" : "closed ending"]));
  const differs = compare(reference, mine, breakdown, { videos: userVideos, labels: { beatOrder: two } });
  const alike = compare(reference, mine, breakdown, { videos: userVideos, labels: { beatOrder: four } });
  assert.equal(row(differs.result, "mine:beat:script-skeleton-1").verdict, "differs");
  assert.match(row(differs.result, "mine:beat:script-skeleton-1").referenceRange ?? "", /opening then turn/);
  assert.match(row(differs.result, "mine:beat:script-skeleton-1").referenceRange ?? "", /seen in 6 of 10 videos/);
  assert.equal(row(differs.result, "mine:beat:script-skeleton-1").userText, "seen in 2 of 6 videos · differs");
  assert.equal(row(alike.result, "mine:beat:script-skeleton-1").verdict, "looks alike");
  assert.equal(row(alike.result, "mine:beat:script-skeleton-1").userText, "seen in 4 of 6 videos · looks alike");
  assert.equal(row(alike.result, "mine:beat:script-skeleton-1").recurrence, undefined);

  const unread = compare(reference, mine, breakdown, { videos: [] });
  const unreadRow = row(unread.result, "mine:beat:script-skeleton-1");
  assert.equal(unreadRow.verdict, undefined);
  assert.equal(unreadRow.notMeasured, "Not measured: beat order. The user's transcripts were not read.");
  assert.match(unreadRow.referenceRange ?? "", /seen in 6 of 10 videos/);

  const unnamed = compare(reference, mine, breakdown, { videos: userVideos });
  assert.equal(row(unnamed.result, "mine:beat:script-skeleton-1").notMeasured, "Not measured: beat order. No beat order was named.");
  assert.equal(row(unnamed.result, "mine:beat:script-skeleton-1").verdict, undefined);

  const tenIds = Array.from({ length: 10 }, (_, index) => idOf("half", index + 1));
  const ten = snap(
    "Fictional Mine",
    MINE_ID,
    tenIds.map((id, index) => video("half", index + 1, longTitle(index + 1))),
  );
  const tenVideos = tenIds.map((id) => ({ videoId: id, text: spoken(id) }));
  const three = Object.fromEntries(tenIds.map((id, index) => [id, index < 3 ? "opening then turn" : "closed ending"]));
  const five = Object.fromEntries(tenIds.map((id, index) => [id, index < 5 ? "opening then turn" : "closed ending"]));
  const threeRow = row(compare(reference, ten, breakdown, { videos: tenVideos, labels: { beatOrder: three } }).result, "mine:beat:script-skeleton-1");
  const fiveRow = row(compare(reference, ten, breakdown, { videos: tenVideos, labels: { beatOrder: five } }).result, "mine:beat:script-skeleton-1");
  assert.equal(threeRow.userSeen, 3);
  assert.equal(threeRow.userOf, 10);
  assert.equal(threeRow.verdict, "differs");
  assert.equal(threeRow.userText, "seen in 3 of 10 videos · differs");
  assert.equal(fiveRow.userSeen, 5);
  assert.equal(fiveRow.userOf, 10);
  assert.equal(fiveRow.verdict, "looks alike");
  assert.equal(fiveRow.userText, "seen in 5 of 10 videos · looks alike");
});

test("14. the command prints the skeleton range and does not fetch the user's transcripts", async () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-mine-beat-"));
  const previousCache = process.env.UNBOX_CACHE_DIR;
  process.env.UNBOX_CACHE_DIR = dir;
  const reference = snap(
    "Fictional Reference",
    REF_ID,
    Array.from({ length: 10 }, (_, index) => video("ref", index + 1, plainTitle(index + 1), { transcript: spoken(idOf("ref", index + 1)) })),
  );
  const labels = Object.fromEntries(reference.videos.slice(0, 6).map((item) => [item.id, "opening then turn"]));
  const quiet = snap(
    "Fictional Mine",
    MINE_ID,
    Array.from({ length: 5 }, (_, index) => video("quiet", index + 1, longTitle(index + 1))),
  );
  const named = snap(
    "Fictional Mine",
    MINE_ID,
    Array.from({ length: 5 }, (_, index) => video("named", index + 1, longTitle(index + 1), { transcript: spoken(idOf("named", index + 1)) })),
  );
  const refFile = join(dir, "reference.json");
  const quietFile = join(dir, "quiet.json");
  const namedFile = join(dir, "named.json");
  writeFileSync(refFile, JSON.stringify(reference));
  writeFileSync(quietFile, JSON.stringify(quiet));
  writeFileSync(namedFile, JSON.stringify(named));
  const calls: string[] = [];
  const shared = {
    files: [refFile],
    refs: [] as string[],
    drop: [] as string[],
    add: [] as string[],
    confirm: false,
    json: true,
    labels: { beatOrder: labels },
    fetcher: async () => {
      calls.push("fetch");
      throw new Error("live fetch");
    },
    fetchTranscript: async () => {
      calls.push("transcript");
      return { kind: "status" as const, status: "no captions" as const };
    },
    imageFetcher: null,
    cache: false,
  };
  const unread = await runBreakdownCommand({ ...shared, mine: quietFile });
  assert.equal(unread.status, 0, unread.stderr);
  const unreadMine = (JSON.parse(unread.stdout) as { mine: MineComparison }).mine;
  const unreadBeat = row(unreadMine, "mine:beat:script-skeleton-1");
  assert.match(unreadBeat.referenceRange ?? "", /seen in 6 of 10 videos/);
  assert.equal(unreadBeat.notMeasured, "Not measured: beat order. The user's transcripts were not read.");
  assert.equal(unreadBeat.verdict, undefined);

  const unnamed = await runBreakdownCommand({ ...shared, mine: namedFile });
  assert.equal(unnamed.status, 0, unnamed.stderr);
  const unnamedBeat = row((JSON.parse(unnamed.stdout) as { mine: MineComparison }).mine, "mine:beat:script-skeleton-1");
  assert.equal(unnamedBeat.notMeasured, "Not measured: beat order. No beat order was named.");
  assert.equal(unnamedBeat.verdict, undefined);
  assert.equal(calls.length, 0);
  if (previousCache === undefined) delete process.env.UNBOX_CACHE_DIR;
  else process.env.UNBOX_CACHE_DIR = previousCache;
});

test("2, 8, 9 and 15. differs on every compared row, and openings and late turn stay quiet", () => {
  const reference = snap(
    "Fictional Reference",
    REF_ID,
    [
      ...Array.from({ length: 8 }, (_, index) => video("ref", index + 1, plainTitle(index + 1), { durationSeconds: 600, publishedAt: datesFromGaps(Array.from({ length: 9 }, () => 7))[index] })),
      video("ref", 9, youTitle(9), { durationSeconds: 600, publishedAt: datesFromGaps(Array.from({ length: 9 }, () => 7))[8] }),
      video("ref", 10, youTitle(10), { durationSeconds: 600, publishedAt: datesFromGaps(Array.from({ length: 9 }, () => 7))[9] }),
    ],
  );
  const refIds = reference.videos.slice(0, 6).map((item) => item.id);
  const flag: BreakdownKeepFlag = {
    name: "late-turn",
    text: "Late turn at 77–84% of runtime",
    kind: "judgment",
    hook: true,
    values: Object.fromEntries(refIds.map((id) => [id, true])),
  };
  const breakdown = built(reference, {
    videos: refIds.map((id) => ({ videoId: id, segments: [{ startSeconds: 12, text: spoken(id) }] satisfies TranscriptSegment[] })),
    labels: { beatOrder: Object.fromEntries(refIds.map((id) => [id, "opening then turn"])) },
    keepFlags: [flag],
  });
  const userDates = datesFromGaps(Array.from({ length: 9 }, () => 30));
  const userIds = Array.from({ length: 10 }, (_, index) => idOf("mine", index + 1));
  const mine = snap(
    "Fictional Mine",
    MINE_ID,
    userIds.map((id, index) => video("mine", index + 1, longTitle(index + 1), { durationSeconds: 2000, publishedAt: userDates[index], views: 424242 })),
  );
  const userReadable = userIds.slice(0, 6);
  const labels = Object.fromEntries(userReadable.map((id, index) => [id, index === 0 ? KETTLE : "closed ending"]));
  const { result, markdown } = compare(reference, mine, breakdown, {
    videos: userReadable.map((id, index) => ({ videoId: id, text: spoken(id, index === 0 ? KETTLE : "") })),
    labels: { beatOrder: labels },
  });
  const compared = result.rows.filter((item) => item.verdict !== undefined);
  assert.ok(compared.length >= 6);
  for (const item of compared) assert.equal(item.verdict, "differs", item.id);
  const name = row(result, "mine:name");
  assert.equal(name.part, "neither");
  assert.equal(name.verdict, "differs");
  assert.equal(name.notMeasured, HANDLE);
  const openings = row(result, "mine:openings");
  const late = row(result, "mine:late-turn");
  assert.equal(openings.verdict, undefined);
  assert.equal(openings.notMeasured, OPENINGS);
  assert.equal(late.verdict, undefined);
  assert.equal(late.notMeasured, LATE);
  assert.doesNotMatch(markdown, /77|84/);
  assert.equal(markdown.includes(KETTLE), false);
  assert.equal(JSON.stringify(result).includes(KETTLE), false);
  assert.equal(JSON.stringify(result).includes("424242"), false);
  assert.doesNotMatch(markdown, /outperformer|viral score|Unbox estimate/);
  assert.equal(markdown.includes(FIXED), true);
  assert.equal(markdown.replace(FIXED, "").includes("predict"), false);
  assert.doesNotMatch(markdown, BANNED);
  assert.equal(markdown.includes("copies"), false);
  assert.deepEqual(
    result.rows.map((item) => item.id),
    result.rows.map((item) => item.id),
  );
  assert.ok(result.rows.findIndex((item) => item.id === "mine:openings") < result.rows.findIndex((item) => item.id === "mine:late-turn"));
  assert.ok(result.rows.findIndex((item) => item.id === "mine:late-turn") === result.rows.length - 1);
});

test("names match after trim without regard to case, and two internal spaces differ", () => {
  const reference = lengthChannel("Fictional Mine", REF_ID, refLengths, refGaps, "ref");
  const same = lengthChannel("fictional mine", MINE_ID, refLengths, refGaps, "mine");
  const spaced = lengthChannel("Fictional  Mine", MINE_ID, refLengths, refGaps, "mine");
  const matched = compare(reference, same, built(reference));
  const different = compare(reference, spaced, built(reference));
  const sameRow = row(matched.result, "mine:name");
  assert.equal(sameRow.verdict, "same name");
  assert.equal(sameRow.part, "neither");
  assert.equal(sameRow.referenceRange, "Fictional Mine");
  assert.match(sameRow.userText ?? "", new RegExp(COPIES.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.match(sameRow.userText ?? "", /· same name$/);
  assert.match(sameRow.text, /Impersonation \(Community Guidelines\)/);
  assert.match(sameRow.text, /official example/);
  assert.equal(sameRow.notMeasured, HANDLE);
  assert.equal(matched.markdown.includes("copies"), false);
  assert.equal(row(different.result, "mine:name").verdict, "differs");
  assert.equal(row(different.result, "mine:name").referenceRange, "Fictional Mine");
  assert.match(row(different.result, "mine:name").userText ?? "", /Fictional {2}Mine · differs/);
  assert.equal(different.markdown.includes("copies"), false);
  assert.doesNotMatch(different.markdown, /Impersonation/);
  assert.equal(row(matched.result, "mine:openings").notMeasured, OPENINGS);
  assert.equal(row(matched.result, "mine:late-turn").notMeasured, LATE);
});

test("a missing title frame, title trait, or script skeleton stays not measured", () => {
  const reference = lengthChannel("Fictional Reference", REF_ID, refLengths, refGaps, "ref");
  const mine = lengthChannel("Fictional Mine", MINE_ID, refLengths, refGaps, "mine");
  const breakdown = built(reference);
  breakdown.change = breakdown.change.filter((line) => line.id !== "title-frame" && !line.id.startsWith("script-skeleton-"));
  breakdown.keep = breakdown.keep.filter((line) => line.id !== "title-you");
  const forms = titleForms(reference);
  const result = compare(reference, mine, breakdown).result;
  if (forms.traits.length === 0) {
    assert.equal(row(result, "mine:trait:none").notMeasured, "Not measured: title traits. None is listed on the reference.");
    assert.equal(row(result, "mine:trait:none").verdict, undefined);
  }
  assert.equal(row(result, "mine:frame").notMeasured, "Not measured: title frame. The reference breakdown has no title-frame change line.");
  assert.equal(row(result, "mine:frame").verdict, undefined);
  assert.equal(row(result, "mine:beat:none").notMeasured, "Not measured: beat order. The reference breakdown has no script skeleton.");
  assert.equal(row(result, "mine:beat:none").verdict, undefined);
});

test("16. the same snapshots, breakdown and input give the same JSON", () => {
  const reference = lengthChannel("Fictional Reference", REF_ID, refLengths, refGaps, "ref");
  const mine = lengthChannel("Fictional Mine", MINE_ID, Array.from({ length: 10 }, () => 720), Array.from({ length: 9 }, () => 7), "mine");
  const breakdown = built(reference);
  const input = { videos: [] as [] };
  assert.deepEqual(compareMine(reference, mine, breakdown, input), compareMine(reference, mine, breakdown, input));
  const result = compareMine(reference, mine, breakdown, input);
  assert.deepEqual(
    result.rows.map((item) => item.id),
    compareMine(reference, mine, breakdown, input).rows.map((item) => item.id),
  );
  assert.match(renderMine(result), new RegExp(`\\[Fictional Mine\\]\\(https://www\\.youtube\\.com/channel/${MINE_ID}\\)\\.`));
  assert.equal(renderMine(result).replaceAll(`https://www.youtube.com/channel/${MINE_ID}`, "").includes(MINE_ID), false);
  assert.match(renderMine(result), /\| Row \| Reference range \| Your channel \|/);
});

test("10, 11, 12 and 13. the command refuses a duplicate and a live reference, and keeps the old sentence without --mine", async () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-mine-"));
  const previousCache = process.env.UNBOX_CACHE_DIR;
  process.env.UNBOX_CACHE_DIR = dir;
  const reference = lengthChannel("Fictional Reference", REF_ID, refLengths.slice(0, 5), refGaps.slice(0, 4), "ref");
  reference.videos = reference.videos.map((item) => ({ ...item, transcript: spoken(item.id) }));
  const mine = lengthChannel("Fictional Mine", MINE_ID, refLengths.slice(0, 5), refGaps.slice(0, 4), "mine");
  mine.videos = mine.videos.map((item) => ({ ...item, transcript: spoken(item.id) }));
  const refFile = join(dir, "reference.json");
  const mineFile = join(dir, "mine.json");
  writeFileSync(refFile, JSON.stringify(reference));
  writeFileSync(mineFile, JSON.stringify(mine));
  const calls: string[] = [];
  const fetcher = async () => {
    calls.push("fetch");
    throw new Error("live fetch");
  };

  writeFileSync(join(dir, "same.json"), JSON.stringify(reference));
  const duplicate = await runBreakdownCommand({
    files: [refFile],
    refs: [],
    drop: [],
    add: [],
    confirm: false,
    mine: join(dir, "same.json"),
    fetcher,
    fetchTranscript: async () => {
      calls.push("transcript");
      return { kind: "status", status: "no captions" };
    },
    imageFetcher: null,
    cache: false,
  });
  assert.equal(duplicate.status, 2);
  assert.equal(duplicate.stderr, `The same channel was given more than once (${REF_ID}). Give each channel once.\n`);
  assert.equal(calls.length, 0);

  const noIdRef = join(dir, "noid-ref.json");
  const noIdMine = join(dir, "noid-mine.json");
  const { channel: refChannel, ...refRest } = reference;
  const { channel: mineChannel, ...mineRest } = mine;
  writeFileSync(noIdRef, JSON.stringify({ ...refRest, channel: { title: "Fictional Reference" } }));
  writeFileSync(noIdMine, JSON.stringify({ ...mineRest, channel: { title: "Fictional Mine" } }));
  const open = await runBreakdownCommand({
    files: [noIdRef],
    refs: [],
    drop: [],
    add: [],
    confirm: false,
    mine: noIdMine,
    fetcher,
    fetchTranscript: async () => ({ kind: "status", status: "no captions" }),
    imageFetcher: null,
    cache: false,
  });
  assert.equal(open.status, 0, open.stderr);
  assert.doesNotMatch(open.stderr, /same channel was given more than once/);
  assert.match(section(open.stdout), /## Your channel/);
  assert.match(section(open.stdout), /Fictional Mine/);

  const liveHandle = await runBreakdownCommand({
    files: [refFile],
    refs: [],
    drop: [],
    add: [],
    confirm: false,
    mine: "@Fictional",
    fetcher,
    fetchTranscript: async () => {
      calls.push("transcript");
      return { kind: "status", status: "no captions" };
    },
    imageFetcher: null,
  });
  const liveUrl = await runBreakdownCommand({
    files: [refFile],
    refs: [],
    drop: [],
    add: [],
    confirm: false,
    mine: "https://www.youtube.com/@Fictional",
    fetcher,
    imageFetcher: null,
  });
  assert.equal(liveHandle.status, 2);
  assert.match(liveHandle.stderr, new RegExp(LIVE.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.equal(liveUrl.status, 2);
  assert.match(liveUrl.stderr, new RegExp(LIVE.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.equal(calls.filter((item) => item === "fetch").length, 0);

  const ran = await runBreakdownCommand({
    files: [refFile],
    refs: [],
    drop: [],
    add: [],
    confirm: false,
    json: true,
    mine: mineFile,
    fetchTranscript: async () => ({ kind: "status", status: "no captions" }),
    imageFetcher: null,
    cache: false,
  });
  assert.equal(ran.status, 0, ran.stderr);
  const parsed = JSON.parse(ran.stdout) as BreakdownResult & { mine?: MineComparison };
  assert.ok(parsed.mine);
  assert.equal(parsed.mine.channelId, MINE_ID);
  assert.equal(JSON.stringify(parsed).includes(OLD), false);
  assert.match(JSON.stringify(parsed.mine), new RegExp(HANDLE.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.equal(ran.stdout.includes(spoken(reference.videos[0]!.id)), false);
  const savedPath = ran.stderr.match(/Breakdown: (.+)\n/)?.[1];
  assert.ok(savedPath);
  const saved = readFileSync(savedPath, "utf8");
  assert.equal(saved.includes(OLD), false);
  assert.match(saved, new RegExp(HANDLE.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.equal(saved.includes("mine"), true);

  const markdown = await runBreakdownCommand({
    files: [refFile],
    refs: [],
    drop: [],
    add: [],
    confirm: false,
    mine: mineFile,
    fetchTranscript: async () => ({ kind: "status", status: "no captions" }),
    imageFetcher: null,
    cache: false,
  });
  assert.equal(markdown.status, 0, markdown.stderr);
  const yours = markdown.stdout.indexOf("## Your channel");
  const ideas = markdown.stdout.indexOf("## Next video ideas");
  assert.ok(ideas !== -1 && yours > ideas);
  assert.equal(markdown.stdout.includes(OLD), false);
  assert.match(section(markdown.stdout), new RegExp(HANDLE.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.match(section(markdown.stdout), /Not measured: beat order\. The reference breakdown has no script skeleton\./);

  const plain = await runBreakdownCommand({
    files: [refFile],
    refs: [],
    drop: [],
    add: [],
    confirm: false,
    fetchTranscript: async () => ({ kind: "status", status: "no captions" }),
    imageFetcher: null,
    cache: false,
  });
  assert.match(plain.stdout, new RegExp(OLD.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));

  const paused = await runBreakdownCommand({
    files: [refFile],
    refs: [],
    drop: [],
    add: [],
    confirm: true,
    mine: mineFile,
    fetchTranscript: async () => {
      calls.push("transcript");
      return { kind: "status", status: "no captions" };
    },
    imageFetcher: null,
  });
  assert.equal(paused.status, 0);
  assert.doesNotMatch(paused.stdout, /## Your channel/);
  assert.match(paused.stderr, /Paused before reading transcripts/);
  if (previousCache === undefined) delete process.env.UNBOX_CACHE_DIR;
  else process.env.UNBOX_CACHE_DIR = previousCache;
});

test("the flag belongs to breakdown, and a bad file exits 2 before a read", () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-mine-cli-"));
  const file = join(dir, "reference.json");
  const mineFile = join(dir, "mine.json");
  writeFileSync(file, JSON.stringify(lengthChannel("Fictional Reference", REF_ID, refLengths.slice(0, 5), refGaps.slice(0, 4), "ref")));
  writeFileSync(mineFile, JSON.stringify(lengthChannel("Fictional Mine", MINE_ID, refLengths.slice(0, 5), refGaps.slice(0, 4), "mine")));
  const block = join(dir, "block-live.mjs");
  writeFileSync(block, "globalThis.fetch = async () => { throw new Error('live fetch blocked in test'); };\n");
  const cli = (args: string[]) =>
    spawnSync(process.execPath, ["src/cli.ts", ...args], {
      encoding: "utf8",
      timeout: 20_000,
      env: { ...process.env, UNBOX_CACHE_DIR: dir, NODE_OPTIONS: `--import ${block}` },
    });

  const onChannel = cli(["channel", "--from", file, "--mine", mineFile]);
  assert.equal(onChannel.status, 2);
  assert.match(onChannel.stderr, /--mine belongs to the breakdown command/);
  assert.equal(onChannel.stdout, "");

  const handle = cli(["breakdown", "--from", file, "--mine", "@Fictional"]);
  assert.equal(handle.status, 2);
  assert.match(handle.stderr, new RegExp(LIVE.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  const url = cli(["breakdown", "--from", file, "--mine", "https://www.youtube.com/@Fictional"]);
  assert.equal(url.status, 2);
  assert.match(url.stderr, new RegExp(LIVE.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));

  const twice = cli(["breakdown", "--from", file, "--mine", mineFile, "--mine", file]);
  assert.equal(twice.status, 2);
  assert.match(twice.stderr, /breakdown takes one --mine/);
  const missing = cli(["breakdown", "--from", file, "--mine"]);
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /--mine needs a snapshot JSON file/);

  const bad = join(dir, "bad.json");
  writeFileSync(bad, JSON.stringify({ hello: 1 }));
  const notSnapshot = cli(["breakdown", "--from", file, "--mine", bad]);
  assert.equal(notSnapshot.status, 2);
  assert.match(notSnapshot.stderr, /is not a channel snapshot/);

  const help = cli(["--help"]);
  assert.match(help.stdout, /--mine/);
  assert.match(help.stdout, /The default command is the breakdown/);
  assert.match(help.stdout, /breakdown --from/);

  const rejected = cli(["breakdown", "--from", file, "--top", "3"]);
  assert.equal(rejected.status, 2);
  assert.match(rejected.stderr, /--mine/);
});
