// Channels, videos and ids are invented. No real channel or video is named.
// Issue #198: Vietnamese heading case, doubled punctuation and prefixes, plain CLI/MCP errors.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { PageFetcher } from "../src/ingest/pages.ts";
import { createMcpServer } from "../src/mcp.ts";
import { buildReport } from "../src/report/build.ts";
import { renderHtml } from "../src/report/html.ts";
import { renderMarkdown, teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";
import { runVideoCommand } from "../src/video-run.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const DAY = 86_400_000;
const NOW = Date.parse("2026-12-01T00:00:00Z");
const example = (name: string) => JSON.parse(readFileSync(join(root, "examples", "channels", `${name}.json`), "utf8")) as ChannelSnapshot;

const cli = (args: string[]) =>
  spawnSync(process.execPath, [join(root, "src", "cli.ts"), ...args], {
    encoding: "utf8",
    cwd: root,
    env: { ...process.env, UNBOX_CACHE_DIR: mkdtempSync(join(tmpdir(), "unbox-198-cli-")) },
  });

const viOf = (html: string) => html.slice(html.indexOf('<div class="vi"'));
const enOf = (html: string) => html.slice(html.indexOf('<div class="en"'), html.indexOf('<div class="vi"'));
const footer = (langBlock: string) => {
  const at = langBlock.indexOf("<footer>");
  assert.ok(at >= 0);
  return langBlock.slice(at);
};

const ideasChannel = (): ChannelSnapshot => ({
  channel: { id: "UCfictionalIdeas19800001", title: "Fictional Kettle" },
  source: "youtube-data-api",
  fetchedAt: new Date(NOW).toISOString(),
  videos: Array.from({ length: 12 }, (_, i): Video => ({
    id: `fict${String(i).padStart(7, "0")}`,
    title: `Fictional tape ${i}`,
    durationSeconds: 700,
    views: 1_000 + i * 10,
    publishedAt: new Date(NOW - (40 + 7 * i) * DAY).toISOString(),
  })),
});

const plainError = (text: string) => {
  assert.doesNotMatch(text, /ENOENT/);
  assert.doesNotMatch(text, /SyntaxError/);
  assert.doesNotMatch(text, /Unexpected token/);
  assert.doesNotMatch(text, /Expected property name/);
  assert.doesNotMatch(text, /\n\s+at /);
  assert.match(text, /[A-Za-z]/);
};

test("the Vietnamese HTML heading is capitalized, and the footer list stays lowercase", () => {
  const report = buildReport(teardownChannel(ideasChannel(), { now: NOW }), { transcriptBreakdown: true });
  const withIdeas = renderHtml(report, {
    markdown: "Channel teardown markdown.",
    nextVideoIdeas: { ideas: { ideas: [], empty: "No idea with enough evidence." }, breakdown: { channelId: "UCfictionalIdeas19800001", order: [], selected: 0, readable: 0, videos: [], patternsTried: 0, patternsShown: 0, keep: [], change: [], notToCopy: [], notMeasured: [], longFormTitles: [] } },
  });
  const vi = viOf(withIdeas);
  // With no idea the section is hidden and About names it, still capitalized.
  assert.match(vi, /<(h2|b)>Mẫu cho video tiếp theo<\/\1>/);
  assert.equal(vi.includes("<h2>ý tưởng video tiếp theo</h2>"), false);

  const quiet = renderHtml(buildReport(teardownChannel(example("outliers-channel"), { now: NOW })));
  const quietVi = viOf(quiet);
  assert.match(quietVi, /<(h2|b)>Mẫu cho video tiếp theo<\/\1>/);
  assert.match(footer(quietVi), /ý tưởng video tiếp theo/);
  assert.equal(footer(quietVi).includes("Ý tưởng video tiếp theo"), false);
});

test("Vietnamese evidence and limit text has no doubled periods", () => {
  for (const name of ["small-channel", "flat-channel", "no-dates-channel", "outliers-channel"]) {
    const teardown = teardownChannel(example(name), { now: NOW });
    const html = renderHtml(buildReport(teardown), { markdown: renderMarkdown(teardown) });
    const vi = viOf(html);
    assert.equal(vi.includes(".."), false, `${name}: ${vi.match(/.{0,40}\.\..{0,20}/)?.[0] ?? ""}`);
    assert.equal(vi.includes("YouTube.."), false, name);
  }

  const notes = [
    "The upload history could not be read (YouTube answered HTTP 403.) Only the newest videos from the public feed were checked.",
    "YouTube stopped answering after 2 of 6 sampled videos (YouTube answered HTTP 429.) Nothing was retried. The checks ran on what had been read; run again later for the rest.",
    "YouTube stopped answering after 1 of 4 measured videos (YouTube's answer could not be read.) Nothing was retried. The checks ran on what had been read; run again later for the rest.",
  ];
  const snap: ChannelSnapshot = {
    ...example("outliers-channel"),
    notes,
    source: "public-pages",
  };
  const html = renderHtml(buildReport(teardownChannel(snap, { now: NOW })));
  const vi = viOf(html);
  assert.equal(vi.includes(".."), false, vi.match(/.{0,40}\.\..{0,20}/)?.[0] ?? "");
  assert.doesNotMatch(vi, /\.\)\./);
});

test("English and Vietnamese reports never double the Not measured prefix", () => {
  for (const name of ["small-channel", "flat-channel", "no-dates-channel", "outliers-channel"]) {
    const teardown = teardownChannel(example(name), { now: NOW });
    const markdown = renderMarkdown(teardown);
    const html = renderHtml(buildReport(teardown), { markdown });
    for (const text of [markdown, html, enOf(html), viOf(html), teardown.topVsRest.notMeasured ?? ""]) {
      assert.equal(text.includes("Not measured: Not measured"), false, `${name}: ${text.match(/Not measured: Not measured[^\n]*/)?.[0] ?? ""}`);
    }
  }
});

test("a small channel names videos, not channels", () => {
  const teardown = teardownChannel(example("small-channel"), { now: NOW });
  assert.equal(teardown.usualLevel.measured, true);
  const line = teardown.limits.find((item) => item.startsWith("Views relative to the usual level: left out "));
  assert.ok(line, teardown.limits.join("\n"));
  assert.doesNotMatch(line, /\d+ channel below the minimum/);
  assert.match(line, /Short/);

  const html = renderHtml(buildReport(teardown), { markdown: renderMarkdown(teardown) });
  const vi = viOf(html);
  assert.doesNotMatch(vi, /\d+ kênh dưới mức tối thiểu/);
  assert.match(vi, /Short/);

  const measured = teardownChannel(example("outliers-channel"), { now: NOW });
  assert.equal(measured.limits.some((item) => item.includes("below the minimum")), false);
});

test("video not-a-video exits non-zero with a plain-language error and no stack", async () => {
  const missingPage: PageFetcher = async () => ({
    ok: true,
    status: 200,
    text: async () => "<!DOCTYPE html><html><body>This page has no video.</body></html>",
  });
  const missing = await runVideoCommand({
    ref: "not-a-video",
    confirm: false,
    json: false,
    cache: false,
    fetcher: missingPage,
    imageFetcher: null,
    openBrowser: async () => ({ reason: "browser should not open" }),
  });
  assert.notEqual(missing.status, 0);
  assert.equal(missing.stdout, "");
  plainError(missing.stderr);
  assert.match(missing.stderr, /not-a-video/);
  assert.match(missing.stderr, /video/i);

  const foundPage: PageFetcher = async (url) => {
    const html = url.includes("timedtext")
      ? JSON.stringify({ events: [] })
      : `<!DOCTYPE html><script>var ytInitialPlayerResponse = {"videoDetails":{"videoId":"fict0000001","title":"Fictional tape","lengthSeconds":"600"}};</script>`;
    return { ok: true, status: 200, text: async () => html };
  };
  const quiet = await runVideoCommand({
    ref: "fict0000001",
    confirm: false,
    json: false,
    cache: false,
    fetcher: foundPage,
    imageFetcher: null,
    openBrowser: async () => ({ reason: "browser should not open" }),
  });
  assert.equal(quiet.status, 0, quiet.stderr);
  assert.match(quiet.stdout, /Not measured/);
});

test("CLI missing --from files and malformed JSON return plain-language errors", () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-198-files-"));
  const missing = join(dir, "missing-channel.json");
  const bad = join(dir, "bad-channel.json");
  writeFileSync(bad, "{not json");

  for (const args of [
    ["channel", "--from", missing],
    ["breakdown", "--from", missing, "--confirm"],
    ["video", "fict0000001", "--from", missing],
    ["channel", "--from", bad],
    ["breakdown", "--from", bad, "--confirm"],
    ["video", "fict0000001", "--from", bad],
  ]) {
    const run = cli(args);
    assert.notEqual(run.status, 0, args.join(" "));
    assert.equal(run.stdout, "");
    plainError(run.stderr);
    assert.match(run.stderr, /snapshot|JSON|file/i, run.stderr);
  }
});

test("MCP missing --from files and malformed JSON return plain-language errors", async () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-198-mcp-"));
  const missing = join(dir, "missing-channel.json");
  const bad = join(dir, "bad-channel.json");
  writeFileSync(bad, "{not json");

  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const server = createMcpServer();
  await server.connect(serverTransport);
  const client = new Client({ name: "unbox-198-mcp", version: "0" });
  await client.connect(clientTransport);
  try {
    const calls: { name: string; arguments: Record<string, unknown> }[] = [
      { name: "teardown_channel", arguments: { from: [missing] } },
      { name: "break_down_channel", arguments: { from: missing, confirm: true } },
      { name: "teardown_video", arguments: { video: "fict0000001", from: missing } },
      { name: "teardown_channel", arguments: { from: [bad] } },
      { name: "break_down_channel", arguments: { from: bad, confirm: true } },
      { name: "teardown_video", arguments: { video: "fict0000001", from: bad } },
    ];
    for (const call of calls) {
      const result = await client.callTool(call);
      assert.ok("content" in result && Array.isArray(result.content));
      const block = result.content[0];
      assert.ok(block && block.type === "text" && "text" in block);
      assert.equal(result.isError, true, call.name);
      plainError(block.text);
      assert.match(block.text, /snapshot|JSON|file/i, block.text);
    }
  } finally {
    await client.close();
    await server.close();
  }
});
