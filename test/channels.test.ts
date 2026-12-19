// Channels and videos are invented. No real channel or video is named.
// Issue #9: several channels side by side. One column per channel, summary "seen in N of M channels".
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { compareChannels, renderChannelsMarkdown } from "../src/channels.ts";
import { CHANNELS } from "../src/config.ts";
import { EXPLAIN } from "../src/explain.ts";
import { renderMarkdown, teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const NOW = Date.parse("2026-12-01T00:00:00Z");
const CLI_ENV = { ...process.env, UNBOX_CACHE_DIR: mkdtempSync(join(tmpdir(), "unbox-channels-")) };
const run = (args: string[]) => spawnSync(process.execPath, ["src/cli.ts", ...args], { encoding: "utf8", env: CLI_ENV });

const video = (id: string, title: string, over: Partial<Video> = {}): Video => ({
  id,
  title,
  durationSeconds: 600,
  views: 1000,
  publishedAt: "2026-10-01T00:00:00.000Z",
  ...over,
});

const snap = (id: string, title: string, videos: Video[]): ChannelSnapshot => ({
  channel: { id, title },
  source: "file",
  fetchedAt: new Date(NOW).toISOString(),
  videos,
});

const north = snap("UCfictionalNorthPier0001", "North Pier (fictional)", [
  video("north0001", "Why does the lamp flicker?"),
  video("north0002", "How does the bell ring?"),
  video("north0003", "What moves the tide?"),
  video("north0004", "Where is the old pier?"),
]);
const south = snap("UCfictionalSouthPier0001", "South Pier (fictional)", [
  video("south0001", "Why does the lamp flicker?"),
  video("south0002", "How does the bell ring?"),
  video("south0003", "A short note (old)"),
  video("south0004", "Another short note (new)"),
]);
const shortsOnly = snap("UCfictionalShortsOnly001", "Shorts Only (fictional)", [
  video("short0001", "Why so short?", { durationSeconds: 30 }),
]);
const east = snap("UCfictionalEastPier00001", "East Pier (fictional)", [
  video("east0001", "Lamp notes from the bench"),
  video("east0002", "Field notes from the shed"),
  video("east0003", "A quiet hour on the pier"),
  video("east0004", "The last crate on the dock"),
]);

const tear = (s: ChannelSnapshot) => teardownChannel(s, { now: NOW });

test("a title trait that passes on two channels is a column per channel with a summary row", () => {
  const a = tear(north);
  const b = tear(south);
  assert.ok(a.titleForms.traits.some((t) => t.id === "question"));
  assert.ok(b.titleForms.traits.some((t) => t.id === "question"));
  assert.equal(a.titleForms.traits.some((t) => t.id === "brackets"), false);
  assert.ok(b.titleForms.traits.some((t) => t.id === "brackets"), "brackets pass on one channel, so the quiet case is real");

  const side = compareChannels([a, b]);
  const question = side.patterns.find((p) => p.id === "title:question");
  assert.ok(question);
  assert.equal(question.seen, 2);
  assert.equal(question.of, 2);
  assert.equal(question.summary, "seen in 2 of 2 channels");
  assert.deepEqual(
    question.columns.map((c) => c.channelId),
    [a.channel.id, b.channel.id],
  );
  assert.equal(question.columns[0]!.passes, true);
  assert.equal(question.columns[1]!.passes, true);
  assert.equal(question.columns[0]!.text, `${a.titleForms.traits.find((t) => t.id === "question")!.seen} of ${a.titleForms.titles}`);
  assert.equal(question.columns[1]!.text, `${b.titleForms.traits.find((t) => t.id === "question")!.seen} of ${b.titleForms.titles}`);
  assert.equal(
    side.patterns.some((p) => p.id === "title:brackets"),
    false,
    "a pattern that passes in only one channel stays off the summary",
  );
  assert.ok(side.patterns.every((p) => p.seen >= CHANNELS.minShared && p.of === 2));

  const md = renderChannelsMarkdown(side);
  assert.match(md, /^# Channels side by side\n/);
  assert.match(md, /\| Pattern \| \[North Pier \(fictional\)\]\(https:\/\/www\.youtube\.com\/channel\/UCfictionalNorthPier0001\) \| \[South Pier \(fictional\)\]\(https:\/\/www\.youtube\.com\/channel\/UCfictionalSouthPier0001\) \|/);
  assert.match(md, /\| Question \| 4 of 4 \| 2 of 4 \|/);
  assert.match(md, /\| seen in 2 of 2 channels \| \| \|/);
  const sideBySide = md.split(/^# Channel teardown:/m)[0] ?? "";
  assert.doesNotMatch(sideBySide, /Contains brackets/);
  assert.ok(md.includes(renderMarkdown(a).trimEnd()));
  assert.ok(md.includes(renderMarkdown(b).trimEnd()));
  assert.doesNotMatch(md, /viral|clone|guaranteed|formula|secret|leaderboard/i);
  assert.deepEqual(compareChannels([a, b]), side);
});

test("a channel where the part is not measured does not count, and one channel stays as it is", () => {
  const a = tear(north);
  const b = tear(south);
  const c = tear(shortsOnly);
  assert.equal(c.titleForms.measured, false);

  const side = compareChannels([a, b, c]);
  const question = side.patterns.find((p) => p.id === "title:question");
  assert.ok(question);
  assert.equal(question.summary, "seen in 2 of 3 channels");
  assert.equal(question.columns[2]!.text, "Not measured");
  assert.equal(question.columns[2]!.passes, false);
  assert.equal(question.seen, 2);
  assert.match(renderChannelsMarkdown(side), /\| seen in 2 of 3 channels \| \| \| \|/);

  const missed = tear(east);
  assert.equal(missed.titleForms.traits.some((t) => t.id === "question"), false);
  const counted = compareChannels([a, b, missed]).patterns.find((p) => p.id === "title:question");
  assert.ok(counted);
  assert.equal(counted.columns[2]!.text, `0 of ${missed.titleForms.titles}`);
  assert.equal(counted.columns[2]!.passes, false);
  assert.equal(counted.summary, "seen in 2 of 3 channels");

  const twin = tear({ ...north, channel: { id: "UCfictionalNorthPier0002", title: north.channel.title } });
  const sameName = renderChannelsMarkdown(compareChannels([a, twin]));
  assert.match(sameName, /\| \[North Pier \(fictional\)\]\(https:\/\/www\.youtube\.com\/channel\/UCfictionalNorthPier0001\) \| \[North Pier \(fictional\)\]\(https:\/\/www\.youtube\.com\/channel\/UCfictionalNorthPier0002\) \|/);
  assert.equal(sameName.replaceAll(/https:\/\/www\.youtube\.com\/channel\/UC[\w-]+/g, "").includes("UCfictionalNorthPier0001"), false);

  const quiet = compareChannels([a, c]);
  assert.deepEqual(quiet.patterns, []);
  assert.match(renderChannelsMarkdown(quiet), /No pattern is seen in 2 or more of these channels\./);
  assert.doesNotMatch(renderChannelsMarkdown(quiet), /seen in 1 of 2 channels/);

  assert.deepEqual(compareChannels([a]).patterns, []);
  const one = renderMarkdown(a);
  assert.doesNotMatch(one, /# Channels side by side/);
  assert.doesNotMatch(one, /seen in \d+ of \d+ channels/);
});

test("the same title frame on two channels is one pattern, and a frame on only one stays quiet", () => {
  const DAY = 86_400_000;
  const objects = ["crystal", "valve", "speaker", "tuner", "dial", "antenna", "battery", "coil", "knob", "cabinet"];
  const suffix = ["ware", "set", "kit", "box", "case", "deck"];
  const unique = (j: number) => `${objects[j % 10]}${suffix[Math.floor(j / 10)]}`;
  const framed = (id: string, title: string, prefix: string): ChannelSnapshot => ({
    channel: { id, title },
    source: "youtube-data-api",
    fetchedAt: new Date(NOW).toISOString(),
    videos: Array.from({ length: 12 }, (_, i): Video => {
      const j = 11 - i;
      return {
        id: `${prefix}${String(j).padStart(4, "0")}`,
        title: j < 3 ? `The ${1950 + j} radio nobody wanted` : `Fixing the ${unique(j)} radio`,
        durationSeconds: 700,
        views: 5000,
        publishedAt: new Date(NOW - (40 + 7 * i) * DAY).toISOString(),
      };
    }),
  });
  const varied: ChannelSnapshot = {
    channel: { id: "UCfictionalVariedTitles01", title: "Varied Titles (fictional)" },
    source: "youtube-data-api",
    fetchedAt: new Date(NOW).toISOString(),
    videos: Array.from({ length: 12 }, (_, i): Video => ({
      id: `varied${String(i).padStart(4, "0")}`,
      title: `Amber ${objects[i % 10]} notes from the bench ${i}`,
      durationSeconds: 700,
      views: 5000,
      publishedAt: new Date(NOW - (40 + 7 * i) * DAY).toISOString(),
    })),
  };
  const a = tear(framed("UCfictionalFrameNorth001", "Frame North (fictional)", "fn"));
  const b = tear(framed("UCfictionalFrameSouth001", "Frame South (fictional)", "fs"));
  const frame = a.titleForms.frames.find((f) => f.pattern === "[-ing word] the […]");
  assert.ok(frame, JSON.stringify(a.titleForms.frames.map((f) => f.pattern)));
  assert.ok(b.titleForms.frames.some((f) => f.pattern === frame.pattern));

  const shared = compareChannels([a, b]).patterns.find((p) => p.id === `frame:${frame.pattern}`);
  assert.ok(shared);
  assert.equal(shared.summary, "seen in 2 of 2 channels");
  assert.equal(shared.columns[0]!.text, `${frame.titles.length} of ${a.titleForms.titles}`);
  assert.equal(shared.label, `Title frame "${frame.pattern}"`);

  const alone = compareChannels([a, tear(varied)]);
  assert.equal(
    alone.patterns.some((p) => p.kind === "frame"),
    false,
    "a frame that passes on only one channel is not a shared pattern",
  );
});

test("the CLI prints Markdown and JSON for two fictional snapshots and refuses more than the limit", () => {
  const args = ["channel", "--from", "examples/channels/outliers-channel.json", "--from", "examples/channels/flat-channel.json"];
  const md = run(args);
  assert.equal(md.status, 0, md.stderr);
  assert.match(md.stdout, /^# Channels side by side\n/);
  assert.match(md.stdout, /\| Pattern \| /);
  assert.match(md.stdout, /\| seen in \d+ of 2 channels \|/);
  assert.match(md.stdout, /# Channel teardown: \[Volt Bench Repairs \(fictional\)\]\(https:\/\/www\.youtube\.com\/channel\/UCfictionalVoltBench00000\)/);
  assert.match(md.stdout, /# Channel teardown: \[Quiet Orchard Radio \(fictional\)\]\(https:\/\/www\.youtube\.com\/channel\/UCfictionalQuietOrchard00\)/);
  assert.equal(md.stderr.match(/Report: /g)?.length, 3);
  assert.match(md.stderr, /compare-/);

  const json = run([...args, "--json"]);
  assert.equal(json.status, 0, json.stderr);
  const parsed = JSON.parse(json.stdout) as {
    channels: { channel: { title: string } }[];
    patterns: { kind: string; label: string; summary: string; seen: number; of: number; columns: { passes: boolean }[] }[];
  };
  assert.equal(parsed.channels.length, 2);
  assert.equal(parsed.channels[0]!.channel.title, "Volt Bench Repairs (fictional)");
  assert.equal(parsed.channels[1]!.channel.title, "Quiet Orchard Radio (fictional)");
  assert.ok(parsed.patterns.length >= 1);
  for (const p of parsed.patterns) {
    assert.equal(p.of, 2);
    assert.ok(p.seen >= CHANNELS.minShared);
    assert.equal(p.summary, `seen in ${p.seen} of ${p.of} channels`);
    assert.equal(p.columns.length, 2);
    if (p.kind === "top" || p.kind === "inflection") assert.match(p.label, /provisional/);
  }

  const copy = join(CLI_ENV.UNBOX_CACHE_DIR!, "copies", "report.html");
  const html = run([...args, "--html", copy]);
  assert.equal(html.status, 0, html.stderr);
  assert.equal(existsSync(copy), false);
  assert.equal(existsSync(join(CLI_ENV.UNBOX_CACHE_DIR!, "copies", "report-UCfictionalVoltBench00000.html")), true);
  assert.equal(existsSync(join(CLI_ENV.UNBOX_CACHE_DIR!, "copies", "report-UCfictionalQuietOrchard00.html")), true);

  const one = run(["channel", "--from", "examples/channels/fictional-channel.json", "--json"]);
  assert.equal(one.status, 0, one.stderr);
  const single = JSON.parse(one.stdout) as { channel?: { title: string }; patterns?: unknown; mostViewed?: unknown[] };
  assert.equal(single.channel?.title, "Tidepool Atlas (fictional)");
  assert.equal(single.patterns, undefined);
  assert.ok(Array.isArray(single.mostViewed));

  const tooMany = run(["channel", ...Array.from({ length: CHANNELS.maxPerRun + 1 }, () => ["--from", "examples/channels/small-channel.json"]).flat()]);
  assert.equal(tooMany.status, 2);
  assert.match(tooMany.stderr, new RegExp(`Up to ${CHANNELS.maxPerRun} channels per run`));
  assert.equal(tooMany.stdout, "");

  const both = run(["channel", "--from", "examples/channels/small-channel.json", "@fictional"]);
  assert.equal(both.status, 2);
  assert.match(both.stderr, /not both/);

  const help = run(["--help"]);
  assert.match(help.stdout, /--from <snapshot\.json>/);
  assert.match(help.stdout, new RegExp(`${CHANNELS.maxPerRun} channels`));
});

test("the CLI rejects the same channel given twice and still compares channels that share only a title", () => {
  const cache = mkdtempSync(join(tmpdir(), "unbox-dup-"));
  const env = { ...process.env, UNBOX_CACHE_DIR: cache };
  const runIn = (args: string[]) => spawnSync(process.execPath, ["src/cli.ts", ...args], { encoding: "utf8", env });
  const id = "UCfictionalVoltBench00000";

  const twice = runIn(["channel", "--from", "examples/channels/outliers-channel.json", "--from", "examples/channels/outliers-channel.json"]);
  assert.equal(twice.status, 2);
  assert.equal(twice.stdout, "");
  assert.match(twice.stderr, new RegExp(id));
  assert.match(twice.stderr, /same channel/);
  assert.equal(existsSync(join(cache, "reports")), false, "a rejected duplicate writes no report");

  const dir = mkdtempSync(join(tmpdir(), "unbox-same-id-"));
  const copy = join(dir, "volt-again.json");
  writeFileSync(copy, readFileSync("examples/channels/outliers-channel.json"));
  const sameId = runIn(["channel", "--from", "examples/channels/outliers-channel.json", "--from", copy]);
  assert.equal(sameId.status, 2);
  assert.equal(sameId.stdout, "");
  assert.match(sameId.stderr, new RegExp(id));
  assert.equal(existsSync(join(cache, "reports")), false, "a second file for the same channel id writes no report");

  const title = "Pier Radio (fictional)";
  const northPier = snap("UCfictionalPierNorth0001", title, [
    video("piern0001", "Why does the lamp flicker?"),
    video("piern0002", "How does the bell ring?"),
    video("piern0003", "What moves the tide?"),
    video("piern0004", "Where is the old pier?"),
  ]);
  const southPier = snap("UCfictionalPierSouth0001", title, [
    video("piers0001", "Why does the lamp flicker?"),
    video("piers0002", "How does the bell ring?"),
    video("piers0003", "What moves the tide?"),
    video("piers0004", "Where is the old pier?"),
  ]);
  const left = join(dir, "north.json");
  const right = join(dir, "south.json");
  writeFileSync(left, JSON.stringify(northPier));
  writeFileSync(right, JSON.stringify(southPier));
  const compared = runIn(["channel", "--from", left, "--from", right]);
  assert.equal(compared.status, 0, compared.stderr);
  assert.match(compared.stdout, /^# Channels side by side\n/);
  assert.match(compared.stdout, new RegExp(`\\[Pier Radio \\(fictional\\)\\]\\(https://www\\.youtube\\.com/channel/${northPier.channel.id}\\)`));
  assert.match(compared.stdout, new RegExp(`\\[Pier Radio \\(fictional\\)\\]\\(https://www\\.youtube\\.com/channel/${southPier.channel.id}\\)`));
  assert.equal(compared.stdout.replaceAll(/https:\/\/www\.youtube\.com\/channel\/UC[\w-]+/g, "").includes(northPier.channel.id), false);
  assert.match(compared.stdout, /\| seen in \d+ of 2 channels \|/);
});

test("explain states how a pattern is counted across channels", () => {
  assert.match(EXPLAIN["several-channels"], /seen in N of M channels/);
  assert.match(EXPLAIN["several-channels"], new RegExp(String(CHANNELS.maxPerRun)));
  assert.match(EXPLAIN["several-channels"], new RegExp(`at least ${CHANNELS.minShared}`));
  assert.match(EXPLAIN["several-channels"], /same channel given more than once is rejected/);
});
