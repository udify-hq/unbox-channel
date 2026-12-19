// Channels, videos and transcripts are invented. No real channel or video is named.
// Spec: design/specs/2026-12-09-video-teardown.md at 46eecb5. Issue #12. Decisions 1–14 are option A.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { VIDEO_TEARDOWN } from "../src/config.ts";
import { EXPLAIN } from "../src/explain.ts";
import type { PageFetcher } from "../src/ingest/pages.ts";
import { unlock } from "../src/report/unlock.ts";
import { buildBreakdown } from "../src/signals/breakdown.ts";
import type { BreakdownSelection } from "../src/signals/breakdown-selection.ts";
import { selectQuotes } from "../src/signals/quotes.ts";
import { buildVideoTeardown, type VideoTeardown, type VideoTeardownInput } from "../src/signals/video-teardown.ts";
import { words } from "../src/text.ts";
import type { ChannelSnapshot } from "../src/types.ts";
import { renderVideoMarkdown, runVideoCommand } from "../src/video-run.ts";

const VIDEO = "fict0000001";
const CHANNEL = "fictchannel0001";
const TITLE = "Fictional tape 1";
const S1 = "Blue kettle whistles at noon today.";
const S2 = "Why does the kettle whistle when the shop is shut?";
const S3 = "The body of the tape walks the long street past the clock and the door while the quiet narrator keeps talking about nothing in particular here today now indeed until the bell stops ringing.";
const S4 = "Then the ending puts the kettle back on the shelf.";
const TRANSCRIPT = [S1, S2, S3, S4].join(" ");
const HOOK_MISSING = "Not measured: hook. No timestamps and no duration, so the first 30 seconds cannot be placed.";
const MAIN_UNNAMED = "Not measured: the main question's second. No beat was named main question.";
const MAIN_UNTIME = "Not measured: the main question's second. The main question has no read time.";
const NO_BEAT = "Not measured: structure. No beat was named.";
const NO_PACE = "Not measured: pace per section. No section was named.";
const NO_CHANNEL = "Not measured: comparison with the channel. No channel id.";
const FEW_VIDEOS = "Not measured: comparison with the channel. Fewer than 5 other videos of this channel have analysis results.";
const NO_QUOTES = "Not measured: quotes. No video id.";
const LATE = "Not measured: late turn. No share is defined.";
const BANNED = /\b(clone|viral score|viral|safe|guaranteed|secret|formula|what works)\b|makes a video|Unbox estimate/i;
const BANDS = /0:35|160[–-]190|77[–-]84/;

const SEGMENTS = [
  { startSeconds: 0, text: S1 },
  { startSeconds: 12, text: S2 },
  { startSeconds: 40, text: S3 },
  { startSeconds: 90, text: S4 },
];

const BEATS = [
  { name: "opening" as const, text: S1, startWord: 0, startSeconds: 0 },
  { name: "main question" as const, text: S2, startWord: 6, startSeconds: 12 },
  { name: "body" as const, text: S3, startWord: 16, startSeconds: 40 },
  { name: "ending" as const, text: S4, startWord: 50, startSeconds: 90 },
];

const priors = (values: number[], id = VIDEO) => values.map((hookWords, index) => ({ videoId: `fict${String(index + 2).padStart(7, "0")}`, numbers: { hookWords } })).filter((prior) => prior.videoId !== id);

function hasKey(value: unknown, key: string): boolean {
  if (Array.isArray(value)) return value.some((item) => hasKey(item, key));
  if (value && typeof value === "object") {
    for (const [name, child] of Object.entries(value)) {
      if (name === key || hasKey(child, key)) return true;
    }
  }
  return false;
}

function illustration(over: Partial<VideoTeardownInput> = {}): VideoTeardownInput {
  return {
    videoId: VIDEO,
    title: TITLE,
    channelId: CHANNEL,
    durationSeconds: 120,
    transcript: TRANSCRIPT,
    segments: SEGMENTS,
    beats: BEATS,
    openingTechnique: "moment",
    priors: [10, 12, 14, 16, 18].map((hookWords, index) => ({ videoId: `fict${String(index + 2).padStart(7, "0")}`, numbers: { hookWords } })),
    ...over,
  };
}

const paceOf = (result: VideoTeardown, name: string) => result.pace?.find((row) => row.name === name);
const beatOf = (result: VideoTeardown, name: string) => result.beats?.find((beat) => beat.name === name);

async function withCache<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "unbox-video-"));
  const previous = process.env.UNBOX_CACHE_DIR;
  process.env.UNBOX_CACHE_DIR = dir;
  try {
    return await fn(dir);
  } finally {
    if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
    else process.env.UNBOX_CACHE_DIR = previous;
  }
}

test("config is the PRD's 30 seconds and floor of 5, with no provisional mark", () => {
  assert.equal(VIDEO_TEARDOWN.hookSeconds, 30);
  assert.equal(VIDEO_TEARDOWN.minCompared, 5);
  assert.equal("provisional" in VIDEO_TEARDOWN, false);
  const text = EXPLAIN["video-teardown"];
  assert.match(text, /30/);
  assert.match(text, /ends with \?/);
  assert.match(text, /you or your/);
  assert.match(text, /digit/);
  assert.match(text, /estimated from word count/);
  assert.match(text, /1,000 words/);
  assert.match(text, /5/);
  assert.match(text, /selectQuotes/);
  assert.match(text, /does not read/);
  assert.match(text, /does not call a model/);
  assert.doesNotMatch(text, /provisional/);
  assert.doesNotMatch(text, BANNED);
});

test("1. quiet: empty transcript measures nothing and keeps no planted sentence", () => {
  const planted = "planted lantern phrase stays outside";
  const result = buildVideoTeardown({ transcript: "" });
  assert.deepEqual(result.notMeasured, [HOOK_MISSING, MAIN_UNNAMED, NO_BEAT, NO_PACE, NO_CHANNEL, NO_QUOTES]);
  assert.equal(result.hook, undefined);
  assert.equal(result.beats, undefined);
  assert.equal(result.pace, undefined);
  assert.equal(result.openingTechnique, undefined);
  assert.deepEqual(result.quotes, []);
  assert.equal(result.medians, undefined);
  const dumped = JSON.stringify(result);
  assert.equal(dumped.includes(planted), false);
  assert.equal(hasKey(result, "visualStyle"), false);
  assert.equal(hasKey(result, "frames"), false);
  assert.equal(buildVideoTeardown.length, 1);
  const source = readFileSync(new URL("../src/signals/video-teardown.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /ingest/);
  assert.doesNotMatch(source, /QUOTE_CAP/);
  assert.doesNotMatch(source, /\b25\b/);
});

test("2. hook boundary: before 30 counts in full, 30 and a null start stay outside", () => {
  const early = "A long segment starts early and keeps going past the mark with the word afterthirty still inside.";
  const late = "Does this question start too late to count?";
  const absent = "This nulloutside line must stay outside the hook entirely today.";
  const result = buildVideoTeardown({
    videoId: VIDEO,
    transcript: [S1, S2, early, absent, late, S3].join(" "),
    segments: [
      { startSeconds: 0, text: S1 },
      { startSeconds: 12, text: S2 },
      { startSeconds: 28, text: early },
      { startSeconds: null, text: absent },
      { startSeconds: 30, text: late },
      { startSeconds: 40, text: S3 },
    ],
  });
  const hookText = [S1, S2, early].join(" ");
  assert.equal(result.hook?.words, words(hookText).length);
  assert.equal(result.hook?.questions, 1);
  assert.equal(result.hook?.estimatedFromWordCount, undefined);
  assert.ok((result.hook?.words ?? 0) > words([S1, S2].join(" ")).length);
  const dumped = JSON.stringify(result);
  assert.equal(dumped.includes("afterthirty"), false);
  assert.equal(dumped.includes("nulloutside"), false);
  assert.equal(dumped.includes("too late"), false);
});

test("3. a question ends with ?, you and your are those tokens, and a number starts with a digit", () => {
  const text = "What a kettle. Do you want your kettle? A friend yourself and you're late at 10:30 with 3rd and three.";
  const result = buildVideoTeardown({
    videoId: VIDEO,
    transcript: text,
    segments: [{ startSeconds: 0, text }],
  });
  assert.equal(result.hook?.questions, 1);
  assert.equal(result.hook?.youYour, 2);
  assert.equal(result.hook?.numbers, 3);
  assert.equal(words("10:30").join(","), "10,30");
});

test("4. no beat means no structure section and no pace section", () => {
  const result = buildVideoTeardown({
    videoId: VIDEO,
    durationSeconds: 120,
    transcript: TRANSCRIPT,
    segments: SEGMENTS,
  });
  assert.equal(result.hook?.words, 16);
  assert.ok(result.notMeasured.includes(NO_BEAT));
  assert.ok(result.notMeasured.includes(NO_PACE));
  assert.equal(result.beats, undefined);
  assert.equal(result.pace, undefined);
  assert.equal(result.quotes.length, 1);
  assert.equal(result.quotes[0]?.role, "hook");
  assert.equal(result.quotes.every((quote) => quote.role !== "section-opener"), true);
});

test("5. quotes are selectQuotes' quotes, and a position survives the cap", () => {
  const input = illustration({ openingTechnique: undefined, priors: undefined, channelId: undefined });
  const result = buildVideoTeardown(input);
  const expected = selectQuotes({
    videoId: VIDEO,
    transcript: TRANSCRIPT,
    sections: BEATS.map((beat) => ({ name: beat.name, text: beat.text })),
    candidates: [
      { role: "hook", text: [S1, S2].join(" "), startSeconds: 0 },
      ...BEATS.map((beat) => ({ role: "section-opener" as const, section: beat.name, text: beat.text, startSeconds: beat.startSeconds })),
    ],
  });
  assert.deepEqual(result.quotes, expected);
  assert.equal(result.quotes.find((quote) => quote.role === "hook")?.text, S1);
  assert.equal(result.quotes.find((quote) => quote.role === "hook")?.startSeconds, 0);
  assert.equal(result.quotes.some((quote) => quote.text === S3), true);
  assert.equal(hasKey(result, "transcript"), false);
  assert.equal(beatOf(result, "body")?.share, 40 / 120);
  assert.equal(beatOf(result, "ending")?.share, 90 / 120);

  const sentence = "Blue kettle whistles at noon today beside the quiet little shop.";
  assert.equal(words(sentence).length, 11);
  const padded = `${sentence} ${Array.from({ length: 99 }, (_, index) => `pad${index}`).join(" ")}`;
  assert.equal(words(padded).length, 110);
  const opener = buildVideoTeardown({
    videoId: VIDEO,
    transcript: padded,
    beats: [{ name: "opening", text: sentence, startWord: 0, startSeconds: 4 }],
  });
  assert.ok(opener.notMeasured.includes(HOOK_MISSING));
  assert.equal(opener.quotes.length, 1);
  assert.equal(opener.quotes[0]?.text, sentence);
  assert.equal(opener.quotes[0]?.startSeconds, 4);
  assert.equal(opener.quotes[0]?.role, "section-opener");
});

test("6. a missing time is estimated from word count, and an estimated second is not a quote", () => {
  const estimated = buildVideoTeardown({
    videoId: VIDEO,
    durationSeconds: 120,
    transcript: TRANSCRIPT,
    beats: [{ name: "body", text: S3, startWord: 16, startSeconds: null }],
  });
  assert.equal(estimated.hook?.words, 15);
  assert.equal(estimated.hook?.questions, 0);
  assert.equal(estimated.hook?.estimatedFromWordCount, true);
  assert.equal(estimated.quotes.some((quote) => quote.text === S1), false);
  const body = beatOf(estimated, "body");
  assert.equal(body?.share, 16 / 60);
  assert.equal(body?.startSeconds, 32);
  assert.equal(body?.estimatedFromWordCount, true);
  assert.equal(paceOf(estimated, "body")?.wordsPerMinute, undefined);
  assert.ok(estimated.notMeasured.includes("Not measured: words per minute for body. The section has no measured length in seconds."));
  assert.equal(JSON.stringify(estimated).includes("narrator"), false);

  const read = buildVideoTeardown({
    videoId: VIDEO,
    durationSeconds: 120,
    transcript: TRANSCRIPT,
    segments: SEGMENTS,
    beats: [{ name: "opening", text: S1, startWord: 0, startSeconds: 0 }],
  });
  assert.equal(beatOf(read, "opening")?.estimatedFromWordCount, undefined);
  assert.equal(JSON.stringify(beatOf(read, "opening")).includes("estimated from word count"), false);

  const third = buildVideoTeardown({
    videoId: VIDEO,
    transcript: TRANSCRIPT,
    beats: [{ name: "body", text: S3, startWord: 16, startSeconds: null }],
  });
  assert.ok(third.notMeasured.includes(HOOK_MISSING));
  assert.equal(third.hook, undefined);
  assert.equal(beatOf(third, "body")?.share, 16 / 60);
  assert.equal(beatOf(third, "body")?.startSeconds, undefined);
  assert.equal(beatOf(third, "body")?.estimatedFromWordCount, true);
  assert.equal(beatOf(third, "body")?.lengthWords, words(S3).length);

  const sentence = "Blue kettle whistles softly today.";
  assert.equal(words(sentence).length, 5);
  const host = `${sentence} ${Array.from({ length: 95 }, (_, index) => `pad${index}`).join(" ")}`;
  const nullBeat = buildVideoTeardown({
    videoId: VIDEO,
    durationSeconds: 200,
    transcript: host,
    beats: [{ name: "opening", text: sentence, startWord: 0, startSeconds: null }],
  });
  assert.deepEqual(nullBeat.quotes, []);
  assert.equal(beatOf(nullBeat, "opening")?.estimatedFromWordCount, true);
});

test("7. the main question's second is the named beat's read time", () => {
  const named = buildVideoTeardown(illustration({ priors: undefined, channelId: CHANNEL }));
  assert.equal(named.hook?.mainQuestionSeconds, 12);
  assert.equal(named.notMeasured.includes(MAIN_UNNAMED), false);
  assert.equal(named.notMeasured.includes(MAIN_UNTIME), false);

  const unnamed = buildVideoTeardown({
    videoId: VIDEO,
    transcript: TRANSCRIPT,
    segments: SEGMENTS,
    beats: [{ name: "opening", text: S1, startWord: 0, startSeconds: 0 }],
  });
  assert.equal(unnamed.hook?.questions, 1);
  assert.equal(unnamed.hook?.mainQuestionSeconds, undefined);
  assert.ok(unnamed.notMeasured.includes(MAIN_UNNAMED));

  const untimed = buildVideoTeardown({
    videoId: VIDEO,
    durationSeconds: 120,
    transcript: TRANSCRIPT,
    beats: [{ name: "main question", text: S2, startWord: 6, startSeconds: null }],
  });
  assert.equal(untimed.hook?.mainQuestionSeconds, undefined);
  assert.ok(untimed.notMeasured.includes(MAIN_UNTIME));
  assert.equal(untimed.notMeasured.includes(MAIN_UNNAMED), false);
});

test("8. a late turn is not a boolean, and the example bands are not encoded", () => {
  const body = Array.from({ length: 170 }, (_, index) => `w${index}`).join(" ");
  const ending = "Then the ending puts the kettle back.";
  const turn = "Here the turn arrives at last.";
  const transcript = `${body} ${ending} ${turn}`;
  const result = buildVideoTeardown({
    videoId: VIDEO,
    durationSeconds: 100,
    transcript,
    beats: [
      { name: "body", text: body, startWord: 0, startSeconds: 0 },
      { name: "ending", text: ending, startWord: 170, startSeconds: 60 },
      { name: "turn", text: turn, startWord: 177, startSeconds: 80 },
    ],
  });
  assert.equal(beatOf(result, "turn")?.share, 0.8);
  assert.ok(result.notMeasured.includes(LATE));
  assert.equal(paceOf(result, "body")?.wordsPerMinute, 170);
  assert.equal(hasKey(result, "late"), false);
  const dumped = `${JSON.stringify(result)}\n${renderVideoMarkdown(result)}`;
  assert.doesNotMatch(dumped, BANDS);
  assert.match(dumped, /\b170\b/);
});

test("9. the median needs 5 other videos and ignores this video", () => {
  const base = {
    videoId: VIDEO,
    channelId: CHANNEL,
    durationSeconds: 120,
    transcript: TRANSCRIPT,
    segments: SEGMENTS,
  };
  const four = buildVideoTeardown({ ...base, priors: priors([10, 12, 14, 16]) });
  assert.equal(four.medians, undefined);
  assert.equal(four.hook?.words, 16);
  assert.ok(four.notMeasured.includes(FEW_VIDEOS));

  const five = buildVideoTeardown({ ...base, priors: priors([10, 12, 14, 16, 18]) });
  assert.equal(five.medians?.hookWords, 14);
  assert.equal(five.notMeasured.includes(FEW_VIDEOS), false);
  assert.equal(Object.values(five.medians ?? {}).includes(16), false);

  const self = buildVideoTeardown({
    ...base,
    priors: [{ videoId: VIDEO, numbers: { hookWords: 99 } }, ...priors([10, 12, 14, 16])],
  });
  assert.equal(self.medians, undefined);
  assert.ok(self.notMeasured.includes(FEW_VIDEOS));

  const kept = buildVideoTeardown({
    ...base,
    priors: [{ videoId: VIDEO, numbers: { hookWords: 99 } }, ...priors([10, 12, 14, 16, 18])],
  });
  assert.equal(kept.medians?.hookWords, 14);

  const sparse = buildVideoTeardown({
    ...base,
    priors: priors([10, 12, 14, 16, 18]).map((prior, index) => (index < 4 ? { ...prior, numbers: { ...prior.numbers, hookQuestions: index } } : prior)),
  });
  assert.equal(sparse.medians?.hookWords, 14);
  assert.equal(sparse.medians?.hookQuestions, undefined);
  assert.equal(sparse.notMeasured.some((line) => line.includes("hook questions")), false);

  const noChannel = buildVideoTeardown({ ...base, channelId: undefined, priors: priors([10, 12, 14, 16, 18]) });
  assert.equal(noChannel.medians, undefined);
  assert.ok(noChannel.notMeasured.includes(NO_CHANNEL));
});

test("10. a short user transcript is measured, and the counts use the illustration", () => {
  const short = "One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen.";
  assert.equal(words(short).length, 15);
  const measured = buildVideoTeardown({
    videoId: VIDEO,
    transcript: short,
    segments: [{ startSeconds: 0, text: short }],
  });
  assert.equal(measured.hook?.words, 15);
  assert.equal(measured.notMeasured.includes("Not measured: no narration."), false);

  const full = buildVideoTeardown(illustration());
  assert.equal(full.hook?.words, 16);
  assert.equal(full.hook?.questions, 1);
  assert.equal(full.hook?.youYour, 0);
  assert.equal(full.hook?.numbers, 0);
  assert.equal(beatOf(full, "opening")?.share, 0);
  assert.equal(beatOf(full, "main question")?.share, 0.1);
  assert.equal(beatOf(full, "body")?.lengthSeconds, 50);
  assert.equal(beatOf(full, "ending")?.lengthSeconds, 30);
  assert.equal(paceOf(full, "opening")?.wordsPerMinute, 30);
  assert.equal(paceOf(full, "main question")?.wordsPerMinute, 150 / 7);
  assert.equal(paceOf(full, "body")?.wordsPerMinute, 40.8);
  assert.equal(paceOf(full, "ending")?.wordsPerMinute, 20);
  assert.equal(paceOf(full, "main question")?.questionsPerThousand, 100);
  assert.deepEqual(full.openingTechnique, { kind: "judgment", text: "moment" });
  assert.deepEqual(full.notMeasured, [LATE]);
  assert.equal(full.medians?.hookWords, 14);
});

test("11. an opening technique cannot carry five tokens of the transcript", () => {
  const kept = buildVideoTeardown(illustration());
  assert.equal(kept.openingTechnique?.text, "moment");
  assert.equal(kept.hook?.words, 16);
  const dropped = buildVideoTeardown(illustration({ openingTechnique: "Blue kettle whistles at noon today" }));
  assert.equal(dropped.openingTechnique, undefined);
  assert.equal(dropped.hook?.words, 16);
  assert.equal(hasKey(dropped, "openingTechnique"), false);
  const absent = buildVideoTeardown(illustration({ openingTechnique: undefined }));
  assert.equal(absent.openingTechnique, undefined);
});

test("a 26-word hook sentence is quoted whole, and the teardown does not apply a second cap", () => {
  const sentence = "Monday brings one blue kettle that whistles at noon while the quiet street stays empty and the little corner shop stays fully shut today indeed now.";
  const rest = "Then the shop opens its door.";
  assert.equal(words(sentence).length, 26);
  const result = buildVideoTeardown({
    videoId: VIDEO,
    durationSeconds: 120,
    transcript: `${sentence} ${rest}`,
    segments: [
      { startSeconds: 4, text: "Monday brings one blue kettle" },
      { startSeconds: 40, text: "that whistles at noon while the quiet street stays empty and the little corner shop stays fully shut today indeed now." },
      { startSeconds: 48, text: rest },
    ],
  });
  assert.equal(result.quotes[0]?.role, "hook");
  assert.equal(result.quotes[0]?.text, sentence);
  assert.equal(result.quotes[0]?.startSeconds, 4);
  assert.equal(result.quotes.some((quote) => quote.text === rest), false);
  const source = readFileSync(new URL("../src/signals/video-teardown.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /QUOTE_CAP/);
});

test("12. breakdown quotes stay empty, and the video command does not write a breakdown file", async () => {
  const video = { id: VIDEO, title: TITLE, durationSeconds: 600, views: 10, publishedAt: "2026-05-01T00:00:00.000Z" };
  const snapshot: ChannelSnapshot = {
    channel: { id: "UCfictional0000000000000", title: "Fictional Bench (fictional)" },
    source: "file",
    fetchedAt: "2026-06-01T00:00:00.000Z",
    videos: [video],
  };
  const selection: BreakdownSelection = {
    mostViewed: [{ videoId: VIDEO, title: TITLE, views: 10, publishedAt: video.publishedAt }],
    newest: [],
    order: [VIDEO],
    longForm: 1,
    dated: 1,
    leftOut: { shorts: 0, unknownLength: 0 },
  };
  const breakdown = buildBreakdown(snapshot, selection, { videos: [{ videoId: VIDEO, text: TRANSCRIPT }] });
  for (const line of [...breakdown.keep, ...breakdown.change, ...breakdown.notToCopy]) assert.deepEqual(line.quotes, []);

  await withCache(async (dir) => {
    const run = await runVideoCommand({
      ref: VIDEO,
      transcriptText: TRANSCRIPT,
      beats: BEATS,
      confirm: false,
      json: true,
      snapshot,
      imageFetcher: null,
    });
    assert.equal(run.status, 0, run.stderr);
    assert.equal(existsSync(join(dir, "breakdowns")), false);
  });
});

test("13. wording stays inside the rules, and description and frames stay out", () => {
  const description = "A planted description about lanterns stays out.";
  const frame = "deadbeefdeadbeef";
  const result = buildVideoTeardown({ ...illustration(), description, frames: { hashes: [frame] } });
  const markdown = renderVideoMarkdown(result);
  const dumped = `${JSON.stringify(result)}\n${markdown}`;
  assert.match(dumped, new RegExp(TITLE));
  assert.equal(dumped.includes(description), false);
  assert.equal(dumped.includes(frame), false);
  assert.equal(hasKey(result, "visualStyle"), false);
  assert.equal(hasKey(result, "description"), false);
  assert.equal(hasKey(result, "frames"), false);
  assert.doesNotMatch(dumped, BANNED);
  assert.doesNotMatch(dumped, /recurrence|provisional|viral score/i);
  assert.doesNotMatch(dumped, /Unbox estimate/);
  assert.match(markdown, /16 \(median 14\)/);
  assert.match(markdown, /Blue kettle whistles at noon today\./);
  assert.match(markdown, new RegExp(`${VIDEO} at 0:00`));
  assert.match(markdown, /40\.8/);
  assert.match(markdown, /10\.0%/);
  assert.match(markdown, /33\.3%/);
  assert.match(markdown, /75\.0%/);
  assert.equal(markdown.split(S3).length - 1, 1);
  assert.doesNotMatch(markdown, /youtube\.com|watch\?v=/);
});

test("14. the same input gives the same JSON, and a refused read does not retry", async () => {
  const first = buildVideoTeardown(illustration());
  const second = buildVideoTeardown(illustration());
  assert.equal(JSON.stringify(first), JSON.stringify(second));
  assert.deepEqual(first.quotes.map((quote) => quote.text), second.quotes.map((quote) => quote.text));

  await withCache(async (dir) => {
    let calls = 0;
    const fetcher: PageFetcher = () => {
      calls += 1;
      throw new Error("fetcher should not run");
    };
    const confirmed = await runVideoCommand({ ref: VIDEO, confirm: true, json: false, fetcher });
    assert.equal(confirmed.status, 0, confirmed.stderr);
    assert.equal(calls, 0);
    assert.match(confirmed.stderr, new RegExp(VIDEO));
    assert.match(confirmed.stderr, /a file the user provides/);
    assert.match(confirmed.stderr, /this machine's cache from the last 7 days/);
    assert.match(confirmed.stderr, /a public caption track/);
    assert.match(confirmed.stderr, /the transcript panel in Chrome/);
    assert.equal(existsSync(join(dir, "video-teardowns")), false);

    let reads = 0;
    const refused = await runVideoCommand({
      ref: VIDEO,
      confirm: false,
      json: false,
      readTranscript: async () => {
        reads += 1;
        return { kind: "refused", message: "HTTP 429" };
      },
    });
    assert.equal(reads, 1);
    assert.equal(refused.status, 0);
    assert.match(refused.stderr, /YouTube stopped answering \(HTTP 429\)\. Nothing was retried\./);
    assert.match(refused.stdout, /Not measured: could not fetch\./);
    assert.match(refused.stderr, new RegExp(unlock("no-transcript").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.equal(existsSync(join(dir, "video-teardowns")), false);
  });
});

test("a repeated or unknown beat is dropped, and caller order stays", () => {
  const result = buildVideoTeardown({
    videoId: VIDEO,
    durationSeconds: 120,
    transcript: TRANSCRIPT,
    segments: SEGMENTS,
    beats: [
      { name: "ending", text: S4, startWord: 50, startSeconds: 90 },
      { name: "opening", text: S1, startWord: 0, startSeconds: 0 },
      { name: "opening", text: S2, startWord: 6, startSeconds: 12 },
      { name: "hook", text: S1, startWord: 0, startSeconds: 0 },
      { name: "body", text: "not in the transcript", startWord: 16, startSeconds: 40 },
    ],
  });
  assert.deepEqual(result.beats?.map((beat) => beat.name), ["ending", "opening"]);
});

test("the command measures a short user file, skips a short fetch, and keeps saved numbers", async () => {
  await withCache(async (dir) => {
    const file = join(dir, "paste.srt");
    const text = "One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen.";
    writeFileSync(file, `1\n00:00:00,000 --> 00:00:10,000\n${text}\n`);
    const beats = join(dir, "beats.json");
    writeFileSync(beats, JSON.stringify([{ name: "opening", text, startWord: 0, startSeconds: 0 }]));
    const snapshot: ChannelSnapshot = {
      channel: { id: CHANNEL, title: "Fictional channel" },
      source: "file",
      fetchedAt: "2026-06-01T00:00:00.000Z",
      videos: [{ id: VIDEO, title: TITLE, durationSeconds: 90, transcript: "This snapshot transcript must not be the one that is counted here today now." }],
    };
    const snap = join(dir, "snapshot.json");
    writeFileSync(snap, JSON.stringify(snapshot));
    let fetches = 0;
    const measured = await runVideoCommand({
      ref: VIDEO,
      transcriptPath: file,
      beatsPath: beats,
      from: snap,
      confirm: false,
      json: true,
      fetcher: () => {
        fetches += 1;
        throw new Error("a user file is not fetched");
      },
    });
    assert.equal(fetches, 1);
    assert.equal(measured.status, 0, measured.stderr);
    const body = JSON.parse(measured.stdout) as VideoTeardown;
    assert.equal(body.hook?.words, 15);
    assert.equal(measured.stdout.includes("snapshot transcript"), false);
    assert.equal(measured.stdout.includes("no narration"), false);
    const savedPath = join(dir, "video-teardowns", CHANNEL, `${VIDEO}.json`);
    assert.equal(existsSync(savedPath), true);
    const saved = readFileSync(savedPath, "utf8");
    assert.equal(saved.includes(text), false);
    assert.equal(saved.includes("One two three four five"), false);
    assert.match(measured.stderr, new RegExp(savedPath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));

    const oldPath = join(dir, "video-teardowns", CHANNEL, "fict0000009.json");
    const oldBody = JSON.stringify({ videoId: "fict0000009", channelId: CHANNEL, title: "Older tape", numbers: { hookWords: 7 } });
    writeFileSync(oldPath, oldBody);
    const old = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
    utimesSync(oldPath, old, old);
    writeFileSync(join(dir, "video-teardowns", CHANNEL, "broken.json"), "{not json");
    writeFileSync(join(dir, "video-teardowns", CHANNEL, "planted.json"), JSON.stringify({
      videoId: "fict0000008",
      channelId: CHANNEL,
      title: "Planted",
      transcript: "blue kettle whistles at noon today",
      numbers: { hookWords: 11 },
    }));

    const again = await runVideoCommand({
      ref: VIDEO,
      transcriptPath: file,
      beatsPath: beats,
      from: snap,
      confirm: false,
      json: true,
      fetcher: () => {
        throw new Error("a user file is not fetched");
      },
    });
    assert.equal(again.status, 0, again.stderr);
    const second = JSON.parse(again.stdout) as VideoTeardown;
    assert.equal(second.medians, undefined);
    assert.equal(readFileSync(oldPath, "utf8"), oldBody);
    assert.equal(again.stdout.includes("blue kettle whistles at noon"), false);
    assert.equal(readFileSync(savedPath, "utf8").includes("blue kettle whistles at noon"), false);

    const shortFetch = await runVideoCommand({
      ref: "fict0000002",
      confirm: false,
      json: false,
      imageFetcher: null,
      readTranscript: async () => ({ kind: "segments", segments: [{ startSeconds: 0, text: "too short to count" }] }),
    });
    assert.match(shortFetch.stdout, /Not measured: no narration\./);
    assert.match(shortFetch.stderr, /Give a transcript file: unbox video <id> --transcript file\.srt/);
    assert.equal(shortFetch.stdout.includes("too short"), false);
    assert.equal(existsSync(join(dir, "video-teardowns", CHANNEL, "fict0000002.json")), false);
  });
});

test("the video command reads a fictional fixture and does not call YouTube", async () => {
  await withCache(async (dir) => {
    const snapshot: ChannelSnapshot = {
      channel: { id: CHANNEL, title: "Fictional channel" },
      source: "file",
      fetchedAt: "2026-06-01T00:00:00.000Z",
      videos: [{ id: VIDEO, title: TITLE, durationSeconds: 120, transcriptSegments: SEGMENTS, transcript: TRANSCRIPT }],
    };
    const snap = join(dir, "snapshot.json");
    const beats = join(dir, "beats.json");
    writeFileSync(snap, JSON.stringify(snapshot));
    writeFileSync(beats, JSON.stringify(BEATS));
    const block = join(dir, "block-live.mjs");
    writeFileSync(block, "globalThis.fetch = async () => { throw new Error('live fetch blocked in test'); };\n");
    const env = { ...process.env, UNBOX_CACHE_DIR: dir, NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --import ${block}`.trim() };
    for (const [index, hookWords] of [10, 12, 14, 16, 18].entries()) {
      const id = `fict${String(index + 2).padStart(7, "0")}`;
      const folder = join(dir, "video-teardowns", CHANNEL);
      mkdirSync(folder, { recursive: true });
      writeFileSync(join(folder, `${id}.json`), JSON.stringify({ videoId: id, channelId: CHANNEL, title: `Tape ${index}`, numbers: { hookWords } }));
    }
    const cli = spawnSync(process.execPath, ["src/cli.ts", "video", `https://www.youtube.com/watch?v=${VIDEO}`, "--from", snap, "--beats", beats, "--json"], {
      encoding: "utf8",
      timeout: 15_000,
      env,
    });
    assert.equal(cli.status, 0, cli.stderr);
    const body = JSON.parse(cli.stdout) as VideoTeardown;
    assert.equal(body.hook?.words, 16);
    assert.equal(body.hook?.mainQuestionSeconds, 12);
    assert.equal(body.quotes.find((quote) => quote.role === "hook")?.text, S1);
    assert.equal(body.quotes.some((quote) => quote.text === S3), true);
    assert.equal(body.medians?.hookWords, 14);
    assert.equal(cli.stdout.includes(S3), true);
    const saved = readFileSync(join(dir, "video-teardowns", CHANNEL, `${VIDEO}.json`), "utf8");
    assert.equal(saved.includes("narrator"), false);
    assert.equal(saved.includes("blue kettle whistles at noon"), false);

    const help = spawnSync(process.execPath, ["src/cli.ts", "--help"], { encoding: "utf8" });
    assert.match(help.stdout, /unbox-channel video/);
    const rejected = spawnSync(process.execPath, ["src/cli.ts", "video", "@FictionalHandle"], {
      encoding: "utf8",
      env,
    });
    assert.equal(rejected.status, 2);
    assert.match(rejected.stderr, /channel, not a video/);
    assert.equal(existsSync(join(dir, "video-teardowns", "FictionalHandle")), false);

    const missing = spawnSync(process.execPath, ["src/cli.ts", "video", "fict0000007", "--from", snap], {
      encoding: "utf8",
      env,
    });
    assert.equal(missing.status, 2);
    assert.match(missing.stderr, /not in this snapshot/);

    const pasted = spawnSync(process.execPath, ["src/cli.ts", "video", "--transcript", "-"], {
      encoding: "utf8",
      input: TRANSCRIPT,
      env,
    });
    assert.equal(pasted.status, 0, pasted.stderr);
    assert.match(pasted.stdout, new RegExp(NO_QUOTES.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.equal(pasted.stdout.includes(S1), false);
  });
});

test("a watch-page duration fills a missing snapshot duration and does not replace one", async () => {
  const spoken = Array.from({ length: 30 }, (_, index) => `word${index}`).join(" ");
  const html = `var ytInitialPlayerResponse = ${JSON.stringify({
    videoDetails: { videoId: VIDEO, lengthSeconds: "999", title: "Page title that must not replace the snapshot" },
    captions: { playerCaptionsTracklistRenderer: { captionTracks: [{ languageCode: "en", baseUrl: "https://www.youtube.com/api/timedtext?v=fict0000001" }] } },
  })};`;
  const captions = JSON.stringify({ events: [{ tStartMs: 0, segs: [{ utf8: spoken }] }] });
  const fetcher: PageFetcher = async (url) => {
    const body = url.includes("timedtext") ? captions : html;
    return { ok: true, status: 200, text: async () => body };
  };
  const beats = [{ name: "opening" as const, text: spoken, startWord: 0, startSeconds: 40 }];
  await withCache(async () => {
    const kept = await runVideoCommand({
      ref: VIDEO,
      confirm: false,
      json: true,
      beats,
      cache: false,
      fetcher,
      openBrowser: async () => ({ reason: "browser should not open" }),
      snapshot: {
        channel: { id: CHANNEL, title: "Fictional channel" },
        source: "file",
        fetchedAt: "2026-06-01T00:00:00.000Z",
        videos: [{ id: VIDEO, title: TITLE, durationSeconds: 120 }],
      },
    });
    assert.equal(kept.status, 0, kept.stderr);
    const keptBody = JSON.parse(kept.stdout) as VideoTeardown;
    assert.equal(keptBody.title, TITLE);
    assert.equal(beatOf(keptBody, "opening")?.share, 40 / 120);

    const filled = await runVideoCommand({
      ref: VIDEO,
      confirm: false,
      json: true,
      beats,
      cache: false,
      fetcher,
      openBrowser: async () => ({ reason: "browser should not open" }),
      snapshot: {
        channel: { id: CHANNEL, title: "Fictional channel" },
        source: "file",
        fetchedAt: "2026-06-01T00:00:00.000Z",
        videos: [{ id: VIDEO, title: TITLE }],
      },
    });
    assert.equal(filled.status, 0, filled.stderr);
    const filledBody = JSON.parse(filled.stdout) as VideoTeardown;
    assert.equal(beatOf(filledBody, "opening")?.share, 40 / 999);
  });
});
