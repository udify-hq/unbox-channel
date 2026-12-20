// Channels and videos are invented. No real channel or video is named.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join as joinPath } from "node:path";

/** CLI runs write their report to a temporary cache folder, never the developer's. */
const CLI_ENV = { ...process.env, UNBOX_CACHE_DIR: mkdtempSync(joinPath(tmpdir(), "unbox-test-")) };
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { loadSnapshot } from "../src/ingest/files.ts";
import { median, renderMarkdown, SHORTS_MAX_SECONDS, teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const EXAMPLE = "examples/channels/fictional-channel.json";
const video = (i: number, over: Partial<Video> = {}): Video => ({ id: `vid${String(i).padStart(8, "0")}`, title: `Fictional video ${i}`, durationSeconds: 600 + i, views: 1000 * (i + 1), publishedAt: new Date(Date.UTC(2026, 10, 30 - i)).toISOString(), ...over });
const snap = (videos: Video[], notes?: string[]): ChannelSnapshot => ({ channel: { id: "UCfictional0000000000000", title: "Fictional" }, source: "file", videos, ...(notes ? { notes } : {}) });

test("median of odd, even and empty lists", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.equal(median([]), undefined);
});

test("one Short is written in the singular, more in the plural", () => {
  const now = Date.parse("2026-12-01T00:00:00Z");
  const one = renderMarkdown(teardownChannel(snap([video(0), video(1, { durationSeconds: 30 })]), { now }));
  assert.match(one, /1 long-form video \(1 Short is not counted\)/);
  const two = renderMarkdown(teardownChannel(snap([video(0), video(1, { durationSeconds: 30 }), video(2, { durationSeconds: 40 })]), { now }));
  assert.match(two, /1 long-form video \(2 Shorts are not counted\)/);
  const ul = renderMarkdown(teardownChannel(snap(Array.from({ length: 30 }, (_, i) => video(i, { publishedAt: new Date(now - (40 + i) * 86_400_000).toISOString(), ...(i === 3 ? { durationSeconds: 30 } : {}) }))), { now }));
  assert.match(ul, /left out 1 Short, /);
});

test("Shorts are left out and counted; a video with no length is kept", () => {
  const t = teardownChannel(snap([video(0), video(1, { durationSeconds: SHORTS_MAX_SECONDS }), video(2, { durationSeconds: undefined }), video(3, { durationSeconds: SHORTS_MAX_SECONDS + 1 })]));
  assert.equal(t.videos, 3);
  assert.deepEqual(t.excluded, { shorts: 1, unknownLength: 1 });
  assert.ok(!t.newest.some((v) => v.id === "vid00000001"));
});

test("most viewed is sorted by views, ties by id, and newest keeps upload order", () => {
  const t = teardownChannel(snap([video(0, { views: 50 }), video(1, { views: 900 }), video(2, { views: 900 }), video(3, { views: undefined }), video(4, { views: 10 })]), { top: 3 });
  assert.deepEqual(t.mostViewed.map((v) => v.id), ["vid00000001", "vid00000002", "vid00000000"]);
  assert.deepEqual(t.newest.map((v) => v.id), ["vid00000000", "vid00000001", "vid00000002"]);
  assert.ok(t.limits.includes("1 of 5 videos have no public view count."));
});

test("first upload is the oldest long-form video, and a missing date there is not filled from a later one", () => {
  // Newest first. video(2) is the oldest and has no date; video(1) is the earliest dated upload.
  const t = teardownChannel(snap([video(0), video(1), video(2, { publishedAt: undefined })]));
  assert.equal(t.firstUpload, undefined);
  assert.equal(t.dated, 2);
  assert.equal(t.cadence.firstUpload, undefined);
  assert.equal(t.cadence.firstUploadNotMeasured, "Not measured: the oldest long-form video has no exact date (2 of 3 long-form videos have one).");
  assert.ok(t.limits.includes(t.cadence.firstUploadNotMeasured!));
  assert.ok(!t.limits.some((l) => /earliest of those/.test(l)));
  const md = renderMarkdown(t);
  assert.match(md, /^# Channel teardown: Fictional\n\nEarly signal \(3 videos\)\n\nRead from a saved file\. Long-form videos counted: 3 \(left out: 0 Shorts\)\.\nMedian length: /);
  assert.equal(md.includes("UCfictional0000000000000"), false);
  assert.doesNotMatch(md, /Earliest dated upload/);
  assert.doesNotMatch(md, /First upload: 2026-11-29/);
  assert.match(md, /First upload: Not measured: the oldest long-form video has no exact date \(2 of 3 long-form videos have one\)\./);
  assert.match(md, /Channel age: not measured, for the same reason\./);
});

test("an empty channel is reported as not measured, and the reader's notes are kept", () => {
  const t = teardownChannel(snap([], ["The upload history could not be read."]));
  assert.equal(t.videos, 0);
  assert.equal(t.firstUpload, undefined);
  assert.deepEqual(t.limits, ["No long-form videos were found.", "The upload history could not be read."]);
  const md = renderMarkdown(t);
  assert.match(md, /^# Channel teardown: Fictional\n\nRead from a saved file\. Long-form videos counted: 0 \(left out: 0 Shorts\)\.\nMedian length: Not measured\.\n/);
  assert.equal(md.includes("UCfictional0000000000000"), false);
  assert.doesNotMatch(md.slice(0, md.indexOf("## ")), /First upload|Earliest dated upload/);
  assert.match(md, /First upload: Not measured: no long-form videos\./);
  assert.match(md, /Channel age: not measured, for the same reason\./);
  assert.match(md, /Unbox estimate · not YouTube data\./);
});

test("the example channel is fictional and gives the same teardown every run", () => {
  const raw = readFileSync(EXAMPLE, "utf8");
  for (const url of raw.match(/https?:\/\/[^\s"]+/g) ?? []) assert.match(new URL(url).hostname, /\.example$/, url);
  const t = teardownChannel(loadSnapshot(EXAMPLE));
  assert.equal(t.videos, 14);
  assert.equal(t.excluded.shorts, 2);
  assert.equal(t.mostViewed[0]!.title, "The last wooden shipyard on the coast");
  assert.deepEqual(teardownChannel(loadSnapshot(EXAMPLE)), t);
});

test("the CLI reads a snapshot file, prints Markdown or JSON, and exits 2 on bad usage", () => {
  const md = execFileSync(process.execPath, ["src/cli.ts", "channel", "--from", EXAMPLE], { encoding: "utf8", env: CLI_ENV });
  assert.match(md, /^# Channel teardown: \[Tidepool Atlas \(fictional\) \(@fictional-tidepool\)\]\(https:\/\/www\.youtube\.com\/@fictional-tidepool\)/);
  assert.equal(md.includes("UCfictionalTidepool000000"), false);
  const json = JSON.parse(execFileSync(process.execPath, ["src/cli.ts", "channel", "--from", EXAMPLE, "--json", "--top", "2"], { encoding: "utf8", env: CLI_ENV }));
  assert.equal(json.mostViewed.length, 2);
  assert.throws(() => execFileSync(process.execPath, ["src/cli.ts", "not a channel"], { stdio: "pipe" }), (e: { status: number }) => e.status === 2);
  for (const bad of ["abc", "0", "-1", "2.5", ""])
    assert.throws(() => execFileSync(process.execPath, ["src/cli.ts", "channel", "--from", EXAMPLE, `--top=${bad}`], { stdio: "pipe" }), (e: { status: number; stderr: Buffer }) => e.status === 2 && /--top needs a whole number/.test(e.stderr.toString()), bad);
  assert.match(execFileSync(process.execPath, ["src/cli.ts", "--help"], { encoding: "utf8" }), /--top <n>/);
});

test("the teardown shows views relative to the usual level, sorted, labelled at 3.0× (provisional), with its limits", () => {
  const DAY = 86_400_000;
  const now = Date.parse("2026-12-01T00:00:00Z");
  const videos = Array.from({ length: 30 }, (_, i) => video(i, { views: i === 12 ? 90_000 : 9_000, publishedAt: new Date(now - (40 + 7 * i) * DAY).toISOString() }));
  const t = teardownChannel({ ...snap(videos), source: "public-pages" }, { now, top: 3 });
  assert.equal(t.usualLevel.measured, true);
  assert.equal(t.usualLevel.videos[0]!.id, "vid00000012");
  const md = renderMarkdown(t);
  assert.match(md, /## Views relative to the channel's usual level\n\nUnbox estimate · not YouTube data\. Usual level: median views of up to 10 videos before and 10 after, by upload order\. 20 of 30 long-form videos measured\./);
  assert.match(md, /\| Fictional video 12 \| 90,000 \| 9,000 \| 10\.0× \| outperformer \(provisional\) \| /);
  assert.equal(md.split("\n").filter((l) => /^\|.*×/.test(l)).length, 3, "--top rows");
  assert.doesNotMatch(md, /viral|outlier/i);
  assert.ok(t.limits.includes("Views relative to the usual level: left out 10 too close to the start or end of the history."));
  assert.ok(t.limits.some((l) => /rounded by YouTube/.test(l)));
  assert.ok(t.limits.some((l) => /Livestreams and premieres/.test(l)));
});

test("without a reference time the usual level is not measured, and the function never reads the clock", () => {
  const t = teardownChannel(snap([video(0)]));
  assert.equal(t.usualLevel.measured, false);
  assert.match(renderMarkdown(t), /no reference time was given/);
  assert.equal(t.inflection.found, false);
  assert.match(t.inflection.notMeasured ?? "", /no reference time/);
  assert.doesNotMatch(renderMarkdown(t), /No clear inflection: no reference time/);
});
