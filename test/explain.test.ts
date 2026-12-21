// Channels and videos are invented. No real channel or video is named.
// Issue #14: every signal has an explain entry, and `explain` prints it.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { REPORT, THUMBNAILS, TITLE_FRAMES, TOPICS } from "../src/config.ts";
import { EXPLAIN } from "../src/explain.ts";

/** Signals the teardown and the report compute today. A new signal fails this list until it has an entry. */
const SIGNALS = ["usual-level", "top-vs-rest", "comment-themes", "length", "cadence", "inflection", "report", "channel-dna", "hook-comparison", "script-structure", "topic-groups", "title-forms", "thumbnails", "several-channels", "opportunity-gaps", "snapshot-diff", "breakdown-selection", "breakdown", "video-teardown", "diff", "visual-style", "next-video-ideas", "next-video-blueprint", "channel-blueprint", "mine"] as const;

const run = (args: string[]) => spawnSync(process.execPath, ["src/cli.ts", ...args], { encoding: "utf8" });

const block = (id: (typeof SIGNALS)[number]) => `${id}\n${EXPLAIN[id]}`;

test("every signal has an explain entry", () => {
  assert.deepEqual([...Object.keys(EXPLAIN)].sort(), [...SIGNALS].sort());
  for (const id of SIGNALS) {
    assert.equal(typeof EXPLAIN[id], "string", id);
    assert.ok(EXPLAIN[id].trim().length > 0, id);
  }
});

test("explain prints every signal, one signal, and rejects an unknown signal", () => {
  const all = run(["explain"]);
  assert.equal(all.status, 0, all.stderr);
  assert.equal(all.stdout, SIGNALS.map(block).join("\n\n") + "\n");

  const one = run(["explain", "length"]);
  assert.equal(one.status, 0, one.stderr);
  assert.equal(one.stdout, block("length") + "\n");
  assert.doesNotMatch(one.stdout, /usual-level/);

  const bad = run(["explain", "not-a-signal"]);
  assert.equal(bad.status, 2);
  assert.equal(bad.stdout, "");
  assert.match(bad.stderr, /No signal "not-a-signal"/);
  for (const id of SIGNALS) assert.match(bad.stderr, new RegExp(id));

  const help = run(["--help"]);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /explain \[signal\]/);
});

test("decision thresholds that were written inline now live in config and are printed", () => {
  assert.equal(REPORT.cadenceDailyMax, 1.5);
  assert.equal(REPORT.cadenceFewPerWeekMax, 3.5);
  assert.equal(REPORT.cadenceWeeklyMin, 6);
  assert.equal(REPORT.cadenceWeeklyMax, 8);
  assert.equal(REPORT.cadenceBiweeklyMin, 12);
  assert.equal(REPORT.cadenceBiweeklyMax, 16);
  assert.equal(REPORT.cadenceMonthlyMin, 27);
  assert.equal(REPORT.cadenceMonthlyMax, 33);
  assert.equal(REPORT.weekdayShare, 0.5);
  assert.equal(REPORT.usualLevelNewest, 10);
  assert.equal(REPORT.maxLines, 3);
  assert.equal(REPORT.datedShareForAxis, 0.8);
  assert.equal(REPORT.logScaleRatio, 10);

  assert.equal(TITLE_FRAMES.shortWords, 6);
  assert.equal(TITLE_FRAMES.longWords, 11);
  assert.equal(TITLE_FRAMES.minSeen, 2);
  assert.equal(TITLE_FRAMES.englishStopwordShare, 0.15);
  assert.equal(TITLE_FRAMES.englishTitleShare, 0.5);
  assert.equal(TITLE_FRAMES.capsMinLetters, 3);
  assert.equal(TITLE_FRAMES.properNounMinTitles, 2);
  assert.equal(TITLE_FRAMES.ingMinLetters, 5);
  assert.equal(TITLE_FRAMES.frameMinTokens, 3);
  assert.equal(TITLE_FRAMES.titleCaseWordLetters, 4);
  assert.equal(TITLE_FRAMES.titleCaseMinWords, 2);

  assert.equal(THUMBNAILS.brightnessMargin, 0.1);
  assert.equal(THUMBNAILS.contrastQuantile, 0.75);
  assert.equal(THUMBNAILS.hueMinCount, 3);
  assert.equal(THUMBNAILS.textClusterGap, 100);
  assert.equal(THUMBNAILS.textRegionMinBlocks, 3);
  assert.equal(THUMBNAILS.textBlockSize, 8);

  assert.equal(TOPICS.minKeywordLetters, 3);

  assert.match(EXPLAIN.report, /1\.5/);
  assert.match(EXPLAIN.report, /3\.5/);
  assert.match(EXPLAIN.report, new RegExp(String(REPORT.usualLevelNewest)));
  assert.match(EXPLAIN["title-forms"], new RegExp(`${TITLE_FRAMES.shortWords} or fewer`));
  assert.match(EXPLAIN["title-forms"], new RegExp(String(TITLE_FRAMES.longWords)));
  assert.match(EXPLAIN["title-forms"], /15%/);
  assert.match(EXPLAIN.thumbnails, new RegExp(String(THUMBNAILS.brightnessMargin)));
  assert.match(EXPLAIN.thumbnails, /75th percentile/);
  assert.match(EXPLAIN.thumbnails, new RegExp(`at least ${THUMBNAILS.hueMinCount}`));
  assert.match(EXPLAIN["topic-groups"], new RegExp(`shorter than ${TOPICS.minKeywordLetters} letters`));
});
