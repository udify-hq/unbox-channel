// Channels and videos are invented. No real channel, video, title or transcript is used.
// Spec: design/specs/2026-12-09-next-video-ideas.md at 2c3d8ff. Issue #38. Decisions 1A–7A.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { runBreakdownCommand } from "../src/breakdown-run.ts";
import { BREAKDOWN_LINES } from "../src/config.ts";
import { EXPLAIN, SIGNALS } from "../src/explain.ts";
import { buildBreakdown, type BreakdownKeepFlag, type BreakdownLine, type BreakdownResult } from "../src/signals/breakdown.ts";
import { selectBreakdown } from "../src/signals/breakdown-selection.ts";
import { buildNextVideoIdeas, renderNextVideoIdeas, type NextVideoIdeas } from "../src/signals/next-video-ideas.ts";
import type { TopicGroup } from "../src/signals/topics.ts";
import type { TraitResult } from "../src/signals/top-vs-rest.ts";
import type { RatioLine } from "../src/signals/usual-level.ts";
import { teardownChannel, type ChannelTeardown } from "../src/teardown.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const PHRASE = "blue kettle whistles at noon";
const BANNED = /\b(clone|viral score|safe|guaranteed|secret|formula)\b|copy what works|makes a video|this will get views/i;
const EMPTY_MEASURED = "No idea with enough evidence. No topic or title trait is more common among top videos, and no keep line has recurrence medium or high. More channels, or the same breakdown with --more 10, would add evidence.";
const HINT = "More channels, or the same breakdown with --more 10, would add evidence.";

const tape = (n: number) => ({ id: `fict${String(n).padStart(7, "0")}`, title: `Fictional tape ${n}` });
const TAPES = Array.from({ length: 12 }, (_, index) => tape(index + 1));

const excluded = () => ({
  short: 0,
  lengthUnknown: 0,
  viewsUnknown: 0,
  tooRecentOrAgeUnknown: 0,
  channelBelowMinimum: 0,
  tooCloseToEdge: 0,
  usualLevelUnder100: 0,
});

function ratioLine(id: string, title: string, ratio: number): RatioLine {
  return { id, title, views: 1000, usualLevel: 1000, ratio, neighbours: 4, outperformer: ratio >= 3 };
}

function trait(over: Partial<TraitResult> & Pick<TraitResult, "id" | "label">): TraitResult {
  return {
    phrase: "",
    judgment: false,
    top: [3, 4],
    rest: [1, 12],
    differencePoints: 40,
    p: 0.01,
    reported: true,
    evidence: [tape(1).id, tape(2).id, tape(3).id],
    ...over,
  };
}

function group(over: Partial<TopicGroup> & Pick<TopicGroup, "id" | "keywords" | "videos">): TopicGroup {
  return {
    withRatio: over.videos.length,
    medianRatio: 2.1,
    newest: over.videos[0] ?? "",
    oldest: over.videos[over.videos.length - 1] ?? "",
    ...over,
  };
}

function keepLine(over: Partial<BreakdownLine> & Pick<BreakdownLine, "id" | "text" | "seen" | "of">): BreakdownLine {
  const evidence = over.evidence ?? [tape(1), tape(2)].map((item) => ({ videoId: item.id, title: item.title }));
  return {
    part: "keep",
    ofWhat: "readable videos",
    kind: "measured",
    evidence,
    quotes: [],
    recurrence: over.seen / over.of >= 0.8 ? "high" : over.seen / over.of >= 0.65 ? "medium" : "low",
    provisional: true,
    ...over,
  };
}

function changeLine(id: string, text: string): BreakdownLine {
  return {
    id,
    part: "change",
    text,
    seen: 4,
    of: 10,
    ofWhat: "titles",
    kind: "measured",
    evidence: [],
    quotes: [],
    policy: { sections: ["Generic or Repetitive Content"], evidenceLevel: "creators' reports" },
  };
}

function signatureLine(id: string, text: string): BreakdownLine {
  return {
    id,
    part: "not-to-copy",
    text,
    seen: 2,
    of: 10,
    ofWhat: "selected videos",
    kind: "judgment",
    evidence: [tape(1), tape(2)].map((item) => ({ videoId: item.id, title: item.title })),
    quotes: [],
    policy: { sections: ["Impersonation (Community Guidelines)"], evidenceLevel: "official example" },
  };
}

function teardown(over: {
  traits?: TraitResult[];
  groups?: TopicGroup[];
  ratios?: RatioLine[];
  measured?: boolean;
  notMeasured?: string;
  limits?: string[];
  titles?: { id: string; title: string }[];
} = {}): ChannelTeardown {
  const titles = over.titles ?? TAPES;
  const measured = over.measured ?? true;
  return {
    channel: { id: "UCfictionalIdeas00000001", title: "Fictional Bench" },
    source: "file",
    videos: titles.length,
    excluded: { shorts: 0, unknownLength: 0 },
    dated: titles.length,
    newest: titles.slice(0, 5),
    longVideos: titles,
    mostViewed: titles.slice(0, 5),
    usualLevel: {
      measured,
      measuredCount: over.ratios?.length ?? 0,
      eligible: titles.length,
      excluded: excluded(),
      videos: over.ratios ?? [],
      outperformer: { ratio: 3, provisional: true, count: 0 },
      ...(!measured && over.notMeasured ? { notMeasured: over.notMeasured } : {}),
    },
    length: { videos: titles.length, periods: [] },
    cadence: { measured: false, dated: 0, longForm: titles.length, needed: 10, olderLeftOut: { shorts: 0, unknownLength: 0 } },
    titleForms: { measured: true, titles: titles.length, traits: [], frames: [] },
    topics: { measured: true, groups: over.groups ?? [], other: 0, provisional: true },
    thumbnails: { measured: false, read: 0, of: 0, families: [], largeText: 0, labelled: false, traits: [] },
    topVsRest: {
      measured,
      top: measured ? 4 : 2,
      rest: measured ? 12 : 8,
      noRatio: 0,
      tried: over.traits?.length ?? 0,
      shuffles: 0,
      traits: over.traits ?? [],
      ...(!measured ? { notMeasured: over.notMeasured ?? "Not measured: 2 top videos and 8 others, 3 and 10 needed." } : {}),
    },
    inflection: { found: false, of: 0, otherRises: [], changes: [] },
    commentThemes: { measured: false, notMeasured: "Not measured: views relative to the usual level are not measured, so top videos are not known.", topWithComments: 0, restWithComments: 0, tried: 0, shuffles: 0, themes: [] },
    top: 5,
    limits: over.limits ?? [],
  };
}

function breakdown(over: Partial<BreakdownResult> = {}): BreakdownResult {
  return {
    channelId: "UCfictionalIdeas00000001",
    order: TAPES.map((item) => item.id),
    selected: 10,
    readable: 10,
    videos: TAPES.slice(0, 10).map((item) => ({ videoId: item.id, title: item.title, readable: true })),
    patternsTried: 1,
    patternsShown: 0,
    keep: [],
    change: [],
    notToCopy: [],
    notMeasured: [
      "Not measured: a trend shared by many channels. This breakdown is one channel.",
      "Not measured: channel name and handle. This command does not take --mine.",
      "Not measured: characters, mascots, art style, logo and palette. No signature labels were supplied. Visual style does not label them.",
    ],
    longFormTitles: TAPES,
    ...over,
  };
}

const kettle = () =>
  group({
    id: "topic-kettle-whistle",
    keywords: ["kettle", "whistle"],
    videos: [tape(1).id, tape(2).id, tape(3).id, tape(4).id],
    withRatio: 4,
    medianRatio: 2.1,
  });

const kettleTrait = (over: Partial<TraitResult> = {}) =>
  trait({
    id: "topic:topic-kettle-whistle",
    label: "Group 'kettle · whistle'",
    top: [3, 4],
    rest: [1, 12],
    evidence: [tape(1).id, tape(2).id, tape(3).id],
    ...over,
  });

const kettleRatios = (ratios: number[]) =>
  [tape(1), tape(2), tape(3), tape(4)].map((item, index) => ratioLine(item.id, item.title, ratios[index] ?? 2));

function run(channel: ChannelTeardown, result: BreakdownResult, input: { hookFlags?: readonly string[]; sentences?: Readonly<Record<string, string>> } = {}): { ideas: NextVideoIdeas; markdown: string } {
  const ideas = buildNextVideoIdeas(channel, result, input);
  return { ideas, markdown: renderNextVideoIdeas(ideas, result) };
}

const section = (markdown: string) => markdown.slice(markdown.indexOf("## Next video ideas"));

test("explain names the comparison, section 9, and that the function does not call a model", () => {
  assert.equal(SIGNALS[SIGNALS.indexOf("visual-style") + 1], "next-video-ideas");
  const text = EXPLAIN["next-video-ideas"];
  assert.match(text, /reported traits/);
  assert.match(text, /keep lines/);
  assert.match(text, /section 9/);
  assert.match(text, new RegExp(String(BREAKDOWN_LINES.recurrenceMedium)));
  assert.match(text, /provisional/);
  assert.match(text, /calibration/);
  assert.match(text, /does not call a model/);
  assert.doesNotMatch(text, BANNED);
  const config = readFileSync(new URL("../src/config.ts", import.meta.url), "utf8");
  assert.equal(config.includes("next-video"), false);
  assert.equal(config.includes("NEXT_VIDEO"), false);
  const source = readFileSync(new URL("../src/signals/next-video-ideas.ts", import.meta.url), "utf8");
  assert.equal(/\bfetch\s*\(/.test(source), false);
  assert.equal(source.includes("Date.now"), false);
  assert.equal(source.includes("node:fs"), false);
  assert.equal(buildNextVideoIdeas.length, 3);
});

test("1. quiet: one high ratio is not an idea", () => {
  const { ideas, markdown } = run(
    teardown({
      ratios: [ratioLine(tape(7).id, tape(7).title, 4.2)],
      traits: [trait({ id: "number", label: "Title contains a number", reported: false, evidence: [tape(7).id] })],
    }),
    breakdown(),
  );
  assert.deepEqual(ideas.ideas, []);
  assert.equal(ideas.empty, EMPTY_MEASURED);
  assert.equal(JSON.stringify(ideas).includes("Fictional tape 7"), false);
  assert.equal(section(markdown).includes("Fictional tape 7"), false);
  assert.doesNotMatch(section(markdown), /recurrence high|recurrence low|\(provisional\)/);
  assert.match(section(markdown), /## Next video ideas/);
  assert.match(section(markdown), /Up to 3 directions from lines already measured\. A direction is not a title or a script\./);
});

test("2. a group that is not more common stays quiet", () => {
  const { ideas } = run(
    teardown({
      groups: [group({ id: "topic-kettle-whistle", keywords: ["kettle", "whistle"], videos: [tape(1).id, tape(2).id, tape(3).id, tape(4).id], medianRatio: 4 })],
      ratios: kettleRatios([4, 4, 4, 4]),
      traits: [kettleTrait({ reported: false, differencePoints: 0, p: 1 })],
    }),
    breakdown(),
  );
  assert.deepEqual(ideas.ideas, []);
  assert.equal(ideas.empty, EMPTY_MEASURED);
});

test("3. a single video is not an idea", () => {
  const lone = trait({ id: "number", label: "Title contains a number", evidence: [tape(7).id], top: [1, 4], rest: [0, 12] });
  const flagged = keepLine({
    id: "keep:questionEarly",
    text: `Fictional tape 7, seen in 8 of 10 videos · recurrence high (provisional)`,
    seen: 8,
    of: 10,
    recurrence: "high",
    evidence: TAPES.slice(0, 8).map((item) => ({ videoId: item.id, title: item.title })),
  });
  const { ideas, markdown } = run(teardown({ traits: [lone] }), breakdown({ keep: [flagged] }), { hookFlags: ["questionEarly"] });
  assert.deepEqual(ideas.ideas, []);
  assert.equal(section(markdown).includes("Fictional tape 7"), false);
  assert.doesNotMatch(section(markdown), /recurrence high/);
});

test("4. a frame, a length trait and a thumbnail trait are not title angles", () => {
  const frame = trait({ id: "frame:ing-a", label: 'Title uses frame "[-ing word] a […]"', evidence: [tape(1).id, tape(2).id, tape(3).id] });
  const length = trait({ id: "length-above-median", label: "Longer than the channel's median length" });
  const hue = trait({ id: "thumb-hue:blue", label: "Thumbnail mostly blue" });
  const { ideas } = run(teardown({ traits: [frame, length, hue] }), breakdown());
  assert.deepEqual(ideas.ideas, []);
  assert.equal(ideas.empty, EMPTY_MEASURED);
});

test("5. a change line or a signature is not reused as the idea", () => {
  const framingKeep = keepLine({
    id: "visual-keep-framing-close-up",
    text: "Close-up, seen in 8 of 10 videos · recurrence high (provisional)",
    seen: 8,
    of: 10,
    kind: "judgment",
    recurrence: "high",
  });
  const framingChange = changeLine("visual-change-framing-close-up", "Close-up, seen in 8 of 10 videos. If your channel copies this, it will look like close-up.");
  const matched = run(teardown(), breakdown({ keep: [framingKeep], change: [framingChange] }));
  assert.deepEqual(matched.ideas.ideas, []);

  const signed = signatureLine("signature-1", "kettle, seen in 2 of 10 videos. If your channel copies this, it will look like kettle.");
  const sameTopic = run(
    teardown({ groups: [kettle()], traits: [kettleTrait()], ratios: kettleRatios([2.4, 2.2, 1.5, 1]) }),
    breakdown({ notToCopy: [signed] }),
  );
  assert.deepEqual(sameTopic.ideas.ideas, []);

  const premise = changeLine("premise-1", 'Emotional premise "Main question early", seen in 6 of 10 videos. If your channel copies this, it will look like this premise.');
  const hook = keepLine({
    id: "keep:questionEarly",
    text: "Main question early, seen in 8 of 10 videos · recurrence high (provisional)",
    seen: 8,
    of: 10,
    recurrence: "high",
  });
  const matchedHook = run(teardown(), breakdown({ keep: [hook], change: [premise] }), { hookFlags: ["questionEarly"] });
  assert.deepEqual(matchedHook.ideas.ideas, []);

  const other = group({
    id: "topic-steam-valve",
    keywords: ["steam", "valve"],
    videos: [tape(5).id, tape(6).id, tape(8).id, tape(9).id],
    withRatio: 4,
    medianRatio: 1.8,
  });
  const otherTrait = trait({
    id: "topic:topic-steam-valve",
    label: "Group 'steam · valve'",
    differencePoints: 30,
    evidence: [tape(5).id, tape(6).id, tape(8).id],
  });
  const frameChange = changeLine("title-frame", 'Title frame "[-ing word] a […]", seen in 4 of 12 titles. If your channel copies this, it will look like this frame.');
  const kept = run(
    teardown({
      groups: [other],
      traits: [otherTrait],
      ratios: [tape(5), tape(6), tape(8), tape(9)].map((item) => ratioLine(item.id, item.title, 1.8)),
    }),
    breakdown({ change: [frameChange], notToCopy: [signed] }),
  );
  assert.deepEqual(kept.ideas.ideas.map((idea) => idea.id), ["topic:topic-steam-valve"]);
  assert.deepEqual(kept.ideas.ideas[0]?.standApart, { change: ["title-frame"], notToCopy: ["signature-1"] });
  assert.match(section(kept.markdown), /title-frame: Title frame "\[-ing word\] a \[…\]"/);
  assert.match(section(kept.markdown), /signature-1: kettle, seen in 2 of 10 videos/);
  assert.equal("empty" in kept.ideas, false);
});

test("6. below the keep floor, and the unrounded medium and high cuts", () => {
  const low = keepLine({ id: "keep:late", text: "Late turn, seen in 5 of 10 videos · recurrence low (provisional)", seen: 5, of: 10, recurrence: "low" });
  const onlyLow = run(teardown(), breakdown({ keep: [low] }), { hookFlags: ["late"] });
  assert.deepEqual(onlyLow.ideas.ideas, []);
  assert.equal(section(onlyLow.markdown).includes("Late turn"), false);

  const medium = keepLine({ id: "keep:seven", text: "Seven mark, seen in 7 of 10 videos · recurrence medium (provisional)", seen: 7, of: 10, recurrence: "medium" });
  const high = keepLine({ id: "keep:eight", text: "Eight mark, seen in 8 of 10 videos · recurrence high (provisional)", seen: 8, of: 10, recurrence: "high" });
  const both = run(teardown(), breakdown({ keep: [medium, high] }));
  assert.deepEqual(both.ideas.ideas.map((idea) => idea.id), ["keep:keep:eight"]);
  assert.equal(both.ideas.ideas[0]?.kind, "keep");

  const thirteen = keepLine({ id: "keep:thirteen", text: "Thirteen mark, seen in 13 of 20 videos · recurrence medium (provisional)", seen: 13, of: 20, recurrence: "medium" });
  const wide = run(teardown(), breakdown({ keep: [thirteen] }));
  assert.equal(wide.ideas.ideas[0]?.id, "keep:keep:thirteen");
  assert.equal(wide.ideas.ideas[0]?.kind, "keep");

  const lied = keepLine({ id: "keep:sixtyFour", text: "Sixty four, seen in 64 of 100 videos · recurrence high (provisional)", seen: 64, of: 100, recurrence: "high" });
  const notMedium = run(teardown(), breakdown({ keep: [lied] }), { hookFlags: ["sixtyFour"] });
  assert.deepEqual(notMedium.ideas.ideas, []);
});

test("7. the sit-above count is the group's ratios, and the top-vs-rest line stays", () => {
  const { ideas } = run(
    teardown({
      groups: [kettle()],
      traits: [kettleTrait({ top: [3, 5], rest: [1, 12] })],
      ratios: kettleRatios([2.4, 1.2, 3.1, 1.05]),
    }),
    breakdown(),
  );
  const idea = ideas.ideas[0];
  assert.ok(idea);
  assert.equal(idea.lines[0], "Group 'kettle · whistle': 4 videos, median 2.1× the usual level. Unbox estimate · not YouTube data.");
  assert.equal(idea.lines[1], "Videos on kettle · whistle sit above this channel's usual level more often (4 of 4). Unbox estimate · not YouTube data.");
  assert.equal(idea.lines[2], "Group 'kettle · whistle': 3 of 5 top videos vs 1 of 12 others · more common among top videos (provisional).");
  assert.match(idea.lines[2] ?? "", /\(provisional\)/);
  assert.equal((idea.lines[2] ?? "").includes("Unbox estimate"), false);
  assert.equal(idea.lines[1]?.includes("(3 of 5)"), false);

  const partial = run(
    teardown({
      groups: [group({ id: "topic-kettle-whistle", keywords: ["kettle", "whistle"], videos: [tape(1).id, tape(2).id, tape(3).id, tape(4).id, tape(5).id], withRatio: 4, medianRatio: 2.1 })],
      traits: [kettleTrait()],
      ratios: kettleRatios([2, 2, 2, 2]),
    }),
    breakdown(),
  );
  assert.match(partial.ideas.ideas[0]?.lines[0] ?? "", /5 videos, median 2\.1× the usual level \(4 with a ratio\)/);

  const noMedian = run(
    teardown({
      groups: [group({ id: "topic-kettle-whistle", keywords: ["kettle", "whistle"], videos: [tape(1).id, tape(2).id, tape(3).id], withRatio: 1, medianRatio: undefined })],
      traits: [kettleTrait({ evidence: [tape(1).id, tape(2).id] })],
      ratios: [ratioLine(tape(1).id, tape(1).title, 2)],
    }),
    breakdown(),
  );
  assert.deepEqual(noMedian.ideas.ideas[0]?.lines, ["Group 'kettle · whistle': 3 of 4 top videos vs 1 of 12 others · more common among top videos (provisional)."]);
});

test("8. the sentence cannot smuggle a title, and the evidence stays", () => {
  const channel = teardown({ groups: [kettle()], traits: [kettleTrait()], ratios: kettleRatios([2.4, 2.2, 1.5, 1]) });
  const base = breakdown({
    longFormTitles: [...TAPES, { videoId: "fict0000020", title: "Tape" }, { videoId: "fict0000021", title: "Red kettle" }],
  });
  const plain = run(channel, base);
  const id = "topic:topic-kettle-whistle";
  const rejected = [
    'Remake "Fictional tape 7" with a new opening today.',
    "Fictional tape 7",
    "fictional tape 7",
    "Open with [-ing word] next",
    "Leave a ___ in the middle",
    "Try a hands-on repair.\nNext week",
    "This will get views if the kettle is loud",
    "A Viral Score belongs nowhere",
    "Fill [number] and [name] and […]",
  ];
  for (const sentence of rejected) {
    const next = run(channel, base, { sentences: { [id]: sentence } });
    assert.equal(next.ideas.ideas[0]?.sentence, undefined, sentence);
    assert.deepEqual(next.ideas.ideas[0]?.lines, plain.ideas.ideas[0]?.lines);
    assert.deepEqual(next.ideas.ideas[0]?.evidence, plain.ideas.ideas[0]?.evidence);
    assert.match(next.markdown, /Direction: an agent writes this sentence\. This command does not\./);
  }
  const accepted = "Try a hands-on repair next week";
  const stored = run(channel, base, { sentences: { [id]: `  ${accepted}  ` } });
  assert.equal(stored.ideas.ideas[0]?.sentence, accepted);
  assert.deepEqual(stored.ideas.ideas[0]?.lines, plain.ideas.ideas[0]?.lines);
  assert.match(stored.markdown, /Direction \(judgment\): Try a hands-on repair next week\./);
  const short = run(channel, base, { sentences: { [id]: "Start from a red kettle this week" } });
  assert.equal(short.ideas.ideas[0]?.sentence, "Start from a red kettle this week");
  const onlyShort = run(channel, base, { sentences: { [id]: "Red kettle" } });
  assert.equal(onlyShort.ideas.ideas[0]?.sentence, undefined);
});

test("9. no transcript and no picture", () => {
  const hidden = keepLine({
    id: "keep:hidden",
    text: `${PHRASE}, seen in 5 of 10 videos · recurrence low (provisional)`,
    seen: 5,
    of: 10,
    recurrence: "low",
  });
  const { ideas, markdown } = run(
    teardown({
      groups: [kettle()],
      traits: [kettleTrait()],
      ratios: kettleRatios([2.4, 2.2, 1.5, 1]),
      limits: [PHRASE],
    }),
    breakdown({ keep: [hidden], notMeasured: [...breakdown().notMeasured, PHRASE] }),
  );
  const dumped = `${JSON.stringify(ideas)}\n${markdown}`;
  assert.equal(dumped.includes(PHRASE), false);
  assert.equal(dumped.includes('"quotes"'), false);
  assert.equal(ideas.ideas[0]?.evidence.some((item) => item.videoId === tape(1).id && item.title === "Fictional tape 1"), true);
  assert.equal("quotes" in (ideas.ideas[0] ?? {}), false);
});

test("10. top vs rest not measured keeps the reason", () => {
  const sentence = "Not measured: 2 top videos and 8 others, 3 and 10 needed.";
  const bare = "Not measured: 2 top videos and 8 others, 3 and 10 needed";
  const expected = `No idea with enough evidence. ${sentence} ${HINT}`;
  const withPeriod = run(teardown({ measured: false, notMeasured: sentence }), breakdown());
  const without = run(teardown({ measured: false, notMeasured: bare }), breakdown());
  assert.equal(withPeriod.ideas.empty, expected);
  assert.equal(without.ideas.empty, expected);
  assert.match(withPeriod.ideas.empty ?? "", /2 top videos and 8 others/);
  assert.match(withPeriod.ideas.empty ?? "", /3 and 10/);
  assert.deepEqual(withPeriod.ideas.ideas, []);
});

test("11. wording stays a count", () => {
  const hook = keepLine({
    id: "keep:questionEarly",
    text: "Main question early, seen in 8 of 10 videos · recurrence high (provisional)",
    seen: 8,
    of: 10,
    recurrence: "high",
  });
  const { ideas, markdown } = run(
    teardown({ groups: [kettle()], traits: [kettleTrait()], ratios: kettleRatios([2.4, 2.2, 1.5, 1]) }),
    breakdown({ keep: [hook] }),
    { hookFlags: ["questionEarly"] },
  );
  for (const idea of ideas.ideas) {
    const evidence = idea.lines.join("\n");
    assert.doesNotMatch(evidence, BANNED);
    assert.doesNotMatch(evidence, /will get views|predict/i);
  }
  const topic = ideas.ideas.find((idea) => idea.kind === "topic");
  const hookIdea = ideas.ideas.find((idea) => idea.kind === "hook");
  assert.match(topic?.lines[0] ?? "", /Unbox estimate · not YouTube data/);
  assert.equal((hookIdea?.lines[0] ?? "").includes("Unbox estimate"), false);
  assert.match(hookIdea?.lines[0] ?? "", /seen in 8 of 10/);
  assert.match(hookIdea?.lines[0] ?? "", /recurrence high \(provisional\)/);
  assert.match(section(markdown), /Kind: measured\./);
  assert.match(section(markdown), /Kind: judgment\.|Kind: measured\./);
});

test("12. the same inputs give the same JSON", () => {
  const channel = teardown({
    groups: [kettle()],
    traits: [kettleTrait(), trait({ id: "number", label: "Title contains a number", top: [4, 5], rest: [2, 20], differencePoints: 55, p: 0.02, evidence: [tape(1).id, tape(4).id, tape(5).id] })],
    ratios: kettleRatios([2.4, 2.2, 1.5, 1]),
  });
  const hook = keepLine({
    id: "keep:questionEarly",
    text: "Main question early, seen in 8 of 10 videos · recurrence high (provisional)",
    seen: 8,
    of: 10,
    recurrence: "high",
    evidence: [tape(3), tape(1), tape(2)].map((item) => ({ videoId: item.id, title: item.title })),
  });
  const result = breakdown({ keep: [hook] });
  const input = { hookFlags: ["questionEarly"], sentences: { "title:number": "Name the count in the first words" } };
  const first = buildNextVideoIdeas(channel, result, input);
  const second = buildNextVideoIdeas(channel, result, { hookFlags: ["questionEarly"], sentences: { "title:number": "Name the count in the first words" } });
  assert.deepEqual(first, second);
  assert.deepEqual(
    first.ideas[0]?.evidence.map((item) => item.videoId),
    [tape(1).id, tape(2).id, tape(3).id],
  );
  assert.deepEqual(
    first.ideas.find((idea) => idea.kind === "hook")?.evidence.map((item) => item.videoId),
    [tape(3).id, tape(1).id, tape(2).id],
  );
});

test("13. three slots keep a second topic, and a fourth stays out", () => {
  const made = (name: string, points: number, p: number) => {
    const id = `topic-${name}`;
    return {
      group: group({ id, keywords: [name], videos: [tape(1).id, tape(2).id, tape(3).id], withRatio: 3, medianRatio: 1.4 }),
      trait: trait({ id: `topic:${id}`, label: `Group '${name}'`, differencePoints: points, p, evidence: [tape(1).id, tape(2).id] }),
    };
  };
  const alpha = made("alpha", 40, 0.02);
  const beta = made("beta", 40, 0.01);
  const gamma = made("gamma", 30, 0.001);
  const delta = made("delta", 10, 0.001);
  const channel = teardown({
    groups: [alpha.group, beta.group, gamma.group, delta.group],
    traits: [alpha.trait, beta.trait, gamma.trait, delta.trait],
    ratios: [tape(1), tape(2), tape(3)].map((item) => ratioLine(item.id, item.title, 1.4)),
  });
  const topicsOnly = run(channel, breakdown());
  assert.deepEqual(topicsOnly.ideas.ideas.map((idea) => idea.id), ["topic:topic-beta", "topic:topic-alpha", "topic:topic-gamma"]);
  assert.equal(topicsOnly.ideas.ideas.some((idea) => idea.id === "topic:topic-delta"), false);

  const title = trait({ id: "number", label: "Title contains a number", differencePoints: 5, p: 0.2, top: [4, 5], rest: [1, 20] });
  const hook = keepLine({ id: "keep:questionEarly", text: "Main question early, seen in 7 of 10 videos · recurrence medium (provisional)", seen: 7, of: 10, recurrence: "medium" });
  const mixed = run(teardown({ groups: channel.topics.groups, traits: [...channel.topVsRest.traits, title], ratios: channel.usualLevel.videos }), breakdown({ keep: [hook] }), { hookFlags: ["questionEarly"] });
  assert.deepEqual(mixed.ideas.ideas.map((idea) => idea.id), ["topic:topic-beta", "title:number", "hook:keep:questionEarly"]);

  const nine = keepLine({ id: "keep:nine", text: "Nine, seen in 9 of 10 videos · recurrence high (provisional)", seen: 9, of: 10, recurrence: "high" });
  const eight = keepLine({ id: "keep:eight", text: "Eight, seen in 8 of 10 videos · recurrence high (provisional)", seen: 8, of: 10, recurrence: "high" });
  const seven = keepLine({ id: "keep:seven", text: "Seven, seen in 7 of 10 videos · recurrence medium (provisional)", seen: 7, of: 10, recurrence: "medium" });
  const thirteen = keepLine({ id: "keep:thirteen", text: "Thirteen, seen in 13 of 20 videos · recurrence medium (provisional)", seen: 13, of: 20, recurrence: "medium" });
  const hooks = run(teardown(), breakdown({ keep: [thirteen, seven, eight, nine] }), { hookFlags: ["thirteen", "seven", "eight", "nine"] });
  assert.deepEqual(hooks.ideas.ideas.map((idea) => idea.id), ["hook:keep:nine", "hook:keep:eight", "hook:keep:seven"]);
});

test("14. title traits come from the teardown comparison", () => {
  const omitted = trait({ id: "number", label: "Title contains a number", top: [4, 5], rest: [2, 20], evidence: [tape(1).id, tape(2).id, tape(5).id] });
  const listedOnly = trait({ id: "question", label: "Title question", reported: false });
  const { ideas } = run(
    teardown({ traits: [omitted, listedOnly] }),
    breakdown({
      titleTraitsMoreCommon: [{ id: "question", label: "Question", top: [4, 5], rest: [1, 20] }],
    }),
  );
  assert.deepEqual(ideas.ideas.map((idea) => idea.id), ["title:number"]);
  assert.equal(ideas.ideas[0]?.lines[0], "Title contains a number: 4 of 5 top videos vs 2 of 20 others · more common among top videos (provisional).");
  assert.equal(ideas.ideas.some((idea) => idea.id === "title:question"), false);
});

test("a series name is not the next video direction", () => {
  const videos: Video[] = [
    { id: "fict0000001", title: "Hidden History #12", durationSeconds: 600, views: 1000, publishedAt: "2026-05-01T00:00:00.000Z" },
    { id: "fict0000002", title: "Hidden History #4", durationSeconds: 600, views: 900, publishedAt: "2026-05-01T00:00:00.000Z" },
    { id: "fict0000003", title: "Hidden History #7", durationSeconds: 600, views: 800, publishedAt: "2026-05-01T00:00:00.000Z" },
    { id: "fict0000004", title: "Amber lantern anchor 4", durationSeconds: 600, views: 700, publishedAt: "2026-05-01T00:00:00.000Z" },
    { id: "fict0000005", title: "Cedar hinge anchor 5", durationSeconds: 600, views: 600, publishedAt: "2026-05-01T00:00:00.000Z" },
  ];
  const snap: ChannelSnapshot = { channel: { id: "UCfictionalIdeas00000001", title: "Fictional Bench" }, source: "file", fetchedAt: "2026-06-01T00:00:00.000Z", videos };
  const selection = selectBreakdown(snap, Date.parse("2026-06-01T00:00:00.000Z"));
  const built = buildBreakdown(snap, selection, { videos: [] });
  assert.equal(built.notMeasured.some((sentence) => sentence.includes("A named phrase is not defined")), false);
  const hook = keepLine({ id: "keep:questionEarly", text: "Main question early, seen in 8 of 10 videos · recurrence high (provisional)", seen: 8, of: 10, recurrence: "high" });
  const channel = teardown({ groups: [kettle()], traits: [kettleTrait()], ratios: kettleRatios([2.4, 2.2, 1.5, 1]) });
  const { markdown } = run(channel, { ...built, keep: [hook] }, { hookFlags: ["questionEarly"] });
  const direction = markdown.split("\n").find((row) => row.startsWith("Direction"));
  assert.equal(direction, "Direction: an agent writes this sentence. This command does not.");
  assert.doesNotMatch(direction ?? "", /Hidden History/);
});

test("one topic, then the three kinds, and a you trait keeps its keep line", () => {
  const channel = teardown({ groups: [kettle()], traits: [kettleTrait()], ratios: kettleRatios([2.4, 2.2, 1.5, 1]) });
  const one = run(channel, breakdown());
  const idea = one.ideas.ideas[0];
  assert.equal(idea?.id, "topic:topic-kettle-whistle");
  assert.equal(idea?.kind, "topic");
  assert.equal(idea?.evidenceKind, "measured");
  assert.deepEqual(idea?.pointsTo, [{ type: "top-vs-rest", traitId: "topic:topic-kettle-whistle" }]);
  assert.equal(idea?.sentence, undefined);
  assert.equal(idea?.lines[1], "Videos on kettle · whistle sit above this channel's usual level more often (3 of 4). Unbox estimate · not YouTube data.");
  assert.equal(idea?.lines[2], "Group 'kettle · whistle': 3 of 4 top videos vs 1 of 12 others · more common among top videos (provisional).");
  assert.match(one.markdown, /Direction: an agent writes this sentence\. This command does not\./);
  assert.match(one.markdown, /No change line\./);
  assert.match(one.markdown, /No signature element found\./);
  assert.doesNotMatch(section(one.markdown), /a trend shared by many channels/);
  assert.doesNotMatch(section(one.markdown), /series names/);
  assert.doesNotMatch(section(one.markdown), /does not take --mine/);

  const number = trait({ id: "number", label: "Title contains a number", top: [4, 5], rest: [2, 20], differencePoints: 50, p: 0.03, evidence: [tape(1).id, tape(5).id] });
  const hook = keepLine({
    id: "keep:questionEarly",
    text: "Main question early, seen in 8 of 10 videos · recurrence high (provisional)",
    seen: 8,
    of: 10,
    recurrence: "high",
    kind: "judgment",
  });
  const three = run(
    teardown({ groups: [kettle()], traits: [kettleTrait(), number], ratios: kettleRatios([2.4, 2.2, 1.5, 1]) }),
    breakdown({
      keep: [hook],
      change: [changeLine("title-frame", 'Title frame "[-ing word] a […]", seen in 4 of 12 titles. If your channel copies this, it will look like this frame.')],
      notToCopy: [signatureLine("signature-1", "Mascot, seen in 2 of 10 videos. If your channel copies this, it will look like Mascot.")],
    }),
    { hookFlags: ["questionEarly"] },
  );
  assert.deepEqual(three.ideas.ideas.map((item) => item.id), ["topic:topic-kettle-whistle", "title:number", "hook:keep:questionEarly"]);
  assert.equal(three.ideas.ideas[2]?.evidenceKind, "judgment");
  for (const item of three.ideas.ideas) assert.deepEqual(item.standApart, { change: ["title-frame"], notToCopy: ["signature-1"] });

  const you = trait({ id: "you", label: 'Title addresses the viewer ("you")', evidence: [tape(1).id, tape(2).id] });
  const lowYou = keepLine({ id: "title-you", text: 'Titles address the viewer ("you"), seen in 5 of 10 videos · recurrence low (provisional)', seen: 5, of: 10, recurrence: "low", ofWhat: "selected videos" });
  const withYou = run(teardown({ traits: [you] }), breakdown({ keep: [lowYou] }));
  assert.equal(withYou.ideas.ideas[0]?.id, "title:you");
  assert.equal(withYou.ideas.ideas[0]?.evidenceKind, "measured");
  assert.deepEqual(withYou.ideas.ideas[0]?.pointsTo, [
    { type: "top-vs-rest", traitId: "you" },
    { type: "keep", lineId: "title-you" },
  ]);
  const alone = run(teardown(), breakdown({ keep: [lowYou] }));
  assert.deepEqual(alone.ideas.ideas, []);
});

test("a missing title is left out, and a topic with one evidence id is withheld", () => {
  const { ideas } = run(
    teardown({
      groups: [kettle()],
      traits: [kettleTrait({ evidence: [tape(2).id, "fict0000099", tape(1).id] })],
      ratios: kettleRatios([2.4, 2.2, 1.5, 1]),
    }),
    breakdown(),
  );
  assert.deepEqual(
    ideas.ideas[0]?.evidence.map((item) => item.videoId),
    [tape(2).id, tape(1).id],
  );
  const small = run(
    teardown({
      groups: [group({ id: "topic-kettle-whistle", keywords: ["kettle", "whistle"], videos: [tape(1).id, tape(2).id], withRatio: 2, medianRatio: undefined })],
      traits: [kettleTrait({ evidence: [tape(1).id, tape(2).id] })],
    }),
    breakdown(),
  );
  assert.deepEqual(small.ideas.ideas, []);
});

test("the hook mark does not change the keep count", () => {
  const videos: Video[] = Array.from({ length: 10 }, (_, index) => ({
    id: tape(index + 1).id,
    title: tape(index + 1).title,
    durationSeconds: 600,
    views: 10_000 - index,
    publishedAt: "2026-05-01T00:00:00.000Z",
  }));
  const snapshot: ChannelSnapshot = {
    channel: { id: "UCfictionalIdeas00000001", title: "Fictional Bench" },
    source: "file",
    fetchedAt: "2026-06-01T00:00:00.000Z",
    videos,
  };
  const words = "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty";
  const values = Object.fromEntries(videos.map((item, index) => [item.id, index < 8]));
  const plain: BreakdownKeepFlag = { name: "questionEarly", text: "Main question early", kind: "measured", values };
  const marked: BreakdownKeepFlag = { ...plain, hook: true };
  const selection = selectBreakdown(snapshot);
  const input = { videos: videos.map((item) => ({ videoId: item.id, text: words })) };
  const without = buildBreakdown(snapshot, selection, { ...input, keepFlags: [plain] });
  const withMark = buildBreakdown(snapshot, selection, { ...input, keepFlags: [marked] });
  assert.deepEqual(withMark, without);
  assert.equal(withMark.keep.some((line) => line.id === "keep:questionEarly"), true);
});

test("breakdown prints the section after what not to copy and stores no sentence", async () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-ideas-"));
  const previous = process.env.UNBOX_CACHE_DIR;
  process.env.UNBOX_CACHE_DIR = dir;
  try {
    const videos: Video[] = Array.from({ length: 10 }, (_, index) => ({
      id: tape(index + 1).id,
      title: tape(index + 1).title,
      durationSeconds: 600,
      views: 10_000 - index,
      publishedAt: "2026-05-01T00:00:00.000Z",
    }));
    const snapshot: ChannelSnapshot = {
      channel: { id: "UCfictionalIdeas00000001", title: "Fictional Bench" },
      source: "file",
      fetchedAt: "2026-06-01T00:00:00.000Z",
      videos,
    };
    const words = "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty";
    const values = Object.fromEntries(videos.map((item, index) => [item.id, index < 8]));
    const calls: string[] = [];
    const runResult = await runBreakdownCommand({
      files: [],
      refs: [],
      drop: [],
      add: [],
      confirm: false,
      snapshot,
      keepFlags: [{ name: "questionEarly", text: "Main question early", kind: "judgment", hook: true, values }],
      fetchTranscript: async () => ({ kind: "text", text: words }),
      imageFetcher: null,
      fetcher: async (url) => {
        calls.push(String(url));
        throw new Error("page");
      },
    });
    assert.equal(runResult.status, 0, runResult.stderr);
    assert.deepEqual(calls, []);
    assert.ok(runResult.stdout.indexOf("## Next video ideas") > runResult.stdout.indexOf("## What not to copy"));
    assert.match(runResult.stdout, /Up to 3 directions from lines already measured/);
    assert.match(runResult.stdout, /hook:keep:questionEarly/);
    assert.match(runResult.stdout, /Direction: an agent writes this sentence\. This command does not\./);
    assert.equal(runResult.stdout.includes('"sentence"'), false);
    const saved = JSON.parse(readFileSync(join(dir, "breakdowns", `${snapshot.channel.id}.json`), "utf8")) as BreakdownResult;
    assert.equal(saved.nextVideoIdeas?.ideas[0]?.id, "hook:keep:questionEarly");
    assert.equal(saved.nextVideoIdeas?.ideas[0]?.kind, "hook");
    assert.equal(saved.nextVideoIdeas?.ideas[0]?.sentence, undefined);
    assert.equal("empty" in (saved.nextVideoIdeas ?? {}), false);

    const jsonRun = await runBreakdownCommand({
      files: [],
      refs: [],
      drop: [],
      add: [],
      confirm: false,
      json: true,
      snapshot,
      keepFlags: [{ name: "questionEarly", text: "Main question early", kind: "judgment", hook: true, values }],
      fetchTranscript: async () => ({ kind: "text", text: words }),
      imageFetcher: null,
      fetcher: async () => {
        throw new Error("page");
      },
    });
    const parsed = JSON.parse(jsonRun.stdout) as BreakdownResult;
    assert.equal(parsed.nextVideoIdeas?.ideas[0]?.kind, "hook");
    assert.doesNotMatch(jsonRun.stdout, /## Next video ideas/);

    const quiet = await runBreakdownCommand({
      files: [],
      refs: [],
      drop: [],
      add: [],
      confirm: false,
      snapshot,
      fetchTranscript: async () => ({ kind: "text", text: words }),
      imageFetcher: null,
      fetcher: async () => {
        throw new Error("page");
      },
    });
    const torn = teardownChannel(snapshot);
    assert.equal(torn.topVsRest.measured, false);
    assert.match(quiet.stdout, /No idea with enough evidence/);
    assert.match(quiet.stdout, /--more 10/);
    assert.ok(quiet.stdout.includes(torn.topVsRest.notMeasured ?? "missing"));

    let pausedReads = 0;
    const paused = await runBreakdownCommand({
      files: [],
      refs: [],
      drop: [],
      add: [],
      confirm: true,
      snapshot,
      fetchTranscript: async () => {
        pausedReads += 1;
        return { kind: "text", text: words };
      },
      imageFetcher: null,
    });
    assert.equal(paused.status, 0);
    assert.equal(pausedReads, 0);
    assert.doesNotMatch(paused.stdout, /## Next video ideas/);
  } finally {
    if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
    else process.env.UNBOX_CACHE_DIR = previous;
  }
});
