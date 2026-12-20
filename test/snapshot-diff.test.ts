// Channels and videos are invented. No real channel or video is named.
// Issue #218: what changed since the last local run.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { cacheGet, setCacheBackend } from "../src/ingest/cache.ts";
import { runBreakdownCommand } from "../src/breakdown-run.ts";
import { EXPLAIN, SIGNALS } from "../src/explain.ts";
import { cacheStorageKey, installMemoryCache } from "../extension/storage-cache.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const NOW = Date.parse("2026-12-01T00:00:00Z");
const DAY = 86_400_000;
const root = fileURLToPath(new URL("..", import.meta.url));

const FIRST_TITLES = [
  "Lamp notes from the bench",
  "Field notes from the shed",
  "A quiet hour on the pier",
  "The last crate on the dock",
  "Amber notes from the bench",
  "Cedar notes from the loft",
  "River notes from the mill",
  "Stone notes from the yard",
  "Paper notes from the desk",
  "Glass notes from the shelf",
  "Cloth notes from the drawer",
  "Wood notes from the stall",
];

function videos(titles: string[], views: number[]): Video[] {
  return titles.map((title, i) => ({
    id: `diff${String(i).padStart(7, "0")}`,
    title,
    durationSeconds: 600,
    views: views[i]!,
    publishedAt: new Date(NOW - (40 + 7 * i) * DAY).toISOString(),
  }));
}

function snapshot(titles: string[], views: number[]): ChannelSnapshot {
  return {
    channel: {
      id: "UCfictionalDiffLamp00001",
      title: "Diff Lamp (fictional)",
      handle: "difflamp",
      url: "https://www.youtube.com/@difflamp",
    },
    source: "file",
    fetchedAt: new Date(NOW).toISOString(),
    videos: videos(titles, views),
  };
}

const firstViews = Array.from({ length: 12 }, () => 1000);
const first = snapshot(FIRST_TITLES, firstViews);

const second = snapshot(FIRST_TITLES, [2500, 1000, 1000, 1000, 2200, 2100, 2000, 1900, 1800, 1000, 1000, 1000]);
second.videos[4] = { ...second.videos[4]!, title: "How does the brass kettle whistle?" };
second.videos[5] = { ...second.videos[5]!, title: "Brass kettle repair notes" };
second.videos[6] = { ...second.videos[6]!, title: "Brass kettle lid notes" };
second.videos.unshift({
  id: "diffnew0001",
  title: "Why does the brass kettle leak?",
  durationSeconds: 600,
  views: 4000,
  publishedAt: new Date(NOW - 10 * DAY).toISOString(),
});

function writeSnap(dir: string, name: string, snap: ChannelSnapshot): string {
  const path = join(dir, name);
  writeFileSync(path, JSON.stringify(snap));
  return path;
}

function run(cache: string, args: string[]) {
  return spawnSync(process.execPath, ["src/cli.ts", ...args], {
    encoding: "utf8",
    env: { ...process.env, UNBOX_CACHE_DIR: cache },
    cwd: root,
  });
}

test("the first channel run saves a snapshot and prints no change section", () => {
  const cache = mkdtempSync(join(tmpdir(), "unbox-diff-first-"));
  const jsonCache = mkdtempSync(join(tmpdir(), "unbox-diff-first-json-"));
  const file = writeSnap(cache, "first.json", first);
  const jsonFile = writeSnap(jsonCache, "first.json", first);
  const markdown = run(cache, ["channel", "--from", file]);
  assert.equal(markdown.status, 0, markdown.stderr);
  assert.doesNotMatch(markdown.stdout, /What changed since/);
  const json = run(jsonCache, ["channel", "--from", jsonFile, "--json"]);
  assert.equal(json.status, 0, json.stderr);
  const parsed = JSON.parse(json.stdout) as { whatChanged?: unknown };
  assert.equal(parsed.whatChanged, undefined);
  const htmlPath = markdown.stderr.split("\n").find((line) => line.startsWith("Report: "))?.slice("Report: ".length);
  assert.ok(htmlPath);
  const html = readFileSync(htmlPath, "utf8");
  assert.doesNotMatch(html, /What changed since/);
  assert.doesNotMatch(html, /Thay đổi từ lần chạy/);
  const saved = JSON.parse(readFileSync(join(cache, "snapshots", "UCfictionalDiffLamp00001.txt"), "utf8")) as {
    version: number;
    medianViews: number;
    videos: unknown[];
  };
  assert.equal(saved.version, 1);
  assert.equal(saved.medianViews, 1000);
  assert.equal(saved.videos.length, 12);
});

test("a later run prints new videos, view gains, the median shift, and pattern changes", () => {
  const cache = mkdtempSync(join(tmpdir(), "unbox-diff-second-"));
  const firstFile = writeSnap(cache, "first.json", first);
  const opened = run(cache, ["channel", "--from", firstFile]);
  assert.equal(opened.status, 0, opened.stderr);
  const saved = JSON.parse(readFileSync(join(cache, "snapshots", "UCfictionalDiffLamp00001.txt"), "utf8")) as { savedAt: string };
  const day = saved.savedAt.slice(0, 10);

  const secondFile = writeSnap(cache, "second.json", second);
  const jsonCache = mkdtempSync(join(tmpdir(), "unbox-diff-second-json-"));
  writeSnap(jsonCache, "first.json", first);
  const jsonSecond = writeSnap(jsonCache, "second.json", second);
  assert.equal(run(jsonCache, ["channel", "--from", join(jsonCache, "first.json")]).status, 0);
  const json = run(jsonCache, ["channel", "--from", jsonSecond, "--json"]);
  assert.equal(json.status, 0, json.stderr);
  const parsed = JSON.parse(json.stdout) as {
    whatChanged?: { previousDate: string; newVideos: { title: string }[]; rising: { title: string; gain: number }[]; median?: { percent: number } };
  };
  assert.equal(parsed.whatChanged?.previousDate, day);
  assert.ok((parsed.whatChanged?.newVideos.length ?? 0) >= 1);
  assert.ok((parsed.whatChanged?.rising.length ?? 0) >= 1);
  assert.ok(parsed.whatChanged?.median !== undefined);

  const markdown = run(cache, ["channel", "--from", secondFile]);
  assert.equal(markdown.status, 0, markdown.stderr);
  assert.match(markdown.stdout, new RegExp(`What changed since ${day}`));
  assert.match(markdown.stdout, /Why does the brass kettle leak\?/);
  assert.match(markdown.stdout, /4,000 views/);
  assert.match(markdown.stdout, /Lamp notes from the bench/);
  assert.match(markdown.stdout, /1,000 to 2,500/);
  assert.match(markdown.stdout, /Median views/);
  assert.match(markdown.stdout, /Question|brass/);
  assert.match(markdown.stdout, /Correlation, not cause/);
  assert.doesNotMatch(markdown.stdout, /UCfictionalDiffLamp00001/);
  assert.doesNotMatch(markdown.stdout, /makes a video|predict/i);

  const htmlPath = markdown.stderr.split("\n").find((line) => line.startsWith("Report: "))?.slice("Report: ".length);
  assert.ok(htmlPath);
  const html = readFileSync(htmlPath, "utf8");
  assert.match(html, /<details class="changed" open>/);
  assert.match(html, new RegExp(`What changed since ${day}`));
  assert.match(html, new RegExp(`Thay đổi từ lần chạy ${day}`));
  assert.match(html, /Không có thay đổi|video mới|Lượt xem đứng giữa|Mẫu/);
});

test("an unchanged later run says only that nothing changed", () => {
  const cache = mkdtempSync(join(tmpdir(), "unbox-diff-same-"));
  const file = writeSnap(cache, "first.json", first);
  assert.equal(run(cache, ["channel", "--from", file]).status, 0);
  const again = run(cache, ["channel", "--from", file]);
  assert.equal(again.status, 0, again.stderr);
  assert.match(again.stdout, /No changes since \d{4}-\d{2}-\d{2}\./);
  assert.doesNotMatch(again.stdout, /New videos/);
  const htmlPath = again.stderr.split("\n").find((line) => line.startsWith("Report: "))?.slice("Report: ".length);
  assert.ok(htmlPath);
  const html = readFileSync(htmlPath, "utf8");
  assert.match(html, /No changes since \d{4}-\d{2}-\d{2}\./);
  assert.match(html, /Không có thay đổi từ lần chạy \d{4}-\d{2}-\d{2}\./);
});

test("MCP teardown_channel returns the same diff as channel --json", async () => {
  const cache = mkdtempSync(join(tmpdir(), "unbox-diff-mcp-"));
  const cliCache = mkdtempSync(join(tmpdir(), "unbox-diff-mcp-cli-"));
  const firstFile = writeSnap(cache, "first.json", first);
  const secondFile = writeSnap(cache, "second.json", second);
  writeSnap(cliCache, "first.json", first);
  writeSnap(cliCache, "second.json", second);
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) if (value !== undefined) env[key] = value;
  env.UNBOX_CACHE_DIR = cache;
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [join(root, "src", "cli.ts"), "mcp"],
    env,
    cwd: root,
  });
  const client = new Client({ name: "snapshot-diff-test", version: "0" });
  await client.connect(transport);
  try {
    await client.callTool({ name: "teardown_channel", arguments: { from: [firstFile] } });
    const later = await client.callTool({ name: "teardown_channel", arguments: { from: [secondFile] } });
    assert.ok("content" in later && Array.isArray(later.content));
    const block = later.content[0];
    assert.ok(block && block.type === "text" && "text" in block);
    const cliFirst = spawnSync(process.execPath, ["src/cli.ts", "channel", "--from", join(cliCache, "first.json"), "--json"], {
      encoding: "utf8",
      env: { ...process.env, UNBOX_CACHE_DIR: cliCache },
      cwd: root,
    });
    assert.equal(cliFirst.status, 0, cliFirst.stderr);
    const cliLater = spawnSync(process.execPath, ["src/cli.ts", "channel", "--from", join(cliCache, "second.json"), "--json"], {
      encoding: "utf8",
      env: { ...process.env, UNBOX_CACHE_DIR: cliCache },
      cwd: root,
    });
    assert.equal(cliLater.status, 0, cliLater.stderr);
    const mcp = JSON.parse(block.text) as { whatChanged?: { newVideos: unknown[] } };
    const cli = JSON.parse(cliLater.stdout) as { whatChanged?: { newVideos: unknown[] } };
    assert.ok(mcp.whatChanged);
    assert.deepEqual(mcp.whatChanged?.newVideos, cli.whatChanged?.newVideos);
  } finally {
    await client.close();
  }
});

test("the extension cache stores the compact snapshot under cache:snapshots", async () => {
  const store = new Map<string, string>();
  installMemoryCache(store, () => {});
  const previous = process.env.UNBOX_CACHE_DIR;
  process.env.UNBOX_CACHE_DIR = mkdtempSync(join(tmpdir(), "unbox-diff-ext-"));
  try {
    const firstRun = await runBreakdownCommand({
      files: [],
      refs: [],
      drop: [],
      add: [],
      confirm: false,
      noOpen: true,
      lang: "en",
      cache: false,
      snapshot: first,
      now: NOW,
      imageFetcher: null,
      fetcher: async () => ({ ok: true, status: 200, text: async () => "<!DOCTYPE html><html><body></body></html>" }),
      openBrowser: async () => ({ reason: "no button" }),
    });
    assert.equal(firstRun.status, 0, firstRun.stderr);
    assert.equal(store.has(cacheStorageKey("snapshots", "UCfictionalDiffLamp00001")), true);
    assert.equal(cacheGet("snapshots", "UCfictionalDiffLamp00001") !== undefined, true);
    const secondRun = await runBreakdownCommand({
      files: [],
      refs: [],
      drop: [],
      add: [],
      confirm: false,
      noOpen: true,
      lang: "en",
      cache: false,
      snapshot: second,
      now: NOW,
      imageFetcher: null,
      fetcher: async () => ({ ok: true, status: 200, text: async () => "<!DOCTYPE html><html><body></body></html>" }),
      openBrowser: async () => ({ reason: "no button" }),
    });
    assert.equal(secondRun.status, 0, secondRun.stderr);
    assert.ok(secondRun.reportPath);
    const html = readFileSync(secondRun.reportPath, "utf8");
    assert.match(html, /<details class="changed" open>/);
    assert.match(html, /What changed since/);
    assert.match(html, /Thay đổi từ lần chạy/);
    assert.doesNotMatch(html, /Udify/);
  } finally {
    setCacheBackend(undefined);
    if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
    else process.env.UNBOX_CACHE_DIR = previous;
  }
});

test("explain describes the local snapshot diff", () => {
  assert.equal(SIGNALS.includes("snapshot-diff"), true);
  assert.match(EXPLAIN["snapshot-diff"], /What changed since/);
  assert.match(EXPLAIN["snapshot-diff"], /first run/i);
  assert.match(EXPLAIN["snapshot-diff"], /Correlation, not cause/);
});
