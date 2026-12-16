// Channels, videos and transcripts are invented. No real channel or video is named.
// Spec: design/specs/2026-12-16-evidence-quotes.md. Issue #152. The earlier cap in #28 is gone.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { EXPLAIN } from "../src/explain.ts";
import { buildBreakdown, renderBreakdownParts } from "../src/signals/breakdown.ts";
import { selectQuotes, type QuoteCandidate, type QuoteInput, type QuoteSection, type SelectedQuote } from "../src/signals/quotes.ts";
import { sentences, words } from "../src/text.ts";
import type { BreakdownSelection } from "../src/signals/breakdown-selection.ts";
import type { ChannelSnapshot } from "../src/types.ts";

const VIDEO = "fict0000001";
const VIDEO_B = "fict0000002";
const S1 = "Blue kettle whistles at noon today.";
const S2 = "Then the shop opens its door.";
const S3 = "Night falls on the quiet street.";
const CUT = "Blue kettle whistles at noon today. Then the narrator keeps talking about the street and the shop and the clock and the door and the window and the road.";
const DROP = "Monday brings one blue kettle that whistles at noon while the quiet street stays empty and the little corner shop stays fully shut today indeed now.";
const WHOLE = "Monday brings one blue kettle that whistles at noon while the quiet street stays empty and the shop stays shut.";
const ELEVEN = "Blue kettle whistles at noon today beside the quiet little shop.";
const LINES = [
  "Alpha line stays short.",
  "Bravo line stays short.",
  "Cedar line stays short.",
  "Delta line stays short.",
  "Eagle line stays short.",
  "Frost line stays short.",
] as const;
const FIVE = [
  "Blue kettle whistles softly.",
  "Then the shop opens.",
  "Night falls quite early.",
  "Rain taps the window.",
  "Dawn lifts the fog.",
] as const;

const padToWords = (text: string, total: number): string => {
  const have = words(text).length;
  assert.ok(have <= total, `${have} words already exceed ${total}`);
  const extra = Array.from({ length: total - have }, (_, index) => `pad${index}`);
  return extra.length === 0 ? text : `${text} ${extra.join(" ")}`;
};

const longer = (sentence: string): string => `${sentence} Extra narration follows this opener in the section.`;

const hook = (text: string, startSeconds: number | null): QuoteCandidate => ({ role: "hook", text, startSeconds });

const opener = (section: string, text: string, startSeconds: number | null): QuoteCandidate => ({
  role: "section-opener",
  section,
  text,
  startSeconds,
});

const inputOf = (
  transcript: string,
  candidates: readonly QuoteCandidate[],
  sections: readonly QuoteSection[] = [],
  videoId = VIDEO,
): QuoteInput => ({ videoId, transcript, sections, candidates });

const named = (sentencesInOrder: readonly string[], extra = false): QuoteSection[] =>
  sentencesInOrder.map((sentence, index) => ({
    name: `s${index + 1}`,
    text: extra ? longer(sentence) : sentence,
  }));

const openers = (lines: readonly string[], extra = false): QuoteCandidate[] =>
  lines.map((sentence, index) => opener(`s${index + 1}`, sentence, index + 1));

const asQuote = (quote: { role: "hook" | "section-opener"; text: string; startSeconds: number; section?: string }, videoId = VIDEO): SelectedQuote => ({
  videoId,
  role: quote.role,
  ...(quote.section !== undefined ? { section: quote.section } : {}),
  text: quote.text,
  startSeconds: quote.startSeconds,
});

const expectQuotes = (result: SelectedQuote[], expected: { role: "hook" | "section-opener"; text: string; startSeconds: number; section?: string }[], videoId = VIDEO) => {
  assert.deepEqual(
    result,
    expected.map((quote) => asQuote(quote, videoId)),
  );
};

/** A returned quote that is not one transcript sentence, or that is the whole transcript. */
const overCap = (input: QuoteInput, result: readonly SelectedQuote[]): number => {
  let over = 0;
  const total = words(input.transcript).length;
  const body = sentences(input.transcript);
  const allowed = new Set(["videoId", "role", "section", "text", "startSeconds"]);
  for (const quote of result) {
    const count = words(quote.text).length;
    if (count < 1) over += 1;
    const parts = sentences(quote.text);
    if (parts.length !== 1 || parts[0] !== quote.text) over += 1;
    if (total > 0 && (quote.text === input.transcript || (body.length === 1 && body[0] === quote.text))) over += 1;
    if (!input.transcript.includes(quote.text)) over += 1;
    if (quote.role !== "hook" && quote.role !== "section-opener") over += 1;
    if (quote.role === "hook" && "section" in quote) over += 1;
    if (quote.role === "section-opener" && typeof quote.section !== "string") over += 1;
    for (const key of Object.keys(quote)) if (!allowed.has(key)) over += 1;
  }
  if (total === 0 && result.length > 0) over += 1;
  return over;
};

const cutInput = (): QuoteInput => inputOf(padToWords(CUT, 60), [hook(CUT, 4)]);

const dropInput = (): QuoteInput => inputOf(padToWords(DROP, 300), [hook(DROP, 4)]);

const words25 = `${Array.from({ length: 25 }, (_, index) => `word${index}`).join(" ")}.`;

const boundary25 = (): QuoteInput => inputOf(padToWords(words25, 250), [hook(words25, 4)]);

const elevenInput = (): QuoteInput => inputOf(padToWords(ELEVEN, 110), [hook(ELEVEN, 4)]);

const sixthInput = (): QuoteInput => inputOf(padToWords(LINES.join(" "), 240), openers(LINES), named(LINES, true));

const notBroughtBack = (): QuoteInput => {
  const lines = [
    "Blue kettle whistles softly.",
    "Monday brings one extra blue kettle today now.",
    "Then the shop opens.",
    "Rain taps the window.",
    "Dawn lifts the fog.",
    "Night falls quite early.",
  ];
  return inputOf(padToWords(lines.join(" "), 100), openers(lines), named(lines, true));
};

const shareInput = (): QuoteInput => inputOf(padToWords(FIVE.join(" "), 40), openers(FIVE), named(FIVE, true));

const overlapInput = (): QuoteInput => inputOf(padToWords(FIVE[0]!, 50), [hook(FIVE[0]!, 4), hook(FIVE[0]!, 9)]);

const repeatedTimes = (): QuoteInput => inputOf(padToWords(FIVE[0]!, 200), [hook(FIVE[0]!, 4), hook(FIVE[0]!, 9)]);

const sameTime = (): QuoteInput => {
  const sections = named([S1], true);
  return inputOf(padToWords(longer(S1), 200), [hook(S1, 4), opener("s1", S1, 4)], sections);
};

const exactShare = (): QuoteInput => inputOf(padToWords(`${FIVE[0]} ${FIVE[1]}`, 80), [hook(FIVE[0]!, 1), hook(FIVE[1]!, 2)]);

const twoSections = (): QuoteInput => inputOf(padToWords(`${S1} ${S2}`, 120), openers([S1, S2]), named([S1, S2]));

const threeOpeners = (): QuoteInput => inputOf(padToWords(`${S1} ${S2} ${S3}`, 180), openers([S1, S2, S3]), named([S1, S2, S3]));

const longerSections = (): QuoteInput => inputOf(padToWords(`${S1} ${S2}`, 120), openers([S1, S2]), named([S1, S2], true));

const hookCounts = (): QuoteInput => inputOf(padToWords(`${S1} ${S2}`, 120), [hook(S1, 4), opener("s2", S2, 8)], named([S1, S2]));

const wholeInput = (): QuoteInput => inputOf(WHOLE, [hook(WHOLE, 4)]);

const aloneOverShare = (): QuoteInput => inputOf(padToWords(S1, 50), [hook(S1, 4)]);

const skipAhead = (): QuoteInput => inputOf(padToWords(`${S1} ${FIVE[0]}`, 50), [hook(S1, 4), opener("s1", FIVE[0]!, 8)], named([FIVE[0]!], true));

const capFixtures: QuoteInput[] = [
  cutInput(),
  dropInput(),
  boundary25(),
  elevenInput(),
  sixthInput(),
  notBroughtBack(),
  shareInput(),
  overlapInput(),
  repeatedTimes(),
  sameTime(),
  exactShare(),
  twoSections(),
  threeOpeners(),
  longerSections(),
  hookCounts(),
  wholeInput(),
  aloneOverShare(),
  skipAhead(),
];

test("a first sentence of at most 25 words is kept and the rest of the candidate is cut", () => {
  assert.equal(words(CUT).length, 29);
  assert.equal(words(sentences(CUT)[0]!).length, 6);
  assert.equal(words(cutInput().transcript).length, 60);
  const result = selectQuotes(cutInput());
  expectQuotes(result, [{ role: "hook", text: S1, startSeconds: 4 }]);
  assert.equal(result.some((quote) => quote.text === CUT), false);
});

test("a 26-word sentence is kept when the transcript is longer, and it is not cut inside the sentence", () => {
  assert.equal(words(DROP).length, 26);
  assert.equal(sentences(DROP).length, 1);
  assert.equal(words(dropInput().transcript).length, 300);
  const result = selectQuotes(dropInput());
  expectQuotes(result, [{ role: "hook", text: DROP, startSeconds: 4 }]);
  const chopped = words(DROP).slice(0, 25).join(" ");
  assert.equal(result.some((quote) => quote.text === chopped), false);
});

test("a sentence of 25 words is kept", () => {
  assert.equal(words(words25).length, 25);
  assert.equal(words(boundary25().transcript).length, 250);
  expectQuotes(selectQuotes(boundary25()), [{ role: "hook", text: words25, startSeconds: 4 }]);
});

test("a sentence of 11 words is kept and a 10-word limit is not applied", () => {
  assert.equal(words(ELEVEN).length, 11);
  assert.equal(words(elevenInput().transcript).length, 110);
  expectQuotes(selectQuotes(elevenInput()), [{ role: "hook", text: ELEVEN, startSeconds: 4 }]);
});

test("a sixth quote is kept, and length does not drop it", () => {
  for (const line of LINES) assert.equal(words(line).length, 4);
  const input = sixthInput();
  assert.equal(words(input.transcript).length, 240);
  for (const section of input.sections) assert.notEqual(section.text, sentences(section.text)[0]);
  const result = selectQuotes(input);
  expectQuotes(
    result,
    LINES.map((text, index) => ({ role: "section-opener" as const, section: `s${index + 1}`, text, startSeconds: index + 1 })),
  );
  assert.equal(result.some((quote) => quote.text === LINES[5]), true);
});

test("a longer sentence is kept beside the others, and a share of the transcript does not drop one", () => {
  const input = notBroughtBack();
  assert.equal(words(input.transcript).length, 100);
  const lines = [
    "Blue kettle whistles softly.",
    "Monday brings one extra blue kettle today now.",
    "Then the shop opens.",
    "Rain taps the window.",
    "Dawn lifts the fog.",
    "Night falls quite early.",
  ];
  expectQuotes(
    selectQuotes(input),
    lines.map((text, index) => ({ role: "section-opener" as const, section: `s${index + 1}`, text, startSeconds: index + 1 })),
  );
});

test("a 40-word transcript keeps every opener", () => {
  for (const line of FIVE) assert.equal(words(line).length, 4);
  const input = shareInput();
  assert.equal(words(input.transcript).length, 40);
  expectQuotes(
    selectQuotes(input),
    FIVE.map((text, index) => ({ role: "section-opener" as const, section: `s${index + 1}`, text, startSeconds: index + 1 })),
  );
});

test("the same sentence at two times stays two quotes", () => {
  const input = overlapInput();
  assert.equal(words(input.transcript).length, 50);
  expectQuotes(selectQuotes(input), [
    { role: "hook", text: FIVE[0]!, startSeconds: 4 },
    { role: "hook", text: FIVE[0]!, startSeconds: 9 },
  ]);
});

test("the same sentence at two times stays two quotes when the share allows it", () => {
  expectQuotes(selectQuotes(repeatedTimes()), [
    { role: "hook", text: FIVE[0]!, startSeconds: 4 },
    { role: "hook", text: FIVE[0]!, startSeconds: 9 },
  ]);
});

test("the same sentence at the same time is one quote and the earlier role stays", () => {
  const result = selectQuotes(sameTime());
  expectQuotes(result, [{ role: "hook", text: S1, startSeconds: 4 }]);
  assert.equal(result.some((quote) => quote.role === "section-opener"), false);
});

test("two hook sentences are both kept", () => {
  const input = exactShare();
  assert.equal(words(input.transcript).length, 80);
  expectQuotes(selectQuotes(input), [
    { role: "hook", text: FIVE[0]!, startSeconds: 1 },
    { role: "hook", text: FIVE[1]!, startSeconds: 2 },
  ]);
});

test("two consecutive section openers are both returned", () => {
  const input = twoSections();
  assert.equal(words(input.transcript).length, 120);
  assert.equal(words(S1).length + words(S2).length, 12);
  const result = selectQuotes(input);
  expectQuotes(result, [
    { role: "section-opener", section: "s1", text: S1, startSeconds: 1 },
    { role: "section-opener", section: "s2", text: S2, startSeconds: 2 },
  ]);
  assert.notEqual(result.map((quote) => quote.text).join(" "), input.transcript);
});

test("three adjacent openers are all kept", () => {
  const input = threeOpeners();
  assert.equal(words(input.transcript).length, 180);
  assert.equal(words(`${S1} ${S2} ${S3}`).length, 18);
  expectQuotes(selectQuotes(input), [
    { role: "section-opener", section: "s1", text: S1, startSeconds: 1 },
    { role: "section-opener", section: "s2", text: S2, startSeconds: 2 },
    { role: "section-opener", section: "s3", text: S3, startSeconds: 3 },
  ]);
});

test("opening sentences of longer sections may both stay", () => {
  const input = longerSections();
  assert.notEqual(input.sections[0]!.text, S1);
  assert.notEqual(input.sections[1]!.text, S2);
  expectQuotes(selectQuotes(input), [
    { role: "section-opener", section: "s1", text: S1, startSeconds: 1 },
    { role: "section-opener", section: "s2", text: S2, startSeconds: 2 },
  ]);
});

test("a hook and the next section opener are both kept", () => {
  const result = selectQuotes(hookCounts());
  expectQuotes(result, [
    { role: "hook", text: S1, startSeconds: 4 },
    { role: "section-opener", section: "s2", text: S2, startSeconds: 8 },
  ]);
  assert.equal("section" in result[0]!, false);
});

test("the whole transcript is not returned", () => {
  assert.equal(words(WHOLE).length, 20);
  assert.equal(sentences(WHOLE)[0], WHOLE);
  const result = selectQuotes(wholeInput());
  assert.deepEqual(result, []);
  assert.equal(result.some((quote) => quote.text === WHOLE), false);
});

test("a sentence that is more than a tenth of the transcript is kept and not shortened", () => {
  const input = aloneOverShare();
  assert.ok(words(S1).length / 50 > 0.1);
  expectQuotes(selectQuotes(input), [{ role: "hook", text: S1, startSeconds: 4 }]);
});

test("a long hook is kept, and a later opener is kept too", () => {
  const input = skipAhead();
  assert.ok(words(S1).length / 50 > 0.1);
  expectQuotes(selectQuotes(input), [
    { role: "hook", text: S1, startSeconds: 4 },
    { role: "section-opener", section: "s1", text: FIVE[0]!, startSeconds: 8 },
  ]);
});

test("quiet cases stay empty and the function does not invent a sentence", () => {
  assert.deepEqual(selectQuotes(inputOf(padToWords(S1, 80), [])), []);

  assert.deepEqual(selectQuotes(inputOf(padToWords(S1, 80), [hook("...", 4)])), []);

  assert.deepEqual(selectQuotes(inputOf(padToWords("other words follow here", 80), [hook(S1, 4)])), []);

  assert.deepEqual(selectQuotes(inputOf(padToWords(S1, 80), [{ role: "section-opener", text: S1, startSeconds: 4 }], named([S1]))), []);

  assert.deepEqual(selectQuotes(inputOf(padToWords(S1, 80), [opener("missing", S1, 4)], named([S1]))), []);

  const duplicated: QuoteSection[] = [
    { name: "opening", text: S1 },
    { name: "opening", text: S2 },
  ];
  const duplicateResult = selectQuotes(inputOf(padToWords(`${S1} ${S2}`, 80), [opener("opening", S1, 4)], duplicated));
  assert.deepEqual(duplicateResult, []);
  assert.equal(duplicateResult.some((quote) => quote.text === S1 || quote.text === S2), false);

  const later = inputOf(padToWords(`${S1} ${S2} ${S3}`, 120), [opener("s1", S3, 9)], [{ name: "s1", text: `${S1} ${S2} ${S3}` }]);
  const laterResult = selectQuotes(later);
  assert.deepEqual(laterResult, []);
  assert.equal(laterResult.some((quote) => quote.text === S1 || quote.text === S3), false);

  assert.deepEqual(selectQuotes(inputOf(padToWords(S1, 80), [hook(S1, null)])), []);

  assert.deepEqual(selectQuotes(inputOf("", [hook(S1, 4)])), []);
  assert.deepEqual(selectQuotes(inputOf("...", [hook("...", 1)])), []);
});

test("one video's cap does not change another's", () => {
  const first = sixthInput();
  const second = { ...sixthInput(), videoId: VIDEO_B };
  const before = JSON.stringify(first);
  const kept = selectQuotes(first);
  const other = selectQuotes(second);
  assert.deepEqual(selectQuotes(first), kept);
  assert.equal(JSON.stringify(first), before);
  assert.equal(kept.length, 6);
  assert.equal(other.length, 6);
  assert.ok(kept.every((quote) => quote.videoId === VIDEO));
  assert.ok(other.every((quote) => quote.videoId === VIDEO_B));
  assert.equal(kept.some((quote) => quote.text === LINES[5]), true);
  assert.equal(other.some((quote) => quote.text === LINES[5]), true);
});

test("the same input returns the same quotes", () => {
  const input = threeOpeners();
  assert.deepEqual(selectQuotes(input), selectQuotes(input));
  assert.deepEqual(selectQuotes(sixthInput()), selectQuotes(sixthInput()));
});

test("the module does not import the reader and selectQuotes does not fetch", () => {
  const source = readFileSync(new URL("../src/signals/quotes.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /ingest/);
  assert.doesNotMatch(source, /\bfetch\s*\(/);
  const original = globalThis.fetch;
  globalThis.fetch = () => {
    throw new Error("fetch");
  };
  try {
    expectQuotes(selectQuotes(cutInput()), [{ role: "hook", text: S1, startSeconds: 4 }]);
  } finally {
    globalThis.fetch = original;
  }
});

test("every kept quote is one sentence and not the whole transcript", () => {
  let over = 0;
  let keptEleven = false;
  for (const input of capFixtures) {
    const result = selectQuotes(input);
    over += overCap(input, result);
    if (result.some((quote) => words(quote.text).length >= 11)) keptEleven = true;
  }
  assert.equal(over, 0);
  assert.equal(keptEleven, true);

  const evidence = S1;
  const quoted = selectQuotes(elevenInput());
  assert.ok(quoted.some((quote) => words(quote.text).length > 10));
  const transcript = padToWords(`${evidence} The fictional bench keeps talking about the kettle.`, 40);
  const video = {
    id: VIDEO,
    title: "Amber lantern anchor",
    durationSeconds: 600,
    views: 10,
    publishedAt: "2026-05-01T00:00:00.000Z",
  };
  const snapshot: ChannelSnapshot = {
    channel: { id: "UCfictional0000000000000", title: "Fictional Bench (fictional)" },
    source: "file",
    fetchedAt: "2026-06-01T00:00:00.000Z",
    videos: [video],
  };
  const selection: BreakdownSelection = {
    mostViewed: [{ videoId: video.id, title: video.title, views: video.views, publishedAt: video.publishedAt }],
    newest: [],
    order: [video.id],
    longForm: 1,
    dated: 1,
    leftOut: { shorts: 0, unknownLength: 0 },
  };
  const breakdown = buildBreakdown(snapshot, selection, { videos: [{ videoId: video.id, text: transcript }] });
  for (const line of [...breakdown.keep, ...breakdown.change, ...breakdown.notToCopy]) assert.deepEqual(line.quotes, []);
  const dumped = `${JSON.stringify(breakdown)}\n${renderBreakdownParts(breakdown)}`;
  assert.equal(dumped.includes(evidence), false);
  assert.equal(dumped.includes(quoted[0]!.text), false);
  const breakdownSource = readFileSync(new URL("../src/signals/breakdown.ts", import.meta.url), "utf8");
  assert.match(breakdownSource, /selectQuotes/);
});

test("explain prints one sentence and no numeric cap", () => {
  const text = EXPLAIN.breakdown;
  assert.match(text, /sentences\(\)/);
  assert.match(text, /never the whole transcript/);
  assert.match(text, /not a line to reuse/);
  assert.match(text, /What not to copy line carry no quote/);
  assert.doesNotMatch(text, /Breakdown quotes stay empty/);
  assert.doesNotMatch(text, /at most 25 words/);
  assert.doesNotMatch(text, /at most 5 quotes/);
  assert.doesNotMatch(text, /0\.10 of that video/);
  assert.doesNotMatch(text, /catchphrase role/);
});

test("a hook fragment expands to the whole transcript sentence, and the section opener is kept too", () => {
  const fragment = "blue kettle";
  const openerSentence = "Then the shop opens its door.";
  const transcript = `${DROP} ${openerSentence}`;
  assert.equal(words(DROP).length, 26);
  assert.equal(sentences(transcript).length, 2);
  assert.ok(DROP.includes(fragment));
  assert.notEqual(fragment, DROP);
  const result = selectQuotes(inputOf(transcript, [hook(fragment, 4), opener("opening", openerSentence, 12)], [{ name: "opening", text: openerSentence }]));
  expectQuotes(result, [
    { role: "hook", text: DROP, startSeconds: 4 },
    { role: "section-opener", section: "opening", text: openerSentence, startSeconds: 12 },
  ]);
  assert.equal(result.some((quote) => quote.text === fragment), false);
});

test("a transcript that is one sentence is not quoted, and a two-sentence transcript still quotes the hook sentence", () => {
  assert.deepEqual(selectQuotes(wholeInput()), []);
  const transcript = `${DROP} Then the shop opens its door.`;
  expectQuotes(selectQuotes(inputOf(transcript, [hook("blue kettle", 4)])), [{ role: "hook", text: DROP, startSeconds: 4 }]);
});
