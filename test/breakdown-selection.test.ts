// Channels and videos are invented. No real channel or video is named.
// Spec: design/specs/2026-12-08-channel-breakdown-selection.md (approved at 1510603). Issue #10.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { BREAKDOWN, SHORTS_MAX_SECONDS } from "../src/config.ts";
import { EXPLAIN } from "../src/explain.ts";
import { Refused, type PageFetcher } from "../src/ingest/pages.ts";
import { sampleVideos } from "../src/sample.ts";
import { applyPageFacts, adjustBreakdown, breakdownCandidates, renderBreakdown, selectBreakdown } from "../src/signals/breakdown-selection.ts";
import { runBreakdownCommand } from "../src/breakdown-run.ts";
import type { BreakdownSelection } from "../src/signals/breakdown-selection.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const NOW = Date.parse("2026-06-01T00:00:00.000Z");
const LONG = 600;
const BANNED = /\b(clone|viral score|viral|safe|guaranteed|secret|formula|what works)\b|makes a video/i;

const video = (id: string, over: Partial<Video> = {}): Video => ({
  id,
  title: `Fictional ${id}`,
  durationSeconds: LONG,
  ...over,
});

const snap = (videos: Video[], over: Partial<ChannelSnapshot> = {}): ChannelSnapshot => ({
  channel: { id: "UCfictional0000000000000", title: "Fictional Bench (fictional)" },
  source: "file",
  videos,
  ...over,
});

const at = (id: string, date: string, views: number, over: Partial<Video> = {}): Video =>
  video(id, { title: over.title ?? `Fictional ${id}`, publishedAt: `${date}T00:00:00.000Z`, views, ...over, title: over.title ?? `Fictional ${id}` });

/** The spec's illustration. Snapshot order is newest first. Reference time is 2026-06-01. */
function illustration(): ChannelSnapshot {
  const rows: { id: string; date: string; views: number; title: string }[] = [
    { id: "fict0000001", date: "2026-05-20", views: 1_000, title: "The first fictional tape" },
    { id: "fict0000002", date: "2026-05-01", views: 90_000, title: "The second fictional tape" },
    { id: "fict0000003", date: "2026-04-01", views: 80_000, title: "The third fictional tape" },
    { id: "fict0000004", date: "2026-03-01", views: 70_000, title: "The fourth fictional tape" },
    { id: "fict0000005", date: "2026-02-01", views: 60_000, title: "The fifth fictional tape" },
    { id: "fict0000006", date: "2026-01-01", views: 50_000, title: "The sixth fictional tape" },
    { id: "fict0000007", date: "2025-08-01", views: 40_000, title: "The seventh fictional tape" },
    { id: "fict0000008", date: "2025-07-01", views: 3_000, title: "The eighth fictional tape" },
    { id: "fict0000009", date: "2025-06-01", views: 2_000, title: "The ninth fictional tape" },
    { id: "fictOld", date: "2024-01-01", views: 100_000, title: "An older fictional tape" },
  ];
  return snap(
    rows.map((row) =>
      video(row.id, {
        title: row.title,
        views: row.views,
        publishedAt: `${row.date}T00:00:00.000Z`,
        description: `Fictional description for ${row.id} that the breakdown must not quote in the printed list.`,
        transcript: `Fictional transcript for ${row.id} that the breakdown must not quote.`,
      }),
    ),
  );
}

const ids = (rows: { videoId: string }[]) => rows.map((row) => row.videoId);

const recording = () => {
  const calls: string[] = [];
  const fetcher: PageFetcher = async (url) => {
    calls.push(url);
    throw new Refused("recording reader");
  };
  return { calls, fetcher };
};

const cli = (args: string[]) => spawnSync(process.execPath, ["src/cli.ts", ...args], { encoding: "utf8" });

test("config holds the two counts and the 365-day window", () => {
  assert.equal(BREAKDOWN.mostViewed, 5);
  assert.equal(BREAKDOWN.newest, 5);
  assert.equal(BREAKDOWN.windowDays, 365);
  assert.equal(BREAKDOWN.dayMs, 86_400_000);
  assert.equal(SHORTS_MAX_SECONDS, 180);
});

test("duplicates: a video in both raw groups is kept once, and the newest group takes the next", () => {
  const selected = selectBreakdown(illustration(), NOW);
  assert.deepEqual(ids(selected.mostViewed), ["fict0000002", "fict0000003", "fict0000004", "fict0000005", "fict0000006"]);
  assert.deepEqual(ids(selected.newest), ["fict0000001", "fict0000007", "fict0000008", "fict0000009", "fictOld"]);
  assert.deepEqual(selected.order, [...ids(selected.mostViewed), ...ids(selected.newest)]);
  assert.equal(new Set(selected.order).size, 10);
  assert.equal(selected.longForm, 10);
  assert.equal(selected.dated, 10);
  assert.deepEqual(selected.leftOut, { shorts: 0, unknownLength: 0 });
  assert.equal(selected.referenceTime, "2026-06-01T00:00:00.000Z");
  assert.equal(selected.windowNotMeasured, undefined);
  assert.equal(selected.windowNote, undefined);
  assert.equal(selected.shortfall, undefined);
  assert.equal(selected.mostViewed[0]?.publishedAt, "2026-05-01T00:00:00.000Z");
  assert.equal(selected.mostViewed[0]?.views, 90_000);
  assert.equal(selected.mostViewed[0]?.title, "The second fictional tape");
});

test("too few videos: three long-form videos stay three, with no padding", () => {
  const snapshot = snap([
    at("fict0000001", "2026-05-20", 1_000, { title: "The first fictional tape" }),
    at("fict0000002", "2026-05-01", 90_000, { title: "The second fictional tape" }),
    at("fict0000003", "2026-04-01", 80_000, { title: "The third fictional tape" }),
  ]);
  const selected = selectBreakdown(snapshot, NOW);
  assert.deepEqual(selected.order, ["fict0000002", "fict0000003", "fict0000001"]);
  assert.deepEqual(ids(selected.newest), []);
  assert.equal(selected.shortfall, "Fewer than 10 long-form videos: 3 on the channel, 3 in this list.");
  assert.equal(selected.windowNotMeasured, undefined);
  const printed = renderBreakdown(selected);
  assert.match(printed, /by public view count/);
  assert.match(printed, /Fewer than 10 long-form videos: 3 on the channel, 3 in this list\./);
});

test("no long-form videos: both groups are empty and Shorts are counted", () => {
  const snapshot = snap([
    video("short000001", { durationSeconds: 20, views: 50, title: "A fictional short" }),
    video("short000002", { durationSeconds: 180, views: 40, title: "Another fictional short" }),
    video("unknown0001", { durationSeconds: undefined, views: 90_000, title: "No known length" }),
  ]);
  const selected = selectBreakdown(snapshot, NOW);
  assert.deepEqual(selected.mostViewed, []);
  assert.deepEqual(selected.newest, []);
  assert.deepEqual(selected.order, []);
  assert.equal(selected.longForm, 0);
  assert.equal(selected.windowNotMeasured, "Not measured: no long-form videos.");
  assert.equal(selected.shortfall, "Fewer than 10 long-form videos: 0 on the channel, 0 in this list.");
  assert.deepEqual(selected.leftOut, { shorts: 2, unknownLength: 1 });
  const printed = renderBreakdown(selected);
  assert.match(printed, /Not measured: no long-form videos\./);
  assert.match(printed, /Left out: 2 Shorts\./);
  assert.match(printed, /Left out: 1 video with no known length\./);
  assert.doesNotMatch(printed, /by public view count/);
  assert.doesNotMatch(printed, /short000001/);
  assert.doesNotMatch(printed, /unknown0001/);
});

test("seven long-form videos with one inside the window list 6", () => {
  const rows = [
    at("fict0000001", "2026-05-01", 10),
    at("fict0000002", "2024-05-01", 20),
    at("fict0000003", "2024-04-01", 30),
    at("fict0000004", "2024-03-01", 40),
    at("fict0000005", "2024-02-01", 50),
    at("fict0000006", "2024-01-02", 60),
    at("fict0000007", "2024-01-01", 70),
  ];
  const selected = selectBreakdown(snap(rows), NOW);
  assert.deepEqual(ids(selected.mostViewed), ["fict0000001"]);
  assert.equal(selected.newest.length, 5);
  assert.equal(selected.order.length, 6);
  assert.equal(selected.shortfall, "Fewer than 10 long-form videos: 7 on the channel, 6 in this list.");
  assert.equal(new Set(selected.order).size, 6);
});

test("no dates: the 12-month group stays empty and no date is invented", () => {
  const dated = illustration();
  const snapshot = snap(dated.videos.map((item) => ({ ...item, publishedAt: undefined })));
  const selected = selectBreakdown(snapshot, NOW);
  assert.deepEqual(selected.mostViewed, []);
  assert.deepEqual(ids(selected.newest), ["fict0000001", "fict0000002", "fict0000003", "fict0000004", "fict0000005"]);
  assert.equal(selected.dated, 0);
  assert.equal(
    selected.windowNotMeasured,
    "Not measured: 0 of 10 long-form videos have an exact date, so the most viewed of the last 12 months were not selected.",
  );
  assert.equal(selected.windowNote, undefined);
  for (const row of [...selected.mostViewed, ...selected.newest]) assert.equal(row.publishedAt, undefined);
  assert.equal(JSON.stringify(selected).includes("2024-01-01"), false);
  const printed = renderBreakdown(selected);
  assert.match(printed, /0 of 10 long-form videos have an exact date/);
  assert.doesNotMatch(printed, /by public view count/);
});

test("a hole is not a date: an undated video between dated ones stays out of the window", () => {
  const snapshot = snap([
    at("fict0000002", "2026-05-01", 90_000),
    video("fict0000008", { views: 500_000, title: "The undated fictional tape" }),
    at("fict0000003", "2026-04-01", 80_000),
  ]);
  const selected = selectBreakdown(snapshot, NOW);
  assert.deepEqual(ids(selected.mostViewed), ["fict0000002", "fict0000003"]);
  assert.equal(selected.newest.find((row) => row.videoId === "fict0000008")?.publishedAt, undefined);
  assert.equal(selected.windowNote?.startsWith("Most viewed in the last 12 months: 2, from 2 long-form videos with an exact date of 3."), true);
});

test("outside the window: the oldest high-view video is not in the 12-month group", () => {
  const selected = selectBreakdown(illustration(), NOW);
  assert.equal(ids(selected.mostViewed).includes("fictOld"), false);
  assert.equal(ids(selected.newest).includes("fictOld"), true);
});

test("no reference time: the 12-month group is not selected and the clock is not read", () => {
  const snapshot = illustration();
  const first = selectBreakdown(snapshot);
  const second = selectBreakdown(snapshot);
  assert.deepEqual(first, second);
  assert.deepEqual(first.mostViewed, []);
  assert.equal(first.windowNotMeasured, "Not measured: no reference time, so the last 12 months has no end.");
  assert.equal(first.windowNote, undefined);
  assert.equal(first.referenceTime, undefined);
  assert.deepEqual(ids(first.newest), ["fict0000001", "fict0000002", "fict0000003", "fict0000004", "fict0000005"]);
  const dated = selectBreakdown(snapshot, NOW);
  assert.notDeepEqual(first.mostViewed, dated.mostViewed);
  assert.equal(dated.newest.length, BREAKDOWN.newest);
  const earlier = selectBreakdown(snapshot, Date.parse("2026-03-01T00:00:00.000Z"));
  assert.deepEqual(ids(earlier.mostViewed), ["fict0000004", "fict0000005", "fict0000006", "fict0000007", "fict0000008"]);
  assert.equal(earlier.newest.length, BREAKDOWN.newest);
  assert.notDeepEqual(ids(earlier.mostViewed), ids(dated.mostViewed));
});

test("fetchedAt is the reference time when now is omitted, and now wins when both are set", () => {
  const snapshot = illustration();
  snapshot.fetchedAt = "2026-06-01T00:00:00.000Z";
  assert.deepEqual(selectBreakdown(snapshot), selectBreakdown(snapshot, NOW));
  snapshot.fetchedAt = "2020-01-01T00:00:00.000Z";
  const selected = selectBreakdown(snapshot, NOW);
  assert.equal(selected.referenceTime, "2026-06-01T00:00:00.000Z");
  assert.deepEqual(ids(selected.mostViewed), ["fict0000002", "fict0000003", "fict0000004", "fict0000005", "fict0000006"]);
});

test("the window is 365 days of 86,400,000 ms and the start instant is inside", () => {
  const end = Date.parse("2024-03-01T00:00:00.000Z");
  assert.equal(new Date(end - 365 * 86_400_000).toISOString(), "2023-03-02T00:00:00.000Z");
  const snapshot = snap([
    at("inside00001", "2023-03-02", 10, { title: "Inside the window" }),
    at("outside0001", "2023-03-01", 100, { title: "One day older" }),
    at("after000001", "2024-03-02", 1_000, { title: "After the reference time" }),
    video("edge0000001", { publishedAt: new Date(end - 365 * 86_400_000).toISOString(), views: 5, title: "Exactly 365 days before" }),
    video("older000001", { publishedAt: new Date(end - 365 * 86_400_000 - 1).toISOString(), views: 4, title: "One millisecond older" }),
  ]);
  const selected = selectBreakdown(snapshot, end);
  assert.deepEqual(ids(selected.mostViewed), ["inside00001", "edge0000001"]);
  assert.equal(ids(selected.mostViewed).includes("outside0001"), false);
  assert.equal(ids(selected.mostViewed).includes("after000001"), false);
  assert.equal(ids(selected.mostViewed).includes("older000001"), false);
});

test("equal view counts sort by video id ascending", () => {
  const snapshot = snap([
    at("fict0000002", "2026-05-01", 10),
    at("fict0000001", "2026-04-01", 10),
    video("fict0000003", { publishedAt: "not-a-date", views: 10 }),
  ]);
  const selected = selectBreakdown(snapshot, NOW);
  assert.deepEqual(ids(selected.mostViewed), ["fict0000001", "fict0000002"]);
  const undated = selected.newest.find((row) => row.videoId === "fict0000003");
  assert.ok(undated);
  assert.equal(undated?.publishedAt, undefined);
});

test("a view count of 0 can rank, and a missing count cannot", () => {
  const snapshot = snap([
    at("fict0000001", "2026-05-01", 0),
    video("fict0000002", { publishedAt: "2026-05-01T00:00:00.000Z", title: "No public count" }),
  ]);
  const selected = selectBreakdown(snapshot, NOW);
  assert.deepEqual(ids(selected.mostViewed), ["fict0000001"]);
  assert.equal(selected.mostViewed[0]?.views, 0);
});

test("a known length of 180 seconds is a Short, and an unknown length is left out", () => {
  const snapshot = snap([
    at("fict0000001", "2026-05-01", 10),
    video("short000001", { durationSeconds: 180, views: 99_000, publishedAt: "2026-05-01T00:00:00.000Z" }),
    video("unknown0001", { durationSeconds: undefined, views: 88_000, publishedAt: "2026-05-01T00:00:00.000Z" }),
  ]);
  const selected = selectBreakdown(snapshot, NOW);
  assert.deepEqual(selected.order, ["fict0000001"]);
  assert.deepEqual(selected.leftOut, { shorts: 1, unknownLength: 1 });
});

test("quiet when the window excludes everyone: no shortfall, newest still holds 5", () => {
  const videos = Array.from({ length: 12 }, (_, index) => at(`fict00000${String(index).padStart(2, "0")}`, "2020-01-01", 1_000 - index));
  const selected = selectBreakdown(snap(videos), NOW);
  assert.deepEqual(selected.mostViewed, []);
  assert.equal(selected.newest.length, 5);
  assert.equal(selected.shortfall, undefined);
  assert.equal(selected.longForm, 12);
  assert.equal(selected.dated, 12);
  assert.equal(
    selected.windowNote,
    "Most viewed in the last 12 months: 0, from 12 long-form videos with an exact date of 12. Videos with no exact date, and videos outside the window, were not added.",
  );
  const printed = renderBreakdown(selected);
  assert.match(printed, /Most viewed in the last 12 months: 0, from 12/);
  assert.doesNotMatch(printed, /by public view count/);
  assert.doesNotMatch(printed, /ratio|outperformer|Unbox estimate/);
});

test("the same snapshot, now and flags give the same JSON", () => {
  const snapshot = illustration();
  const flags = { drop: [4, 10], add: ["https://www.youtube.com/watch?v=fict0000005"], more: 3 };
  assert.deepEqual(selectBreakdown(snapshot, NOW), selectBreakdown(snapshot, NOW));
  assert.deepEqual(adjustBreakdown(selectBreakdown(snapshot, NOW), snapshot, flags, NOW), adjustBreakdown(selectBreakdown(snapshot, NOW), snapshot, flags, NOW));
});

test("selection is not the enrich sample", () => {
  const snapshot = snap([
    video("undated00001", { views: 99_999, title: "Undated and first in the snapshot" }),
    at("dated0000001", "2026-05-01", 11),
    at("dated0000002", "2026-04-01", 12),
    at("dated0000003", "2026-03-01", 13),
    at("dated0000004", "2026-02-01", 14),
    at("dated0000005", "2026-01-01", 15),
  ]);
  const selected = selectBreakdown(snapshot, NOW);
  const sample = sampleVideos(snapshot.videos, { recentVideos: 5, mostViewedVideos: 5 });
  assert.equal(selected.newest[0]?.videoId, "undated00001");
  assert.ok(sample.newest.every((item) => item.id !== "undated00001"));
  assert.notDeepEqual(
    [...ids(selected.mostViewed), ...ids(selected.newest)],
    [...sample.mostViewed.map((item) => item.id), ...sample.newest.map((item) => item.id)],
  );
});

test("--drop 4 removes the fourth printed video and does not mutate the selection", () => {
  const snapshot = illustration();
  const before = selectBreakdown(snapshot, NOW);
  const copy = structuredClone(before);
  const adjusted = adjustBreakdown(before, snapshot, { drop: [4] }, NOW);
  assert.equal(adjusted.ok, true);
  if (!adjusted.ok) return;
  assert.equal(before.order[3], "fict0000005");
  assert.equal(adjusted.selection.order.includes("fict0000005"), false);
  assert.equal(adjusted.selection.order.length, 9);
  assert.deepEqual(before, copy);
});

test("repeated --drop refers to the list before this command's drops", () => {
  const snapshot = illustration();
  const before = selectBreakdown(snapshot, NOW);
  const adjusted = adjustBreakdown(before, snapshot, { drop: [4, 5] }, NOW);
  assert.equal(adjusted.ok, true);
  if (!adjusted.ok) return;
  assert.equal(adjusted.selection.order.includes("fict0000005"), false);
  assert.equal(adjusted.selection.order.includes("fict0000006"), false);
  assert.equal(adjusted.selection.order.includes("fict0000001"), true);
});

test("flags that are not a selection leave the selection unchanged", () => {
  const snapshot = illustration();
  const before = selectBreakdown(snapshot, NOW);
  const copy = structuredClone(before);
  const cases: { drop?: number[]; add?: string[]; more?: number }[] = [
    { drop: [0] },
    { drop: [11] },
    { drop: [4, 4] },
    { add: ["fict0000002"] },
    { add: ["not-a-video"] },
    { add: ["abcdefghijk"] },
    { add: ["@FictionalHandle"] },
    { add: ["https://www.youtube.com/channel/UCfictional0000000000000"] },
    { more: 0 },
    { more: 1.5 },
    { more: -3 },
  ];
  for (const flags of cases) {
    const adjusted = adjustBreakdown(before, snapshot, flags, NOW);
    assert.equal(adjusted.ok, false, JSON.stringify(flags));
    if (!adjusted.ok) assert.match(adjusted.error, /[A-Za-z]/);
    assert.deepEqual(before, copy);
  }
  const withShort = snap([...snapshot.videos, video("short000001", { durationSeconds: 30, views: 10 })]);
  const shortAdd = adjustBreakdown(before, withShort, { add: ["short000001"] }, NOW);
  assert.equal(shortAdd.ok, false);
  if (!shortAdd.ok) assert.match(shortAdd.error, /Short/);
  const withUnknown = snap([...snapshot.videos, video("unknown0001", { durationSeconds: undefined, views: 10 })]);
  const unknownAdd = adjustBreakdown(before, withUnknown, { add: ["unknown0001"] }, NOW);
  assert.equal(unknownAdd.ok, false);
  if (!unknownAdd.ok) assert.match(unknownAdd.error, /no known length/);
});

test("--add appends a watch URL after drops, and the list may grow past 10", () => {
  const extra = video("fict0000011", { views: 10, publishedAt: "2026-05-15T00:00:00.000Z", title: "An extra fictional tape" });
  const snapshot = snap([...illustration().videos, extra]);
  const before = selectBreakdown(snapshot, NOW);
  assert.equal(before.order.length, 10);
  assert.equal(before.order.includes("fict0000011"), false);
  const swapped = adjustBreakdown(before, snapshot, { drop: [4], add: ["https://youtu.be/fict0000005"] }, NOW);
  assert.equal(swapped.ok, true);
  if (!swapped.ok) return;
  assert.equal(swapped.selection.order.at(-1), "fict0000005");
  assert.equal(swapped.selection.order.indexOf("fict0000005"), swapped.selection.order.length - 1);
  assert.equal(swapped.selection.mostViewed.some((row) => row.videoId === "fict0000005"), false);
  const grown = adjustBreakdown(before, snapshot, { add: ["fict0000011"] }, NOW);
  assert.equal(grown.ok, true);
  if (!grown.ok) return;
  assert.equal(grown.selection.order.length, 11);
  assert.equal(grown.selection.order.at(-1), "fict0000011");
  assert.equal(grown.selection.shortfall, undefined);
});

test("--more walks the rest of the window, then the rest of newest, and stops at the channel", () => {
  const snapshot = illustration();
  const before = selectBreakdown(snapshot, NOW);
  const none = adjustBreakdown(before, snapshot, { more: 10 }, NOW);
  assert.equal(none.ok, true);
  if (!none.ok) return;
  assert.deepEqual(none.selection.order, before.order);

  const extra = [
    video("morev000001", { views: 45_000, publishedAt: "2026-01-15T00:00:00.000Z", title: "Next viewed fictional tape" }),
    video("morev000002", { views: 35_000, publishedAt: "2025-09-01T00:00:00.000Z", title: "Second next viewed tape" }),
    video("moren000001", { views: 100, title: "Next newest fictional tape" }),
  ];
  // Snapshot order is newest first, so the undated extra is the newest video.
  const wider = snap([...extra.slice(2), ...illustration().videos, extra[0]!, extra[1]!]);
  const selected = selectBreakdown(wider, NOW);
  const more = adjustBreakdown(selected, wider, { more: 10 }, NOW);
  assert.equal(more.ok, true);
  if (!more.ok) return;
  const added = more.selection.order.slice(selected.order.length);
  assert.deepEqual(added, ["morev000001", "morev000002", "fictOld"]);
  assert.equal(more.selection.order.length, selected.order.length + added.length);
  assert.equal(new Set(more.selection.order).size, more.selection.order.length);
});

test("--more does not put a dropped video back", () => {
  const snapshot = illustration();
  const before = selectBreakdown(snapshot, NOW);
  const extra = snap([
    ...snapshot.videos,
    video("morev000001", { views: 45_000, publishedAt: "2026-01-15T00:00:00.000Z" }),
  ]);
  const selected = selectBreakdown(extra, NOW);
  const adjusted = adjustBreakdown(selected, extra, { drop: [4], more: 1 }, NOW);
  assert.equal(adjusted.ok, true);
  if (!adjusted.ok) return;
  assert.equal(adjusted.selection.order.includes("fict0000005"), false);
  assert.equal(adjusted.selection.order.at(-1), "morev000001");
  assert.equal(before.order[3], "fict0000005");
});

test("wording: fixed lines, sources, no banned words, titles only as identification", () => {
  const printed = renderBreakdown(selectBreakdown(illustration(), NOW));
  assert.match(printed, /Selected for a breakdown\. No claim about why a video was watched\./);
  assert.match(printed, /Livestreams and premieres are not told apart\. A long-form one can be selected\./);
  assert.match(printed, /Most viewed in the last 12 months, by public view count, then the newest\./);
  assert.match(
    printed,
    /Transcripts are read in this order, and only after this list is printed: a file you provide, this machine's cache from the last 7 days, a public caption track, then the transcript panel in Chrome\./,
  );
  assert.match(printed, /1\. 2026-05-01 · 90,000 views · "The second fictional tape" · fict0000002 · most viewed in the last 12 months/);
  assert.match(printed, /fict0000001 · newest/);
  assert.doesNotMatch(printed, BANNED);
  assert.doesNotMatch(printed, /Unbox estimate|provisional|predict|revenue/);
  assert.doesNotMatch(printed, /Fictional description/);
  assert.doesNotMatch(printed, /Fictional transcript/);
  assert.ok(printed.indexOf("fict0000002") < printed.indexOf("Transcripts are read"));
});

test("a recording reader is not called by the selection, the adjustment or the print", async () => {
  const snapshot = illustration();
  const { calls, fetcher } = recording();
  const selected = selectBreakdown(snapshot, NOW);
  const adjusted = adjustBreakdown(selected, snapshot, { drop: [4], more: 10 }, NOW);
  assert.equal(adjusted.ok, true);
  if (!adjusted.ok) return;
  const printed = renderBreakdown(adjusted.selection);
  const run = await runBreakdownCommand({
    files: [],
    refs: [],
    drop: ["4"],
    add: [],
    more: "10",
    confirm: true,
    snapshot,
    now: NOW,
    fetcher,
  });
  assert.equal(calls.length, 0);
  assert.equal(run.stderr, "Paused before reading transcripts. Run the same command without --confirm to read them.\n");
  assert.equal(run.status, 0);
  assert.match(printed, /fict0000002/);
  assert.match(run.stdout, /a file you provide/);
  assert.match(run.stdout, /this machine's cache from the last 7 days/);
  assert.match(run.stdout, /a public caption track/);
  assert.match(run.stdout, /the transcript panel in Chrome/);
  assert.equal(run.stdout.includes("watch?v="), false);
});

test("date candidates are undated long-form videos with a view count, most viewed first", () => {
  const snapshot = snap([
    video("lowviews001", { views: 10 }),
    video("highviews01", { views: 90 }),
    video("sameviews01", { views: 50 }),
    video("sameviews00", { views: 50 }),
    at("dated0000001", "2026-05-01", 1_000),
    video("short000001", { durationSeconds: 20, views: 5_000 }),
    video("unknown0001", { durationSeconds: undefined, views: 9_000 }),
    video("noviews0001", { title: "No views" }),
    at("outside0001", "2020-01-01", 8_000),
  ]);
  assert.deepEqual(breakdownCandidates(snapshot, NOW), ["highviews01", "sameviews00", "sameviews01", "lowviews001"]);
  assert.deepEqual(breakdownCandidates({ ...snapshot, source: "youtube-data-api" }, NOW), []);
  assert.deepEqual(breakdownCandidates(snapshot), []);
  const filled = snap(Array.from({ length: 5 }, (_, index) => at(`dated000000${index}`, "2026-05-01", 10 - index)));
  assert.deepEqual(breakdownCandidates(snap([...filled.videos, video("highviews01", { views: 1 })]), NOW), []);
});

test("a page read for a date does not invent one, and does not overwrite an exact date", () => {
  const snapshot = snap([
    video("undated00001", { views: 10, durationSeconds: undefined }),
    at("dated0000001", "2026-05-01", 10),
  ]);
  const filled = applyPageFacts(snapshot, "undated00001", { publishedAt: "2026-01-02T00:00:00.000Z", durationSeconds: 240 });
  assert.equal(filled.videos[0]?.publishedAt, "2026-01-02T00:00:00.000Z");
  assert.equal(filled.videos[0]?.durationSeconds, 240);
  assert.equal(filled.videos[1]?.publishedAt, "2026-05-01T00:00:00.000Z");
  const kept = applyPageFacts(filled, "dated0000001", { publishedAt: "2020-01-01T00:00:00.000Z", durationSeconds: 999 });
  assert.equal(kept.videos[1]?.publishedAt, "2026-05-01T00:00:00.000Z");
  assert.equal(kept.videos[1]?.durationSeconds, LONG);
  const blank = applyPageFacts(snapshot, "undated00001", { publishedAt: "not-a-date" });
  assert.equal(blank.videos[0]?.publishedAt, undefined);
  assert.equal(snapshot.videos[0]?.publishedAt, undefined);
  assert.equal(snapshot.videos[0]?.durationSeconds, undefined);
});

function watchHtml(id: string, date?: string): string {
  const published = date ? `"publishDate":"${date}"` : "";
  return `<!DOCTYPE html><script>var ytInitialPlayerResponse = {"videoDetails":{"videoId":"${id}","title":"T","lengthSeconds":"600","viewCount":"10","shortDescription":""},"microformat":{"playerMicroformatRenderer":{${published}}}};</script>`;
}

test("no-key dates: name the pages, read with a stop at the first refusal, then print the list", async () => {
  const snapshot = snap([
    at("dated0000001", "2026-05-01", 100, { title: "Already dated" }),
    video("highviews01", { views: 50, title: "Needs a date" }),
    video("lowviews001", { views: 40, title: "Second candidate" }),
    video("third000001", { views: 30, title: "Third candidate" }),
    video("unknown0001", { durationSeconds: undefined, views: 9_000, title: "Unknown length" }),
  ]);
  const calls: string[] = [];
  const seen: string[] = [];
  const fetcher: PageFetcher = async (url) => {
    assert.ok(seen.join("").includes(String(url).slice(-11)), "the page is named before it is read");
    calls.push(String(url));
    if (String(url).includes("lowviews001")) return { ok: false, status: 429, text: async () => "" };
    const id = String(url).match(/v=([\w-]{11})/)?.[1] ?? "";
    return { ok: true, status: 200, text: async () => watchHtml(id, "2026-04-01") };
  };
  const run = await runBreakdownCommand({
    files: [],
    refs: [],
    drop: [],
    add: [],
    confirm: true,
    snapshot,
    now: NOW,
    fetcher,
    write: (text) => seen.push(text),
  });
  assert.deepEqual(
    calls,
    ["https://www.youtube.com/watch?v=highviews01", "https://www.youtube.com/watch?v=lowviews001"],
  );
  assert.equal(calls.some((url) => url.includes("unknown0001")), false);
  assert.equal(calls.some((url) => url.includes("dated0000001")), false);
  assert.equal(run.status, 0);
  assert.match(run.stdout, /Reading exact dates from these public video pages/);
  assert.match(run.stdout, /https:\/\/www\.youtube\.com\/watch\?v=highviews01 "Needs a date"/);
  assert.match(run.stdout, /YouTube stopped answering \(YouTube answered HTTP 429\.\)\. Nothing was retried\./);
  assert.match(run.stdout, /Selected for a breakdown/);
  assert.ok(run.stdout.indexOf("Reading exact dates") < run.stdout.indexOf("Selected for a breakdown"));
  assert.ok(run.stdout.indexOf("Selected for a breakdown") < run.stdout.indexOf("Transcripts are read"));
  assert.match(run.stdout, /highviews01/);
  assert.doesNotMatch(run.stdout, /third000001 · most viewed/);
  const selected = selectBreakdown(applyPageFacts(snapshot, "highviews01", { publishedAt: "2026-04-01T00:00:00.000Z" }), NOW);
  assert.equal(selected.mostViewed.some((row) => row.videoId === "highviews01"), true);
  assert.equal(selected.mostViewed.some((row) => row.videoId === "lowviews001"), false);
});

test("the date walk stops once 5 videos in the window have an exact date", async () => {
  const dated = Array.from({ length: 4 }, (_, index) => at(`dated000000${index}`, "2026-05-01", 100 - index));
  const snapshot = snap([
    ...dated,
    video("first000001", { views: 50, title: "First missing date" }),
    video("second00001", { views: 40, title: "Second missing date" }),
  ]);
  const calls: string[] = [];
  const fetcher: PageFetcher = async (url) => {
    calls.push(String(url));
    const id = String(url).match(/v=([\w-]{11})/)?.[1] ?? "";
    return { ok: true, status: 200, text: async () => watchHtml(id, "2026-03-01") };
  };
  const run = await runBreakdownCommand({
    files: [],
    refs: [],
    drop: [],
    add: [],
    confirm: true,
    snapshot,
    now: NOW,
    fetcher,
  });
  assert.deepEqual(calls, ["https://www.youtube.com/watch?v=first000001"]);
  assert.equal(run.status, 0);
  assert.match(run.stdout, /watch\?v=first000001/);
  assert.match(run.stdout, /watch\?v=second00001/);
  assert.match(run.stdout, /6\. n\/a · 40 views · "Second missing date" · second00001 · newest/);
  assert.ok(run.stdout.indexOf("watch?v=second00001") < run.stdout.indexOf("Selected for a breakdown"));
});

test("a page with no date leaves the video undated and the walk continues", async () => {
  const snapshot = snap([
    video("first000001", { views: 50, title: "No date on the page" }),
    video("second00001", { views: 40, title: "Date on the page" }),
  ]);
  const calls: string[] = [];
  const fetcher: PageFetcher = async (url) => {
    calls.push(String(url));
    const id = String(url).match(/v=([\w-]{11})/)?.[1] ?? "";
    return { ok: true, status: 200, text: async () => watchHtml(id, id === "second00001" ? "2026-03-01" : undefined) };
  };
  const run = await runBreakdownCommand({
    files: [],
    refs: [],
    drop: [],
    add: [],
    confirm: true,
    snapshot,
    now: NOW,
    fetcher,
  });
  assert.equal(calls.length, 2);
  assert.equal(run.status, 0);
  assert.match(run.stdout, /second00001/);
  assert.match(run.stdout, /n\/a · 50 views · "No date on the page" · first000001/);
});

test("a bad flag does not read, and a channel argument is refused", async () => {
  const snapshot = snap([video("highviews01", { views: 50 })]);
  const { calls, fetcher } = recording();
  const badMore = await runBreakdownCommand({
    files: [],
    refs: [],
    drop: [],
    add: [],
    more: "nope",
    confirm: false,
    snapshot,
    now: NOW,
    fetcher,
  });
  assert.equal(badMore.status, 2);
  assert.match(badMore.stderr, /--more needs a whole number of 1 or more/);
  assert.equal(badMore.stdout, "");
  const badDrop = await runBreakdownCommand({
    files: [],
    refs: [],
    drop: ["0"],
    add: [],
    confirm: false,
    snapshot,
    now: NOW,
    fetcher,
  });
  assert.equal(badDrop.status, 2);
  assert.match(badDrop.stderr, /--drop/);
  const missing = await runBreakdownCommand({
    files: [],
    refs: [],
    drop: [],
    add: ["abcdefghijk"],
    confirm: false,
    snapshot,
    now: NOW,
    fetcher,
  });
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /not on this channel's snapshot/);
  const channel = await runBreakdownCommand({
    files: ["examples/channels/outliers-channel.json"],
    refs: ["@FictionalHandle"],
    drop: [],
    add: [],
    confirm: false,
    fetcher,
  });
  assert.equal(channel.status, 2);
  assert.match(channel.stderr, /not both/);
  assert.match(channel.stderr, /Nothing was read/);
  assert.equal(calls.length, 0);
});

test("explain quotes the groups, the duplicate rule, the window and that the function does not read", () => {
  const text = EXPLAIN["breakdown-selection"];
  assert.match(text, new RegExp(`Up to ${BREAKDOWN.mostViewed} most viewed`));
  assert.match(text, new RegExp(`up to ${BREAKDOWN.newest} newest`));
  assert.match(text, /most-viewed group keeps the video/);
  assert.match(text, new RegExp(`${BREAKDOWN.windowDays} days`));
  assert.match(text, /86,400,000/);
  assert.match(text, /no long-form video has an exact date/);
  assert.match(text, /does not read/);
  assert.match(text, /not a threshold waiting on calibration/);
  assert.doesNotMatch(text, BANNED);
  assert.doesNotMatch(text, /Unbox estimate/);
});

test("the breakdown command prints a fictional snapshot", () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-breakdown-"));
  const file = join(dir, "channel.json");
  const snapshot = illustration();
  snapshot.fetchedAt = "2026-06-01T00:00:00.000Z";
  snapshot.notes = ["Every channel, video, title and number in this file is invented for the example."];
  writeFileSync(file, JSON.stringify(snapshot));

  const printed = cli(["breakdown", "--from", file, "--confirm"]);
  assert.equal(printed.status, 0, printed.stderr);
  assert.match(printed.stdout, /Selected for a breakdown/);
  assert.match(printed.stdout, /fict0000002/);
  assert.match(printed.stdout, /Transcripts are read/);
  assert.equal(printed.stdout.includes("Reading exact dates"), false);
  assert.doesNotMatch(printed.stdout, /Fictional transcript/);

  const confirmed = cli(["breakdown", "--from", file, "--confirm"]);
  assert.equal(confirmed.status, 0, confirmed.stderr);
  assert.match(confirmed.stdout, /Transcripts are read/);

  const dropped = cli(["breakdown", "--from", file, "--drop", "4", "--confirm"]);
  assert.equal(dropped.status, 0, dropped.stderr);
  assert.equal(dropped.stdout.includes("fict0000005"), false);

  const bare = cli([]);
  assert.equal(bare.status, 2);
  assert.match(bare.stdout, /unbox-channel channel/);
  assert.doesNotMatch(bare.stdout, /Selected for a breakdown/);

  const help = cli(["--help"]);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /unbox-channel breakdown --from/);

  const live = cli(["breakdown", "@FictionalOne", "@FictionalTwo"]);
  assert.equal(live.status, 2);
  assert.match(live.stderr, /one channel/);
  assert.match(live.stderr, /nothing was read/i);
  assert.equal(live.stdout, "");

  const missingMore = cli(["breakdown", "--from", file, "--more"]);
  assert.equal(missingMore.status, 2);
  assert.match(missingMore.stderr, /--more needs a whole number of 1 or more/);
  assert.equal(missingMore.stdout, "");

  const badMore = cli(["breakdown", "--from", file, "--more", "0"]);
  assert.equal(badMore.status, 2);
  assert.match(badMore.stderr, /--more/);
  assert.equal(badMore.stdout, "");

  const onChannel = cli(["channel", "--from", file, "--drop", "1"]);
  assert.equal(onChannel.status, 2);
  assert.match(onChannel.stderr, /breakdown command/);
});

test("rows keep the spec's fields and a dropped position past the end does not print a list", () => {
  const selected: BreakdownSelection = selectBreakdown(illustration(), NOW);
  assert.deepEqual(Object.keys(selected).sort(), ["dated", "leftOut", "longForm", "mostViewed", "newest", "order", "referenceTime"]);
  const run = cli(["breakdown", "--from", "examples/channels/outliers-channel.json", "--drop", "99"]);
  assert.equal(run.status, 2);
  assert.match(run.stderr, /No video at position 99/);
  assert.match(run.stdout, /# Channel teardown:/);
  assert.doesNotMatch(run.stdout, /Selected for a breakdown/);
});
