// Channels and videos are invented. No real channel, video, title or transcript is used.
// Issue #204. Clock timestamps, plain length ranges, compact day-of-week rows, and a views-drop note.
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildReport } from "../src/report/build.ts";
import { renderHtml } from "../src/report/html.ts";
import { renderBreakdownParts, type BreakdownResult } from "../src/signals/breakdown.ts";
import { median, quantile } from "../src/stats.ts";
import { renderMarkdown, teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const NOW = Date.parse("2026-06-01T00:00:00.000Z");
const DAY = 86_400_000;
const BANNED = /\b(clone|viral|safe|guaranteed|secret|formula|predict|because)\b/i;

const clock = (seconds: number) => {
  const rounded = Math.round(seconds);
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor((rounded % 3600) / 60);
  const secs = String(rounded % 60).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${secs}` : `${minutes}:${secs}`;
};

const video = (id: string, over: Partial<Video> = {}): Video => ({
  id,
  title: `Fictional ${id}`,
  durationSeconds: 600,
  views: 1_000,
  publishedAt: "2026-01-01T00:00:00.000Z",
  ...over,
});

function snap(videos: Video[]): ChannelSnapshot {
  return {
    channel: { id: "UCfictionalPolish0000001", title: "Fictional Polish Bench" },
    source: "file",
    fetchedAt: "2026-06-01T00:00:00.000Z",
    videos,
  };
}

function parts(startSeconds: number): BreakdownResult {
  return {
    channelId: "UCfictionalPolish0000001",
    order: ["fict2040001"],
    selected: 1,
    readable: 1,
    videos: [],
    patternsTried: 1,
    patternsShown: 1,
    keep: [
      {
        id: "hook-line",
        part: "keep",
        text: "The opening asks a question",
        seen: 1,
        of: 1,
        kind: "measured",
        evidence: [{ videoId: "fict2040001", title: "Fictional tape", startSeconds }],
        quotes: [{ role: "hook", text: "Where does the quiet kettle sit", videoId: "fict2040001", startSeconds }],
      },
    ],
    change: [],
    notToCopy: [],
    notMeasured: [],
    longFormTitles: [],
  };
}

test("breakdown timestamps print as a clock, including an hour past 3600 seconds", () => {
  const under = renderBreakdownParts(parts(1178));
  assert.match(under, /fict2040001 at 19:38/);
  assert.doesNotMatch(under, /at 1178s/);
  const hour = renderBreakdownParts(parts(3600));
  assert.match(hour, /fict2040001 at 1:00:00/);
  assert.doesNotMatch(hour, /at 3600s/);
  const short = renderBreakdownParts(parts(4));
  assert.match(short, /fict2040001 at 0:04/);
});

test("the HTML report prints the same clock on a quote link", () => {
  const teardown = teardownChannel(snap([video("fict2040001", { title: "Fictional tape" })]), { now: NOW });
  const html = renderHtml(
    buildReport(teardown, {
      transcriptBreakdown: true,
      keep: [{ id: "hook-line", text: "The opening asks a question", count: [1, 1], kind: "measured", evidence: [] }],
    }),
    {
      nextVideoIdeas: {
        ideas: { ideas: [] },
        breakdown: parts(1178),
      },
    },
  );
  assert.match(html, /at 19:38/);
  assert.doesNotMatch(html, /at 1178s/);
  assert.match(html, /t=1178s/);
});

test("length uses a plain range instead of percentile names", () => {
  const durations = [480, 600, 720, 840, 958, 1020, 1100, 1163, 1200, 1500, 1800, 2400];
  const videos = durations.map((durationSeconds, index) =>
    video(`fictlen${String(index).padStart(4, "0")}`, { durationSeconds, publishedAt: new Date(NOW - (40 + index) * DAY).toISOString() }),
  );
  const teardown = teardownChannel(snap(videos), { now: NOW });
  const markdown = renderMarkdown(teardown);
  const q25 = quantile(durations, 0.25)!;
  const q75 = quantile(durations, 0.75)!;
  assert.match(markdown, new RegExp(`most are between ${clock(q25)} and ${clock(q75)}`));
  assert.doesNotMatch(markdown, /25th percentile|75th percentile/);
  assert.match(markdown, new RegExp(`median ${clock(median(durations)!)}`));
  const html = renderHtml(buildReport(teardown), { lang: "vi", markdown });
  assert.match(html, new RegExp(`Phần lớn nằm giữa ${clock(q25)} và ${clock(q75)}`));
  assert.doesNotMatch(html, /Khoảng một phần tư số video ngắn hơn/);
});

test("quiet: a channel with no known length does not invent a length range", () => {
  const markdown = renderMarkdown(teardownChannel(snap([video("fict2040099", { durationSeconds: undefined })]), { now: NOW }));
  assert.doesNotMatch(markdown, /most are between/);
  assert.match(markdown, /Not measured: no long-form video has a known length/);
});

test("the quarterly day-of-week cell stays compact and does not repeat title lists", () => {
  const videos = Array.from({ length: 12 }, (_, index) =>
    video(`fictcad${String(index).padStart(4, "0")}`, {
      title: `Fictional cadence tape ${index + 1}`,
      publishedAt: new Date(Date.parse("2024-03-02T00:00:00.000Z") + index * 7 * DAY).toISOString(),
      views: 2_000 + index,
    }),
  );
  const markdown = renderMarkdown(teardownChannel(snap(videos), { now: Date.parse("2024-12-31T00:00:00.000Z") }));
  const table = markdown.slice(markdown.indexOf("| Quarter |"));
  assert.match(table, /Saturday, seen in \d+ of \d+ videos/);
  assert.doesNotMatch(table, /Evidence:/);
  assert.equal(table.includes("Fictional cadence tape"), false);
  assert.match(markdown, /Day of week, UTC: Saturday, seen in 12 of 12 videos/);
});

function dropChannel(newestAgeDays: number, newestViews: number[]): ChannelSnapshot {
  const older = Array.from({ length: 8 }, (_, index) =>
    video(`fictold${String(index).padStart(4, "0")}`, {
      title: `Fictional older hit ${index + 1}`,
      views: 1_000_000 - index * 10_000,
      publishedAt: new Date(NOW - (200 + index) * DAY).toISOString(),
    }),
  );
  const newest = newestViews.map((views, index) =>
    video(`fictnew${String(index).padStart(4, "0")}`, {
      title: `Fictional newest tape ${index + 1}`,
      views,
      publishedAt: new Date(NOW - (newestAgeDays + index) * DAY).toISOString(),
    }),
  );
  return snap([...newest, ...older]);
}

test("a marked views drop is one factual note when newest videos are older than 28 days", () => {
  const teardown = teardownChannel(dropChannel(40, [4_500, 12_000, 20_000, 40_000, 82_000]), { now: NOW });
  const markdown = renderMarkdown(teardown);
  assert.match(markdown, /The 5 newest videos have 4,500 to 82,000 views\. The most viewed video has 1,000,000 views\./);
  assert.doesNotMatch(markdown, /still early/);
  assert.doesNotMatch(markdown, BANNED);
  const html = renderHtml(buildReport(teardown), { lang: "vi", markdown });
  assert.match(html, /5 video mới nhất có từ 4,500 đến 82,000 lượt xem\. Video nhiều lượt xem nhất có 1,000,000 lượt xem\./);
  assert.doesNotMatch(html, /còn sớm/);
});

test("newest videos under 28 days are marked early on the views-drop note", () => {
  const markdown = renderMarkdown(teardownChannel(dropChannel(10, [4_500, 12_000, 20_000, 40_000, 82_000]), { now: NOW }));
  assert.match(markdown, /The 5 newest videos have 4,500 to 82,000 views\. The most viewed video has 1,000,000 views\./);
  assert.match(markdown, /Videos under 28 days old are marked early\./);
  const html = renderHtml(buildReport(teardownChannel(dropChannel(10, [4_500, 12_000, 20_000, 40_000, 82_000]), { now: NOW })), { lang: "vi" });
  assert.match(html, /Video chưa đủ 28 ngày được ghi là còn sớm\./);
});

test("quiet: newest views close to the top hit do not print a views-drop note", () => {
  const markdown = renderMarkdown(teardownChannel(dropChannel(40, [800_000, 820_000, 850_000, 900_000, 950_000]), { now: NOW }));
  assert.doesNotMatch(markdown, /newest videos have/);
  assert.doesNotMatch(markdown, /marked early/);
});

test("quiet: fewer than 3 newest videos with views do not print a views-drop note", () => {
  const markdown = renderMarkdown(
    teardownChannel(
      snap([
        video("fictnew0001", { views: 100, publishedAt: new Date(NOW - 40 * DAY).toISOString() }),
        video("fictnew0002", { views: 200, publishedAt: new Date(NOW - 50 * DAY).toISOString() }),
      ]),
      { now: NOW },
    ),
  );
  assert.doesNotMatch(markdown, /newest videos have/);
});
