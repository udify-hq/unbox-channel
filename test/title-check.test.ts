// Channels, titles and video ids are invented. No real channel or video is named.
// Issue #13. Spec: design/specs/2026-12-09-differentiation-check.md at 71d2428.
// Decisions 1B, 2A, 3A, 4A, 5A, 6A, 7A, 8A, 9A.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { TITLE_CHECK, TITLE_FRAMES } from "../src/config.ts";
import { EXPLAIN, SIGNALS } from "../src/explain.ts";
import { runDiffCommand } from "../src/diff-run.ts";
import { buildBreakdown, type BreakdownResult } from "../src/signals/breakdown.ts";
import { selectBreakdown } from "../src/signals/breakdown-selection.ts";
import { checkDraftTitles, renderTitleCheck, type TitleCheckBreakdown } from "../src/signals/title-check.ts";
import { titleForms, titleTraitLabel, titleTraits } from "../src/signals/title-forms.ts";
import { topVsRest } from "../src/signals/top-vs-rest.ts";
import { usualLevel } from "../src/signals/usual-level.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const ELLIPSIS = "\u2026";
const FRAME = `[-ing word] a [${ELLIPSIS}]`;
const CH0 = "UCfictionalDraftBench000";
const CH1 = "UCfictionalDraftBench001";
const NO_OVERLAP = "No overlap found with the channels you broke down";
const NO_PATTERN = "No clear pattern.";
const NONE_MORE = "No trait is clearly more common among top videos.";
const DIRECTIONS = "Not measured: directions. An agent writes 2 or 3, and this command does not.";
const CHECKED = "Checked against local breakdown files. Nothing was read from YouTube.";
const UNSLOP = "For a deeper check of your own channel against repetition, Unslop is a separate tool.";
const ESTIMATE = "Unbox estimate · not YouTube data.";
const NOT_MEASURED = (id: string) => `Not measured: title traits more common among top videos are not in this breakdown (${id}).`;
const PLANTED = "planted copper hinges narration";
const BANNED = /\b(clone|viral score|viral|safe|guaranteed|secret|formula|what works|original)\b|makes a video|penalis|penaliz|breaks a rule|near-duplicate|near duplicate|\bviews\b|\brevenue\b/i;

const NUMBER_LINE = 'Contains a number: seen in 4 of 5 top videos vs 6 of 22 others · more common among top videos (provisional)';
const YOU_LINE = 'Addresses the viewer ("you"): seen in 4 of 5 top videos vs 2 of 22 others · more common among top videos (provisional)';
const DIR_A = "name the fault in your own words instead of the channel's frame";
const DIR_B = "Keep a number in the title, and drop the shared frame.";
const DIR_GAP = "Keep fixing, and name the dead power bank in your own words";
const DIR_COPY = "Just print Fixing a dead power bank as the title.";

const channel0Titles = [
  ["fict0000001", "Fixing a dead power bank"],
  ["fict0000002", "Making a test lead set"],
  ["fict0000003", "Building a crystal set"],
  ["fict0000004", "Why glass cracks in winter"],
  ["fict0000005", "A short note on wax"],
  ["fict0000006", "Maps of the old yard"],
  ["fict0000007", "Quiet hours at the bench"],
  ["fict0000008", "The second fictional tape"],
] as const;

const channel1Titles = [
  ["fict0000011", "Sanding a rough board"],
  ["fict0000012", "Gluing a loose joint"],
  ["fict0000013", "Planing a warped top"],
  ["fict0000014", "Where the river bends"],
] as const;

const stored = [
  { id: "number", label: "Contains a number", top: [4, 5] as [number, number], rest: [6, 22] as [number, number] },
  { id: "you", label: 'Addresses the viewer ("you")', top: [4, 5] as [number, number], rest: [2, 22] as [number, number] },
];

const rows = (titles: readonly (readonly [string, string])[]) => titles.map(([videoId, title]) => ({ videoId, title }));

const channel0 = (): TitleCheckBreakdown => ({ channelId: CH0, longFormTitles: rows(channel0Titles), titleTraitsMoreCommon: stored.map((trait) => ({ ...trait, top: [...trait.top] as [number, number], rest: [...trait.rest] as [number, number] })) });
const channel1 = (): TitleCheckBreakdown => ({ channelId: CH1, longFormTitles: rows(channel1Titles), titleTraitsMoreCommon: [] });
const both = () => [channel0(), channel1()];

const markdown = (title: string, breakdowns = both(), directions?: string[]) => {
  const result = checkDraftTitles([title], breakdowns, directions);
  return { result, text: renderTitleCheck(result, breakdowns) };
};

const section = (text: string, heading: string) => {
  const start = text.indexOf(heading);
  assert.ok(start >= 0, heading);
  const rest = text.slice(start + heading.length);
  const next = rest.search(/\n#### |\n### |\nFor a deeper check/);
  return (next === -1 ? rest : rest.slice(0, next)).trim();
};

const hasKey = (value: unknown, key: string): boolean => {
  if (Array.isArray(value)) return value.some((item) => hasKey(item, key));
  if (value && typeof value === "object") {
    for (const [name, item] of Object.entries(value)) {
      if (name === key || hasKey(item, key)) return true;
    }
  }
  return false;
};

test("config: similarity is 70 and stays provisional until calibration", () => {
  assert.equal(TITLE_CHECK.similarityPercent, 70);
  assert.equal(TITLE_CHECK.provisional, true);
  assert.equal(SIGNALS[SIGNALS.length - 1], "mine");
  assert.equal(SIGNALS[SIGNALS.indexOf("video-teardown") + 1], "diff");
  assert.equal(SIGNALS[SIGNALS.indexOf("diff") + 1], "visual-style");
  assert.equal(SIGNALS[SIGNALS.indexOf("visual-style") + 1], "next-video-ideas");
  const text = EXPLAIN.diff;
  assert.match(text, /70/);
  assert.match(text, /provisional until calibration \(#17\)/);
  assert.match(text, /No overlap found with the channels you broke down/);
  assert.match(text, /does not read/);
  assert.match(text, /does not call a model/);
  assert.match(text, new RegExp(String(TITLE_FRAMES.minTitles)));
  assert.match(text, /15%/);
  assert.doesNotMatch(text, BANNED);
  const source = readFileSync(new URL("../src/signals/title-check.ts", import.meta.url), "utf8");
  assert.equal(/\bfetch\s*\(/.test(source), false);
  assert.equal(source.includes("Date.now"), false);
  assert.equal(source.includes("node:fs"), false);
  assert.equal(checkDraftTitles.length, 3);
});

test("1. quiet: notes on garden wax is the no-overlap sentence and nothing else in part 1", () => {
  const { result, text } = markdown("Notes on garden wax");
  const draft = result.drafts[0]!;
  assert.equal(draft.overlap, false);
  assert.equal(draft.nearDuplicate, undefined);
  assert.equal(section(text, "#### Too close to an existing title"), NO_OVERLAP);
  assert.equal(text.includes("%"), false);
  assert.equal(text.includes("Similarity"), false);
  assert.doesNotMatch(text, /\bsafe\b|\boriginal\b/i);
  assert.equal(draft.directions.length, 0);
  assert.equal(draft.directionsNotMeasured, undefined);
  assert.equal(text.includes(DIRECTIONS), false);
  assert.equal(text.includes(DIR_A), false);
});

test("2. a near-duplicate is not a clean bill, and a score under 70 is not a line", () => {
  const exact = markdown("Fixing a dead power bank");
  const hit = exact.result.drafts[0]!.nearDuplicate;
  assert.ok(hit);
  assert.equal(hit.percent, 100);
  assert.equal(hit.threshold, 70);
  assert.equal(hit.provisional, true);
  assert.equal(hit.videoId, "fict0000001");
  assert.equal(hit.title, "Fixing a dead power bank");
  assert.equal(hit.channelId, CH0);
  assert.match(exact.text, /Similarity 100% to fict0000001 on this channel\. Threshold 70% \(provisional\)\./);
  assert.match(exact.text, /Evidence: "Fixing a dead power bank" \(fict0000001\) on this channel\./);
  assert.doesNotMatch(exact.text, /\bsafe\b|\boriginal\b|near-duplicate|near duplicate/i);

  const close = markdown("Fixing a dead power supply", [{ channelId: CH0, longFormTitles: [{ videoId: "fict0000001", title: "Fixing a dead power bank" }], titleTraitsMoreCommon: [] }]);
  assert.equal(close.result.drafts[0]!.nearDuplicate?.percent, 75);
  assert.match(close.text, /Similarity 75% to fict0000001 on this channel\. Threshold 70% \(provisional\)\./);
  assert.equal(close.result.drafts[0]!.frames.length, 0);

  const far = markdown("How to fix a radio", [{ channelId: CH0, longFormTitles: [{ videoId: "fict0000093", title: "How to fix a kettle" }], titleTraitsMoreCommon: [] }]);
  assert.equal(far.result.drafts[0]!.overlap, false);
  assert.equal(far.result.drafts[0]!.nearDuplicate, undefined);
  assert.equal(section(far.text, "#### Too close to an existing title"), NO_OVERLAP);
  assert.equal(far.text.includes("%"), false);
});

test("3. a frame is reported without a percentage, including one below the 30% change line", () => {
  const { result, text } = markdown("Winding a coil form");
  const draft = result.drafts[0]!;
  assert.equal(draft.nearDuplicate, undefined);
  assert.equal(text.includes("%"), false);
  assert.equal(text.includes("Similarity"), false);
  assert.equal(draft.frames.length, 2);
  assert.equal(draft.frames[0]!.pattern, FRAME);
  assert.equal(draft.frames[0]!.seen, 3);
  assert.equal(draft.frames[0]!.of, 8);
  assert.deepEqual(draft.frames[0]!.evidence.map((item) => item.videoId), ["fict0000001", "fict0000002", "fict0000003"]);
  assert.equal(draft.frames[1]!.seen, 3);
  assert.equal(draft.frames[1]!.of, 4);
  assert.match(text, /Title frame "\[-ing word\] a \[…\]", the same frame once topic words are masked, seen in 3 of 8 titles on this channel\. Evidence: "Fixing a dead power bank" \(fict0000001\); "Making a test lead set" \(fict0000002\); "Building a crystal set" \(fict0000003\)\./);
  assert.match(text, /Title frame "\[-ing word\] a \[…\]", the same frame once topic words are masked, seen in 3 of 4 titles on this channel\. Evidence: "Sanding a rough board" \(fict0000011\); "Gluing a loose joint" \(fict0000012\); "Planing a warped top" \(fict0000013\)\./);
  assert.doesNotMatch(section(text, "#### Too close to an existing title"), /provisional|fill in|___/);
  assert.equal(text, windingMarkdown());

  const fillers = Array.from({ length: 17 }, (_, index) => ({ videoId: `fict${String(100 + index).padStart(7, "0")}`, title: `Quiet${index} hours${index} bench${index}` }));
  const wide: TitleCheckBreakdown = {
    channelId: CH0,
    longFormTitles: [...rows(channel0Titles.slice(0, 3)), ...fillers],
    titleTraitsMoreCommon: [],
  };
  assert.equal(wide.longFormTitles.length, 20);
  assert.ok(3 / 20 < TITLE_FRAMES.changeLineMinShare);
  const low = markdown("Winding a coil form", [wide]);
  assert.equal(low.result.drafts[0]!.frames.length, 1);
  assert.equal(low.result.drafts[0]!.frames[0]!.seen, 3);
  assert.equal(low.result.drafts[0]!.frames[0]!.of, 20);
  assert.match(low.text, /seen in 3 of 20 titles/);
});

test("4. a phrase needs two breakdowns and does not replace the frame lines", () => {
  const { result, text } = markdown("Winding a coil form");
  assert.deepEqual(result.drafts[0]!.phrases, [{ pattern: FRAME, seen: 2, of: 2 }]);
  assert.match(text, /Phrase "\[-ing word\] a \[…\]", seen in 2 of 2 channels\./);
  assert.match(text, /seen in 3 of 8 titles/);
  assert.match(text, /seen in 3 of 4 titles/);
  const one = markdown("Winding a coil form", [channel0()]);
  assert.deepEqual(one.result.drafts[0]!.phrases, []);
  assert.equal(one.text.includes("Phrase"), false);
  assert.equal(one.result.drafts[0]!.frames.length, 1);
  assert.match(one.text, /seen in 3 of 8 titles on this channel/);

  const third = channel0();
  third.channelId = "UCfictionalDraftBench002";
  third.longFormTitles = [{ videoId: "fict0000021", title: "Where the river bends" }];
  const three = markdown("Winding a coil form", [channel0(), channel1(), third]);
  assert.deepEqual(three.result.drafts[0]!.phrases, [{ pattern: FRAME, seen: 2, of: 3 }]);
  assert.equal(three.result.drafts[0]!.frames.length, 2);
});

test("5. stopword-only titles are 0%, not a division by zero", () => {
  const { result, text } = markdown("How to", [{ channelId: CH0, longFormTitles: [{ videoId: "fict0000092", title: "Why we" }], titleTraitsMoreCommon: [] }]);
  assert.equal(result.drafts[0]!.overlap, false);
  assert.equal(result.drafts[0]!.nearDuplicate, undefined);
  assert.equal(section(text, "#### Too close to an existing title"), NO_OVERLAP);
  assert.equal(text.includes("%"), false);
});

test("6. part 2 copies counts, stays quiet, and does not add channels together", () => {
  const coils = markdown("3 coils on your bench");
  const draft = coils.result.drafts[0]!;
  assert.equal(draft.overlap, false);
  assert.equal(section(coils.text, "#### Too close to an existing title"), NO_OVERLAP);
  assert.equal(draft.traits.length, 2);
  assert.equal(draft.traits[0]!.channelId, CH0);
  assert.deepEqual(draft.traits[0]!.top, [4, 5]);
  assert.deepEqual(draft.traits[0]!.rest, [6, 22]);
  assert.deepEqual(draft.traits[1]!.top, [4, 5]);
  assert.deepEqual(draft.traits[1]!.rest, [2, 22]);
  assert.match(coils.text, new RegExp(NUMBER_LINE.replace(/[()]/g, "\\$&")));
  assert.match(coils.text, new RegExp(YOU_LINE.replace(/[()]/g, "\\$&")));
  assert.match(coils.text, new RegExp(`${NUMBER_LINE.replace(/[()]/g, "\\$&")} \\(this channel\\)`));
  assert.equal(coils.text.includes(CH0), false);
  assert.match(section(coils.text, "#### Follows a measured pattern"), new RegExp(ESTIMATE.replace(/[·.]/g, "\\$&")));
  assert.equal(coils.text.includes("6 words or fewer"), false);
  assert.equal(coils.text.includes("words-short"), false);
  assert.equal(section(coils.text, "#### Follows a measured pattern").includes(CH1), false);
  assert.equal(coils.text.includes(NO_PATTERN), false);
  assert.equal(coils.text.includes(NONE_MORE), false);
  assert.equal(coils.text.includes("5 of 8"), false);
  assert.equal(coils.text.includes("8 of 44"), false);

  const winding = markdown("Winding a coil form");
  assert.equal(winding.result.drafts[0]!.traits.length, 0);
  assert.equal(section(winding.text, "#### Follows a measured pattern"), NO_PATTERN);
  assert.equal(section(winding.text, "#### Follows a measured pattern").includes(ESTIMATE), false);
  assert.equal(winding.text.includes("4 of 5"), false);

  const reason = "custom ages stay in the file";
  const missing = markdown("3 coils on your bench", [{ channelId: CH0, longFormTitles: rows(channel0Titles), titleTraitsNotMeasured: reason }]);
  assert.deepEqual(missing.result.drafts[0]!.traits, []);
  assert.deepEqual(missing.result.drafts[0]!.traitsNotMeasured, [NOT_MEASURED(CH0)]);
  assert.match(missing.text, /Not measured: title traits more common among top videos are not in this breakdown \(this channel\)\./);
  assert.equal(missing.text.includes(CH0), false);
  assert.equal(missing.text.includes(reason), false);
  assert.equal(missing.text.includes("4 of 5"), false);
  assert.equal(section(missing.text, "#### Follows a measured pattern").includes(ESTIMATE), false);
  assert.equal(missing.text.includes(NO_PATTERN), false);

  const absent = markdown("Winding a coil form", [{ channelId: CH0, longFormTitles: rows(channel0Titles) }]);
  assert.deepEqual(absent.result.drafts[0]!.traitsNotMeasured, [NOT_MEASURED(CH0)]);

  const empty = markdown("3 coils on your bench", [channel1(), { ...channel0(), titleTraitsMoreCommon: [] }]);
  assert.equal(section(empty.text, "#### Follows a measured pattern"), NONE_MORE);
  assert.equal(empty.text.includes(ESTIMATE), false);
  assert.equal(empty.text.includes(NO_PATTERN), false);

  const summed = markdown("3 coils on your bench", [
    channel0(),
    { channelId: CH1, longFormTitles: rows(channel1Titles), titleTraitsMoreCommon: [{ id: "number", label: "Contains a number", top: [1, 3], rest: [2, 9] }] },
  ]);
  assert.equal(summed.result.drafts[0]!.traits.length, 3);
  assert.deepEqual(summed.result.drafts[0]!.traits[2]!.top, [1, 3]);
  assert.deepEqual(summed.result.drafts[0]!.traits[2]!.rest, [2, 9]);
  assert.equal(summed.text.includes("5 of 8"), false);
  assert.match(summed.text, /1 of 3 top videos vs 2 of 9 others/);

  const unknown = markdown("3 coils on your bench", [{
    channelId: CH0,
    longFormTitles: rows(channel0Titles),
    titleTraitsMoreCommon: [{ id: "length-long", label: "Longer than the median", top: [4, 5], rest: [1, 10] }, ...stored],
  }]);
  assert.equal(unknown.result.drafts[0]!.traits.some((trait) => trait.id === "length-long"), false);
  assert.equal(unknown.text.includes("Longer than the median"), false);

  const mixed = markdown("Winding a coil form", [channel0(), { channelId: CH1, longFormTitles: rows(channel1Titles) }]);
  assert.match(mixed.text, /Not measured: title traits more common among top videos are not in this breakdown \(this channel\)\./);
  assert.equal(mixed.text.includes(CH1), false);
  assert.match(mixed.text, new RegExp(NO_PATTERN.replace(".", "\\.")));
  assert.equal(mixed.result.drafts[0]!.traits.length, 0);
});

test("7. directions are the caller's, and a rewritten title or a banned word is not printed", () => {
  const none = markdown("Fixing a dead power bank");
  assert.equal(none.result.drafts[0]!.directionsNotMeasured, DIRECTIONS);
  assert.deepEqual(none.result.drafts[0]!.directions, []);
  assert.match(none.text, new RegExp(DIRECTIONS.replace(/[.]/g, "\\$&")));
  assert.equal(none.result.drafts[0]!.kind.directions, "judgment");
  assert.doesNotMatch(DIRECTIONS, /\bsafe\b|\boriginal\b/i);

  const two = markdown("Fixing a dead power bank", both(), [DIR_A, DIR_B]);
  assert.deepEqual(two.result.drafts[0]!.directions, [DIR_A, DIR_B]);
  assert.equal(two.result.drafts[0]!.directionsNotMeasured, undefined);
  assert.equal(two.result.drafts[0]!.kind.directions, "judgment");
  assert.match(two.text, new RegExp(DIR_A.replace(/[()]/g, "\\$&")));
  assert.match(two.text, new RegExp(DIR_B.replace(/[.]/g, "\\$&")));

  const rejected = markdown("Fixing a dead power bank", both(), [DIR_A, DIR_GAP, DIR_COPY, "This draft is safe and original."]);
  assert.deepEqual(rejected.result.drafts[0]!.directions, [DIR_A, DIR_GAP]);
  assert.equal(rejected.text.includes(DIR_COPY), false);
  assert.doesNotMatch(rejected.text, /\bsafe\b|\boriginal\b/i);

  const one = markdown("Fixing a dead power bank", both(), [DIR_A]);
  assert.deepEqual(one.result.drafts[0]!.directions, []);
  assert.equal(one.result.drafts[0]!.directionsNotMeasured, DIRECTIONS);
  assert.equal(one.text.includes(DIR_A), false);

  const four = markdown("Fixing a dead power bank", both(), [DIR_A, DIR_B, DIR_GAP, "Describe the job without the shared opening."]);
  assert.deepEqual(four.result.drafts[0]!.directions, [DIR_A, DIR_B, DIR_GAP]);
  assert.equal(four.text.includes("Describe the job without the shared opening."), false);

  const phrase = markdown("Fixing a dead power bank", both(), [DIR_A, DIR_B, "Please copy what works here."]);
  assert.deepEqual(phrase.result.drafts[0]!.directions, [DIR_A, DIR_B]);
  assert.equal(phrase.text.includes("copy what works"), false);

  const quiet = markdown("Notes on garden wax", both(), [DIR_A, DIR_B]);
  assert.deepEqual(quiet.result.drafts[0]!.directions, []);
  assert.equal(quiet.result.drafts[0]!.directionsNotMeasured, undefined);
  assert.equal(quiet.text.includes(DIR_A), false);
  assert.equal(quiet.text.includes(DIRECTIONS), false);

  let called = 0;
  const caller = () => {
    called += 1;
  };
  const withCaller = channel0() as TitleCheckBreakdown & { model?: () => void };
  withCaller.model = caller;
  checkDraftTitles(["Winding a coil form"], [withCaller], undefined, caller as never);
  assert.equal(called, 0);
});

test("8. a transcript on the breakdown is not copied into the result", () => {
  const doc = channel0() as TitleCheckBreakdown & { transcript?: string; segments?: unknown; quote?: string };
  doc.transcript = PLANTED;
  doc.segments = [{ text: PLANTED }];
  doc.quote = PLANTED;
  const result = checkDraftTitles(["Winding a coil form"], [doc]);
  const blob = JSON.stringify(result) + renderTitleCheck(result, [doc]);
  assert.equal(blob.includes(PLANTED), false);
  assert.equal(hasKey(result, "transcript"), false);
  assert.equal(hasKey(result, "segments"), false);
  assert.equal(hasKey(result, "quote"), false);
});

test("9. missing input is not the no-overlap sentence", () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-diff-"));
  const empty = runDiffCommand({ titles: ["Notes on garden wax"], against: [], directory: dir });
  assert.equal(empty.status, 2);
  assert.equal(empty.stdout, "");
  assert.equal(empty.stderr, "No breakdown found. Run unbox-channel breakdown --from <snapshot.json> first, or give --against <breakdown.json>.\n");
  assert.equal(empty.stderr.includes(NO_OVERLAP), false);

  const missing = runDiffCommand({ titles: ["Notes on garden wax"], against: [join(dir, "missing.json")] });
  assert.equal(missing.status, 2);
  assert.equal(missing.stdout, "");
  assert.match(missing.stderr, /is not an Unbox breakdown/);
  assert.equal(missing.stdout.includes(NO_OVERLAP), false);

  const bad = join(dir, "bad.json");
  writeFileSync(bad, "{not json");
  const parsed = runDiffCommand({ titles: ["Notes on garden wax"], against: [bad] });
  assert.equal(parsed.status, 2);
  assert.equal(parsed.stdout, "");
  assert.match(parsed.stderr, /is not an Unbox breakdown/);

  const sameA = join(dir, "a.json");
  const sameB = join(dir, "b.json");
  writeFileSync(sameA, JSON.stringify(channel0()));
  writeFileSync(sameB, JSON.stringify(channel0()));
  const dup = runDiffCommand({ titles: ["Notes on garden wax"], against: [sameA, sameB] });
  assert.equal(dup.status, 2);
  assert.equal(dup.stdout, "");
  assert.equal(dup.stderr, `The same channel was given more than once (${CH0}). Give each channel once.\n`);
  assert.equal(dup.stderr.includes(NO_OVERLAP), false);

  const blank = runDiffCommand({ titles: ["  "], against: [sameA] });
  assert.equal(blank.status, 2);
  assert.equal(blank.stdout, "");
  assert.equal(blank.stderr, "--title needs a title.\n");

  const none = runDiffCommand({ titles: [], against: [sameA] });
  assert.equal(none.status, 2);
  assert.equal(none.stderr, "--title needs a title.\n");
});

test("10. wording never calls the draft safe or original, and a copied title stays as given", () => {
  const safe = markdown("Safe way to fix a radio");
  assert.match(safe.text, /### "Safe way to fix a radio"/);
  assert.equal(section(safe.text, "#### Too close to an existing title"), NO_OVERLAP);
  assert.equal(safe.result.drafts[0]!.overlap, false);
  assert.equal(safe.result.drafts[0]!.frames.length, 0);
  const body = safe.text.replace('### "Safe way to fix a radio"', "");
  assert.doesNotMatch(body, /\bsafe\b|\boriginal\b/i);
  assert.match(safe.text, new RegExp(CHECKED.replace(/[.]/g, "\\$&")));
  assert.match(safe.text, new RegExp(UNSLOP.replace(/[.]/g, "\\$&")));
  assert.doesNotMatch(safe.text, /penalis|penaliz|breaks a rule|\bviews\b|\brevenue\b|near-duplicate|near duplicate/i);

  const lampId = "UCfictionalLampBench000";
  const lamp = markdown("The original bench lamp", [{ channelId: lampId, longFormTitles: [{ videoId: "fict0000091", title: "The original bench lamp" }], titleTraitsMoreCommon: [] }]);
  assert.equal(lamp.result.drafts[0]!.nearDuplicate?.percent, 100);
  assert.equal(lamp.result.drafts[0]!.frames.length, 0);
  assert.equal(lamp.result.drafts[0]!.phrases.length, 0);
  assert.match(lamp.text, /Similarity 100% to fict0000091 on this channel\. Threshold 70% \(provisional\)\./);
  assert.match(lamp.text, /Evidence: "The original bench lamp" \(fict0000091\) on this channel\./);
  const similarity = lamp.text.split("\n").filter((line) => line.startsWith("Similarity"));
  assert.equal(similarity.length, 1);
  assert.doesNotMatch(similarity[0]!, /\boriginal\b|\bsafe\b/i);
  assert.equal(section(lamp.text, "#### Follows a measured pattern"), NONE_MORE);
  assert.doesNotMatch(lamp.text, /near-duplicate|near duplicate|penalis|penaliz|breaks a rule|\bviews\b|\brevenue\b/i);

  const winding = markdown("Winding a coil form");
  assert.doesNotMatch(winding.text, BANNED);
  assert.match(winding.text, new RegExp(UNSLOP.replace(/[.]/g, "\\$&")));
});

test("11. the same inputs name the same tied video", () => {
  const left = { channelId: "UCfictionalB", longFormTitles: [{ videoId: "fict0000002", title: "red blue green extra" }], titleTraitsMoreCommon: [] as [] };
  const right = { channelId: "UCfictionalC", longFormTitles: [{ videoId: "fict0000001", title: "red blue green other" }], titleTraitsMoreCommon: [] as [] };
  const first = checkDraftTitles(["red blue green"], [left, right]);
  const second = checkDraftTitles(["red blue green"], [left, right]);
  assert.equal(JSON.stringify(first), JSON.stringify(second));
  assert.equal(first.drafts[0]!.nearDuplicate?.videoId, "fict0000001");
  assert.equal(first.drafts[0]!.nearDuplicate?.percent, 75);

  const higher = checkDraftTitles(["red blue green"], [
    { channelId: "UCfictionalB", longFormTitles: [{ videoId: "fict0000009", title: "red blue green" }], titleTraitsMoreCommon: [] },
    { channelId: "UCfictionalA", longFormTitles: [{ videoId: "fict0000001", title: "red blue green extra" }], titleTraitsMoreCommon: [] },
  ]);
  assert.equal(higher.drafts[0]!.nearDuplicate?.videoId, "fict0000009");
  assert.equal(higher.drafts[0]!.nearDuplicate?.percent, 100);

  const channels = checkDraftTitles(["red blue green"], [
    { channelId: "UCfictionalB", longFormTitles: [{ videoId: "fict0000004", title: "red blue green extra" }], titleTraitsMoreCommon: [] },
    { channelId: "UCfictionalA", longFormTitles: [{ videoId: "fict0000004", title: "red blue green extra" }], titleTraitsMoreCommon: [] },
  ]);
  assert.equal(channels.drafts[0]!.nearDuplicate?.channelId, "UCfictionalA");
  assert.equal(channels.drafts[0]!.nearDuplicate?.videoId, "fict0000004");

  const again = markdown("Winding a coil form");
  const repeated = markdown("Winding a coil form");
  assert.equal(JSON.stringify(again.result), JSON.stringify(repeated.result));
});

test("12. the draft is not added to the channel's frequencies", () => {
  const before = channel0();
  const snapshot = structuredClone(before);
  const result = checkDraftTitles(["Winding a coil form"], [before]);
  assert.deepEqual(before, snapshot);
  assert.equal(result.drafts[0]!.frames.length, 1);
  assert.equal(result.drafts[0]!.frames[0]!.pattern, FRAME);
  assert.equal(result.drafts[0]!.frames[0]!.of, 8);

  const withCoil = channel0();
  withCoil.longFormTitles[5] = { videoId: "fict0000006", title: "Maps of the coil yard" };
  withCoil.longFormTitles[7] = { videoId: "fict0000008", title: "The second coil tape" };
  const checked = checkDraftTitles(["Winding a coil form"], [withCoil]);
  assert.equal(withCoil.longFormTitles.length, 8);
  assert.equal(checked.drafts[0]!.frames.length, 1);
  assert.equal(checked.drafts[0]!.frames[0]!.pattern, FRAME);
  assert.equal(checked.drafts[0]!.frames[0]!.of, 8);
});

test("9A. a frame line lists every video in title-list order", () => {
  const titles = [
    { videoId: "fict0000006", title: "Fixing a dead power bank" },
    { videoId: "fict0000001", title: "Making a test lead set" },
    { videoId: "fict0000004", title: "Building a crystal set" },
    { videoId: "fict0000002", title: "Sanding a rough board" },
    { videoId: "fict0000005", title: "Gluing a loose joint" },
    { videoId: "fict0000003", title: "Planing a warped top" },
  ];
  const { result, text } = markdown("Winding a coil form", [{ channelId: CH0, longFormTitles: titles, titleTraitsMoreCommon: [] }]);
  assert.deepEqual(result.drafts[0]!.frames[0]!.evidence.map((item) => item.videoId), titles.map((item) => item.videoId));
  assert.equal(result.drafts[0]!.frames[0]!.evidence.length, 6);
  assert.equal(result.drafts[0]!.frames[0]!.seen, 6);
  for (const item of titles) assert.match(text, new RegExp(`"${item.title}" \\(${item.videoId}\\)`));
  assert.equal(text.includes("and 1 more"), false);
});

test("2A. buildBreakdown stores every long-form title and the reported title traits", () => {
  const day = 86_400_000;
  const now = Date.parse("2026-12-01T00:00:00.000Z");
  const top = new Set([8, 15, 22, 29, 36, 43]);
  const videos: Video[] = Array.from({ length: 60 }, (_, index) => ({
    id: `fict${String(index + 1).padStart(7, "0")}`,
    title: top.has(index) && index !== 43 ? "Fixing 3 radios today" : "Fixing a radio today",
    durationSeconds: 600,
    views: top.has(index) ? 50_000 : 10_000,
    publishedAt: new Date(now - (40 + 7 * index) * day).toISOString(),
  }));
  videos.push({ id: "fict0000061", title: "A short clip", durationSeconds: 30, views: 10, publishedAt: new Date(now - 80 * day).toISOString() });
  const snapshot: ChannelSnapshot = { channel: { id: CH0, title: "Fictional Bench" }, source: "file", fetchedAt: "2026-12-01T00:00:00.000Z", videos };
  const selection = selectBreakdown(snapshot, now);
  assert.ok(selection.order.length < videos.length);
  const inputText = PLANTED;
  const result = buildBreakdown(snapshot, selection, { videos: selection.order.map((id) => ({ videoId: id, text: inputText })) });
  assert.equal(buildBreakdown.length, 3);
  assert.deepEqual(result.longFormTitles.map((item) => item.videoId), videos.filter((video) => video.durationSeconds === undefined || video.durationSeconds > 180).map((video) => video.id));
  assert.equal(result.longFormTitles.some((item) => item.videoId === "fict0000061"), false);
  const unknownLength: ChannelSnapshot = {
    channel: { id: CH0, title: "Fictional Bench" },
    source: "file",
    fetchedAt: snapshot.fetchedAt,
    videos: [
      { id: "fict0000071", title: "Length was not read", views: 10, publishedAt: new Date(now - 90 * day).toISOString() },
      { id: "fict0000072", title: "A short clip", durationSeconds: 30, views: 10, publishedAt: new Date(now - 80 * day).toISOString() },
      { id: "fict0000073", title: "A long tape", durationSeconds: 600, views: 10, publishedAt: new Date(now - 70 * day).toISOString() },
    ],
  };
  const unknownResult = buildBreakdown(unknownLength, selectBreakdown(unknownLength, now), { videos: [] });
  assert.deepEqual(unknownResult.longFormTitles.map((item) => item.videoId), ["fict0000071", "fict0000073"]);
  assert.ok(result.longFormTitles.some((item) => !selection.order.includes(item.videoId)));
  for (const item of result.longFormTitles) assert.deepEqual(Object.keys(item).sort(), ["title", "videoId"]);

  const forms = titleForms(snapshot);
  const comparison = topVsRest(snapshot, usualLevel(snapshot, now), titleTraits(forms));
  assert.equal(comparison.measured, true);
  const expected = comparison.traits.filter((trait) => trait.reported).map((trait) => {
    const frame = forms.frames.find((item) => trait.id === `frame:${item.id.slice("frame-".length)}`);
    return frame
      ? { id: trait.id, label: trait.label, top: trait.top, rest: trait.rest, pattern: frame.pattern }
      : { id: trait.id, label: titleTraitLabel(trait.id), top: trait.top, rest: trait.rest };
  });
  assert.deepEqual(result.titleTraitsMoreCommon, expected);
  assert.equal(result.titleTraitsNotMeasured, undefined);
  assert.ok(result.titleTraitsMoreCommon?.some((trait) => trait.id === "number" && trait.label === "Contains a number" && trait.top[0] === 5 && trait.top[1] === 6));
  assert.equal(JSON.stringify(result).includes(inputText), false);
  assert.equal(hasKey(result, "transcript"), false);

  const undated: ChannelSnapshot = { ...snapshot, fetchedAt: undefined };
  const noTime = buildBreakdown(undated, selection, { videos: [] });
  assert.equal(noTime.titleTraitsNotMeasured, "Not measured: no reference time was given, so video ages are unknown.");
  assert.equal(noTime.titleTraitsMoreCommon, undefined);
  assert.ok(noTime.longFormTitles.length > 0);

  const smallVideos = videos.slice(0, 3).filter((video) => video.durationSeconds !== undefined);
  const small: ChannelSnapshot = { channel: { id: CH0, title: "Fictional Bench" }, source: "file", fetchedAt: snapshot.fetchedAt, videos: smallVideos };
  const smallSelection = selectBreakdown(small, now);
  const smallResult = buildBreakdown(small, smallSelection, { videos: [] });
  const smallComparison = topVsRest(small, usualLevel(small, now), titleTraits(titleForms(small)));
  assert.equal(smallComparison.measured, false);
  assert.equal(smallResult.titleTraitsNotMeasured, smallComparison.notMeasured);
  assert.equal(smallResult.titleTraitsMoreCommon, undefined);
});

test("the diff command reads fictional breakdown files and does not read YouTube", () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-diff-cli-"));
  const older = join(dir, "older.json");
  const newer = join(dir, "newer.json");
  const exact: TitleCheckBreakdown = { channelId: CH0, longFormTitles: [{ videoId: "fict0000001", title: "Fixing a dead power bank" }], titleTraitsMoreCommon: [] };
  const quiet: TitleCheckBreakdown = {
    channelId: CH1,
    longFormTitles: [
      { videoId: "fict0000011", title: "Where the river bends" },
      { videoId: "fict0000012", title: "Maps of the old yard" },
      { videoId: "fict0000013", title: "A short note on wax" },
      { videoId: "fict0000014", title: "Quiet hours at the bench" },
    ],
    titleTraitsMoreCommon: [],
  };
  writeFileSync(older, JSON.stringify(exact));
  writeFileSync(newer, JSON.stringify(quiet));
  const stamp = (path: string, ms: number) => utimesSync(path, ms / 1000, ms / 1000);
  stamp(older, Date.now() - 10_000);
  stamp(newer, Date.now() - 1_000);

  const newest = runDiffCommand({ titles: ["Fixing a dead power bank"], against: [], directory: dir });
  assert.equal(newest.status, 0, newest.stderr);
  assert.equal(newest.stderr, "");
  assert.match(newest.stdout, new RegExp(`^${NO_OVERLAP}$`, "m"));
  assert.equal(newest.stdout.includes("Similarity"), false);
  assert.match(newest.stdout, new RegExp(CHECKED.replace(/[.]/g, "\\$&")));
  assert.match(newest.stdout, new RegExp(UNSLOP.replace(/[.]/g, "\\$&")));

  stamp(older, Date.now());
  const swapped = runDiffCommand({ titles: ["Fixing a dead power bank"], against: [], directory: dir });
  assert.match(swapped.stdout, /Similarity 100%/);

  const selectedOnly = join(dir, "selected.json");
  writeFileSync(selectedOnly, JSON.stringify({ channelId: CH0, videos: [{ videoId: "fict0000001", title: "Fixing a dead power bank" }] }));
  const fallback = runDiffCommand({ titles: ["Fixing a dead power bank"], against: [selectedOnly] });
  assert.equal(fallback.status, 2);
  assert.equal(fallback.stdout, "");
  assert.equal(fallback.stderr, `${selectedOnly} has no long-form titles. Run breakdown again so the saved file includes them.\n`);
  assert.equal(fallback.stderr.includes(NO_OVERLAP), false);

  const planted = join(dir, "planted.json");
  writeFileSync(planted, JSON.stringify({ ...channel0(), transcript: PLANTED, segments: [{ text: PLANTED }] }));
  const clean = runDiffCommand({ titles: ["Notes on garden wax", "Winding a coil form"], against: [planted], json: true });
  assert.equal(clean.status, 0, clean.stderr);
  assert.equal(clean.stdout.includes(PLANTED), false);
  const parsed = JSON.parse(clean.stdout) as { drafts: { title: string; overlap: boolean }[] };
  assert.deepEqual(parsed.drafts.map((item) => item.title), ["Notes on garden wax", "Winding a coil form"]);
  assert.equal(parsed.drafts[0]!.overlap, false);

  const runSource = readFileSync(new URL("../src/diff-run.ts", import.meta.url), "utf8");
  assert.equal(/\bfetch\s*\(/.test(runSource), false);
  assert.equal(runSource.includes("youtube"), false);

  const cli = (args: string[], cache = dir) => spawnSync(process.execPath, ["src/cli.ts", ...args], { encoding: "utf8", env: { ...process.env, UNBOX_CACHE_DIR: cache } });
  const help = cli(["--help"]);
  assert.match(help.stdout, /unbox-channel diff --title/);
  assert.match(help.stdout, /unbox-channel channel/);
  const quietCli = cli(["diff", "--title", "Notes on garden wax", "--against", join(dir, "one.json"), "--against", join(dir, "two.json")]);
  writeFileSync(join(dir, "one.json"), JSON.stringify(channel0()));
  writeFileSync(join(dir, "two.json"), JSON.stringify(channel1()));
  const ran = cli(["diff", "--title", "Notes on garden wax", "--against", join(dir, "one.json"), "--against", join(dir, "two.json")]);
  assert.equal(ran.status, 0, ran.stderr);
  assert.equal(section(ran.stdout, "#### Too close to an existing title"), NO_OVERLAP);
  assert.match(ran.stdout, new RegExp(UNSLOP.replace(/[.]/g, "\\$&")));
  assert.equal(quietCli.status, 2);

  const cache = mkdtempSync(join(tmpdir(), "unbox-diff-cache-"));
  const noFile = cli(["diff", "--title", "Notes on garden wax"], cache);
  assert.equal(noFile.status, 2);
  assert.equal(noFile.stdout, "");
  assert.match(noFile.stderr, /No breakdown found/);
  assert.equal(noFile.stderr.includes(UNSLOP), false);
  assert.equal(noFile.stderr.includes(NO_OVERLAP), false);

  const owned = cli(["channel", "--title", "Notes on garden wax"]);
  assert.equal(owned.status, 2);
  assert.match(owned.stderr, /--title and --against belong to the diff command/);
});

function windingMarkdown(): string {
  return `## Title check

Checked against local breakdown files. Nothing was read from YouTube.

### "Winding a coil form"

#### Too close to an existing title

Title frame "[-ing word] a […]", the same frame once topic words are masked, seen in 3 of 8 titles on this channel. Evidence: "Fixing a dead power bank" (fict0000001); "Making a test lead set" (fict0000002); "Building a crystal set" (fict0000003).

Title frame "[-ing word] a […]", the same frame once topic words are masked, seen in 3 of 4 titles on this channel. Evidence: "Sanding a rough board" (fict0000011); "Gluing a loose joint" (fict0000012); "Planing a warped top" (fict0000013).

Phrase "[-ing word] a […]", seen in 2 of 2 channels.

#### Follows a measured pattern

No clear pattern.

#### Other angles

Not measured: directions. An agent writes 2 or 3, and this command does not.

For a deeper check of your own channel against repetition, Unslop is a separate tool.
`;
}
