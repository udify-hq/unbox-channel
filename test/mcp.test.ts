// Channels and videos are invented. No real channel or video is named.
// Issue #15: a read-only MCP server for the commands that exist. teardown_channel matches
// `channel --json`; explain_signal matches `explain`. teardown_video matches `video --json`.
// check_differentiation matches `diff --json`. No live YouTube calls.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { CHANNELS } from "../src/config.ts";
import { createMcpServer } from "../src/mcp.ts";
import { THUMBNAIL_LABELS } from "../src/signals/thumbnails.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const snap = (name: string) => join(root, "examples", "channels", name);
const cache = mkdtempSync(join(tmpdir(), "unbox-mcp-"));
const cliCache = mkdtempSync(join(tmpdir(), "unbox-mcp-cli-"));
const env: Record<string, string> = {};
for (const [key, value] of Object.entries(process.env)) if (value !== undefined) env[key] = value;
env.UNBOX_CACHE_DIR = cache;
const cliEnv = { ...env, UNBOX_CACHE_DIR: cliCache };

const cli = (args: string[]) =>
  spawnSync(process.execPath, [join(root, "src", "cli.ts"), ...args], { encoding: "utf8", env: cliEnv, cwd: root });

/** A later run of the same channel adds whatChanged. Equality checks start from no previous snapshot. */
const forgetSnapshots = (...dirs: string[]) => {
  for (const dir of dirs) rmSync(join(dir, "snapshots"), { recursive: true, force: true });
};

type ToolResult = Awaited<ReturnType<Client["callTool"]>>;

const toolText = (result: ToolResult): { text: string; isError: boolean } => {
  assert.ok("content" in result && Array.isArray(result.content));
  const block = result.content[0];
  assert.ok(block && block.type === "text" && "text" in block);
  return { text: block.text, isError: result.isError === true };
};

test("mcp-server keyword, glama.json and the Glama badge", () => {
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { keywords: string[]; files: string[] };
  assert.ok(pkg.keywords.includes("mcp-server"));
  assert.equal(pkg.files.includes("skills"), true);
  const glama = JSON.parse(readFileSync(join(root, "glama.json"), "utf8")) as { $schema: string; maintainers: string[] };
  assert.deepEqual(glama, { $schema: "https://glama.ai/mcp/schemas/server.json", maintainers: ["nhule9279"] });
  assert.match(readFileSync(join(root, "README.md"), "utf8"), /https:\/\/glama\.ai\/mcp\/servers\/udify-hq\/unbox-channel/);
});

test("unbox-channel mcp returns the same channel JSON and explain text as the CLI", async () => {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [join(root, "src", "cli.ts"), "mcp"],
    cwd: root,
    env,
    stderr: "pipe",
  });
  transport.stderr?.on("data", () => {});
  const client = new Client({ name: "unbox-mcp-test", version: "0" });
  await client.connect(transport);
  try {
    const listed = await client.listTools();
    assert.deepEqual(
      listed.tools.map((tool) => tool.name).sort(),
      ["break_down_channel", "check_differentiation", "explain_signal", "teardown_channel", "teardown_video"],
    );
    for (const tool of listed.tools) {
      if (tool.name === "teardown_channel") {
        assert.equal(tool.annotations?.readOnlyHint, false);
        assert.equal(tool.annotations?.idempotentHint, false);
      } else assert.equal(tool.annotations?.readOnlyHint, true);
    }

    const onePath = snap("outliers-channel.json");
    const one = toolText(await client.callTool({ name: "teardown_channel", arguments: { from: [onePath] } }));
    const oneCli = cli(["channel", "--from", onePath, "--json"]);
    assert.equal(oneCli.status, 0, oneCli.stderr);
    assert.equal(one.isError, false);
    assert.equal(one.text, oneCli.stdout);
    assert.equal(JSON.parse(one.text).channel.title, "Volt Bench Repairs (fictional)");

    // A second fictional snapshot with fetchedAt, so channel age does not follow the clock.
    const secondPath = join(cache, "second-channel.json");
    const second = JSON.parse(readFileSync(onePath, "utf8")) as { channel: { id: string; title: string } };
    second.channel.id = "UCfictionalVoltBench00001";
    second.channel.title = "Volt Bench Spares (fictional)";
    writeFileSync(secondPath, JSON.stringify(second));
    const twoFrom = [onePath, secondPath];
    forgetSnapshots(cache, cliCache);
    const two = toolText(await client.callTool({ name: "teardown_channel", arguments: { from: twoFrom } }));
    const twoCli = cli(["channel", "--from", twoFrom[0]!, "--from", twoFrom[1]!, "--json"]);
    assert.equal(twoCli.status, 0, twoCli.stderr);
    assert.equal(two.isError, false);
    assert.equal(two.text, twoCli.stdout);
    assert.equal(JSON.parse(two.text).channels.length, 2);

    forgetSnapshots(cache, cliCache);
    const topped = toolText(await client.callTool({ name: "teardown_channel", arguments: { from: [onePath], top: 1 } }));
    const topCli = cli(["channel", "--from", onePath, "--top", "1", "--json"]);
    assert.equal(topCli.status, 0, topCli.stderr);
    assert.equal(topped.text, topCli.stdout);

    const labels = { volt0000000: ["face", "text-only"] };
    const labelsFile = join(cache, "labels.json");
    writeFileSync(labelsFile, JSON.stringify(labels));
    forgetSnapshots(cache, cliCache);
    const labelled = toolText(await client.callTool({ name: "teardown_channel", arguments: { from: [onePath], thumbnailLabels: labels } }));
    const labelsCli = cli(["channel", "--from", onePath, "--thumbnail-labels", labelsFile, "--json"]);
    assert.equal(labelsCli.status, 0, labelsCli.stderr);
    assert.equal(labelled.isError, false);
    assert.equal(labelled.text, labelsCli.stdout);

    const both = toolText(await client.callTool({ name: "teardown_channel", arguments: { channels: ["@fictional"], from: [onePath] } }));
    const bothCli = cli(["channel", "--from", onePath, "@fictional"]);
    assert.equal(bothCli.status, 2);
    assert.equal(both.isError, true);
    assert.equal(both.text, bothCli.stderr);

    const tooManyFrom = Array.from({ length: CHANNELS.maxPerRun + 1 }, () => snap("small-channel.json"));
    const tooMany = toolText(await client.callTool({ name: "teardown_channel", arguments: { from: tooManyFrom } }));
    const tooManyCli = cli(["channel", ...tooManyFrom.flatMap((file) => ["--from", file])]);
    assert.equal(tooManyCli.status, 2);
    assert.equal(tooMany.isError, true);
    assert.equal(tooMany.text, tooManyCli.stderr);

    const duplicate = toolText(await client.callTool({ name: "teardown_channel", arguments: { from: [onePath, onePath] } }));
    const duplicateCli = cli(["channel", "--from", onePath, "--from", onePath]);
    assert.equal(duplicateCli.status, 2);
    assert.equal(duplicate.isError, true);
    assert.equal(duplicate.text, duplicateCli.stderr);

    const badTop = toolText(await client.callTool({ name: "teardown_channel", arguments: { from: [onePath], top: 0 } }));
    const badTopCli = cli(["channel", "--from", onePath, "--top", "0"]);
    assert.equal(badTopCli.status, 2);
    assert.equal(badTop.isError, true);
    assert.equal(badTop.text, badTopCli.stderr);

    const fraction = toolText(await client.callTool({ name: "teardown_channel", arguments: { from: [onePath], top: 1.5 } }));
    const fractionCli = cli(["channel", "--from", onePath, "--top", "1.5"]);
    assert.equal(fractionCli.status, 2);
    assert.equal(fraction.isError, true);
    assert.equal(fraction.text, fractionCli.stderr);

    const missingPath = snap("missing-channel.json");
    const missing = toolText(await client.callTool({ name: "teardown_channel", arguments: { from: [missingPath] } }));
    const missingCli = cli(["channel", "--from", missingPath, "--json"]);
    assert.equal(missingCli.status, 2);
    assert.equal(missing.isError, true);
    assert.equal(missing.text, missingCli.stderr);

    const badLabels = toolText(await client.callTool({ name: "teardown_channel", arguments: { from: [onePath], thumbnailLabels: { volt0000000: ["sunset"] } } }));
    assert.equal(badLabels.isError, true);
    assert.match(badLabels.text, /thumbnail labels/);
    for (const label of THUMBNAIL_LABELS) assert.match(badLabels.text, new RegExp(label));

    const empty = toolText(await client.callTool({ name: "teardown_channel", arguments: {} }));
    assert.equal(empty.isError, true);
    assert.match(empty.text, /--from/);

    const all = toolText(await client.callTool({ name: "explain_signal", arguments: {} }));
    const allCli = cli(["explain"]);
    assert.equal(allCli.status, 0, allCli.stderr);
    assert.equal(all.isError, false);
    assert.equal(all.text, allCli.stdout);

    const oneSignal = toolText(await client.callTool({ name: "explain_signal", arguments: { signal: "cadence" } }));
    const oneSignalCli = cli(["explain", "cadence"]);
    assert.equal(oneSignalCli.status, 0, oneSignalCli.stderr);
    assert.equal(oneSignal.isError, false);
    assert.equal(oneSignal.text, oneSignalCli.stdout);
    assert.match(oneSignal.text, /^cadence\n/);

    const unknown = toolText(await client.callTool({ name: "explain_signal", arguments: { signal: "not-a-signal" } }));
    const unknownCli = cli(["explain", "not-a-signal"]);
    assert.equal(unknownCli.status, 2);
    assert.equal(unknown.isError, true);
    assert.equal(unknown.text, unknownCli.stderr);
    assert.equal(unknownCli.stdout, "");

    assert.equal(existsSync(join(cache, "reports")), false, "the MCP server does not write the HTML report");

    const help = cli(["--help"]);
    assert.equal(help.status, 0);
    assert.match(help.stdout, /unbox-channel mcp/);
    assert.match(help.stdout, /teardown_channel/);
    assert.match(help.stdout, /explain_signal/);
  } finally {
    await client.close();
  }
});

test("teardown_video and check_differentiation return the same JSON as the CLI", async () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-mcp-rest-"));
  const block = join(dir, "block-live.mjs");
  writeFileSync(block, "globalThis.fetch = async () => { throw new Error('live fetch blocked in test'); };\n");
  const serverCache = mkdtempSync(join(dir, "server-"));
  const cliCacheDir = mkdtempSync(join(dir, "cli-"));
  const base: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) if (value !== undefined) base[key] = value;
  delete base.YOUTUBE_API_KEY;
  base.NODE_OPTIONS = `${process.env.NODE_OPTIONS ?? ""} --import ${block}`.trim();
  const localCli = (args: string[]) =>
    spawnSync(process.execPath, [join(root, "src", "cli.ts"), ...args], {
      encoding: "utf8",
      env: { ...base, UNBOX_CACHE_DIR: cliCacheDir },
      cwd: root,
    });

  const videoId = "fict0000001";
  const missingId = "fict0000099";
  const spoken = "One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen.";
  const transcript = join(dir, "tape.srt");
  writeFileSync(transcript, `1\n00:00:00,000 --> 00:00:10,000\n${spoken}\n`);
  const beats = join(dir, "beats.json");
  writeFileSync(beats, JSON.stringify([{ name: "opening", text: spoken, startWord: 0, startSeconds: 0 }]));
  const snap = join(dir, "channel.json");
  writeFileSync(
    snap,
    JSON.stringify({
      channel: { id: "UCfictionalMcpVideo0001", title: "Fictional MCP Bench (fictional)" },
      source: "file",
      fetchedAt: "2026-06-01T00:00:00.000Z",
      videos: [{ id: videoId, title: "Fictional kettle tape", durationSeconds: 90, views: 10 }],
    }),
  );
  const breakdown = join(dir, "breakdown.json");
  writeFileSync(
    breakdown,
    JSON.stringify({
      channelId: "UCfictionalDraftBench000",
      longFormTitles: [
        { videoId: "fict0000001", title: "Fixing a dead power bank" },
        { videoId: "fict0000002", title: "Making a test lead set" },
      ],
    }),
  );
  const notes = join(dir, "notes.txt");
  writeFileSync(notes, "not a breakdown\n");

  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [join(root, "src", "cli.ts"), "mcp"],
    cwd: root,
    env: { ...base, UNBOX_CACHE_DIR: serverCache },
    stderr: "pipe",
  });
  transport.stderr?.on("data", () => {});
  const client = new Client({ name: "unbox-mcp-rest-test", version: "0" });
  await client.connect(transport);
  try {
    const listed = await client.listTools();
    for (const name of ["teardown_video", "check_differentiation"]) {
      const tool = listed.tools.find((item) => item.name === name);
      assert.ok(tool, name);
      assert.equal(tool.annotations?.readOnlyHint, true);
    }

    const video = toolText(
      await client.callTool({
        name: "teardown_video",
        arguments: { video: videoId, transcript, from: snap, beats, confirm: true },
      }),
    );
    const videoCli = localCli(["video", videoId, "--transcript", transcript, "--from", snap, "--beats", beats, "--confirm", "--json"]);
    assert.equal(videoCli.status, 0, videoCli.stderr);
    assert.equal(video.isError, false);
    assert.equal(video.text, videoCli.stdout);
    assert.equal(JSON.parse(video.text).title, "Fictional kettle tape");

    const missing = toolText(await client.callTool({ name: "teardown_video", arguments: { video: missingId, from: snap } }));
    const missingCli = localCli(["video", missingId, "--from", snap, "--json"]);
    assert.equal(missingCli.status, 2);
    assert.equal(missingCli.stdout, "");
    assert.equal(missing.isError, true);
    assert.equal(missing.text, missingCli.stderr);

    const title = "Notes on garden wax";
    const diff = toolText(await client.callTool({ name: "check_differentiation", arguments: { title: [title], against: [breakdown] } }));
    const diffCli = localCli(["diff", "--title", title, "--against", breakdown, "--json"]);
    assert.equal(diffCli.status, 0, diffCli.stderr);
    assert.equal(diff.isError, false);
    assert.equal(diff.text, diffCli.stdout);

    const bad = toolText(await client.callTool({ name: "check_differentiation", arguments: { title: [title], against: [notes] } }));
    const badCli = localCli(["diff", "--title", title, "--against", notes, "--json"]);
    assert.equal(badCli.status, 2);
    assert.equal(badCli.stdout, "");
    assert.equal(bad.isError, true);
    assert.equal(bad.text, badCli.stderr);

    const noTitle = toolText(await client.callTool({ name: "check_differentiation", arguments: {} }));
    const noTitleCli = localCli(["diff", "--json"]);
    assert.equal(noTitleCli.status, 2);
    assert.equal(noTitle.isError, true);
    assert.equal(noTitle.text, noTitleCli.stderr);

    const help = localCli(["--help"]);
    assert.equal(help.status, 0);
    assert.match(help.stdout, /teardown_video/);
    assert.match(help.stdout, /check_differentiation/);
  } finally {
    await client.close();
  }
});

test("an in-process client gets the same text as the CLI, and break_down_channel returns the chat summary", async () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-mcp-memory-"));
  const serverCache = mkdtempSync(join(dir, "server-"));
  const cliCacheDir = mkdtempSync(join(dir, "cli-"));
  const block = join(dir, "block-live.mjs");
  writeFileSync(block, "globalThis.fetch = async () => { throw new Error('live fetch blocked in test'); };\n");
  const base: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) if (value !== undefined) base[key] = value;
  delete base.YOUTUBE_API_KEY;
  base.NODE_OPTIONS = `${process.env.NODE_OPTIONS ?? ""} --import ${block}`.trim();
  const previousCache = process.env.UNBOX_CACHE_DIR;
  const previousFetch = globalThis.fetch;
  process.env.UNBOX_CACHE_DIR = serverCache;
  delete process.env.YOUTUBE_API_KEY;
  globalThis.fetch = async () => {
    throw new Error("live fetch blocked in test");
  };
  const localCli = (args: string[], cacheDir: string) =>
    spawnSync(process.execPath, [join(root, "src", "cli.ts"), ...args], {
      encoding: "utf8",
      env: { ...base, UNBOX_CACHE_DIR: cacheDir },
      cwd: root,
    });
  const withoutCache = (text: string, cacheDir: string) => text.split(cacheDir).join("<cache>");

  const channelId = "UCfictionalMcpMemory001";
  const title = "Fictional In-Process Bench";
  const videoId = "fict0000001";
  const words = Array.from({ length: 20 }, (_, index) => `fictw${index}`).join(" ");
  const file = join(dir, "channel.json");
  writeFileSync(
    file,
    JSON.stringify({
      channel: { id: channelId, title },
      source: "file",
      fetchedAt: "2026-06-01T00:00:00.000Z",
      videos: [
        {
          id: videoId,
          title: "How you fix a lantern 1",
          durationSeconds: 600,
          views: 9_000,
          publishedAt: "2026-04-22T00:00:00.000Z",
          transcript: words,
        },
        {
          id: "fict0000002",
          title: "How you fix a lantern 2",
          durationSeconds: 600,
          views: 1_000,
          publishedAt: "2026-04-21T00:00:00.000Z",
          transcript: words,
        },
      ],
    }),
  );
  const transcript = join(dir, "tape.srt");
  writeFileSync(transcript, `1\n00:00:00,000 --> 00:00:10,000\n${words}\n`);
  const beats = join(dir, "beats.json");
  writeFileSync(beats, JSON.stringify([{ name: "opening", text: words, startWord: 0, startSeconds: 0 }]));
  const names = join(dir, "names.json");
  writeFileSync(names, JSON.stringify({ lantern: "Lamp note" }));
  const breakdown = join(dir, "breakdown.json");
  writeFileSync(
    breakdown,
    JSON.stringify({
      channelId: "UCfictionalDraftBench000",
      longFormTitles: [
        { videoId: "fict0000001", title: "Fixing a dead power bank" },
        { videoId: "fict0000002", title: "Making a test lead set" },
      ],
    }),
  );

  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const server = createMcpServer();
  const client = new Client({ name: "unbox-mcp-memory-test", version: "0" });
  await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);
  try {
    const listed = await client.listTools();
    assert.deepEqual(
      listed.tools.map((tool) => tool.name).sort(),
      ["break_down_channel", "check_differentiation", "explain_signal", "teardown_channel", "teardown_video"],
    );
    for (const tool of listed.tools) {
      if (tool.name === "teardown_channel") {
        assert.equal(tool.annotations?.readOnlyHint, false);
        assert.equal(tool.annotations?.idempotentHint, false);
      } else assert.equal(tool.annotations?.readOnlyHint, true);
    }

    const progress: string[] = [];
    const broken = await client.callTool({ name: "break_down_channel", arguments: { from: file } }, undefined, {
      onprogress: (note) => {
        if (note.message) progress.push(note.message);
      },
    });
    const brokenCli = localCli(["breakdown", "--from", file, "--format", "chat", "--no-open"], cliCacheDir);
    assert.equal(brokenCli.status, 0, brokenCli.stderr);
    const brokenText = toolText(broken);
    assert.equal(brokenText.isError, false);
    assert.equal(withoutCache(brokenText.text, serverCache), withoutCache(brokenCli.stdout, cliCacheDir));
    assert.ok(brokenText.text.startsWith(`Unbox channel breakdown · [${title}](https://www.youtube.com/channel/${channelId}) · `));
    assert.match(brokenText.text, /^Report: /m);
    assert.match(brokenText.text, /^Card: /m);
    assert.doesNotMatch(brokenText.text, /"keep":/);
    assert.ok("content" in broken && Array.isArray(broken.content));
    const image = broken.content.find((block) => block.type === "image");
    assert.ok(image && image.type === "image" && image.mimeType === "image/png");
    const png = Buffer.from(image.data, "base64");
    assert.equal(png[0], 0x89);
    assert.equal(png.subarray(1, 4).toString(), "PNG");
    const reportPath = brokenText.text.split("\n").find((row) => row.startsWith("Report: "))?.slice("Report: ".length);
    const cardPath = brokenText.text.split("\n").find((row) => row.startsWith("Card: "))?.slice("Card: ".length);
    assert.ok(reportPath && existsSync(reportPath));
    assert.ok(cardPath && existsSync(cardPath));
    assert.ok(progress.some((message) => /Read transcript \d+ of \d+\. About \d+ transcript reads left\./.test(message)));
    assert.ok(progress.some((message) => /Read preview frames \d+ of \d+/.test(message)));

    forgetSnapshots(serverCache, cliCacheDir);
    const channel = toolText(
      await client.callTool({ name: "teardown_channel", arguments: { from: [file], commentThemeNames: { lantern: "Lamp note" } } }),
    );
    const channelCli = localCli(["channel", "--from", file, "--comment-theme-names", names, "--json"], cliCacheDir);
    assert.equal(channelCli.status, 0, channelCli.stderr);
    assert.equal(channel.isError, false);
    assert.equal(channel.text, channelCli.stdout);
    assert.equal(JSON.parse(channel.text).channel.title, title);
    assert.doesNotMatch(channel.text, /Report: /);

    const explained = toolText(await client.callTool({ name: "explain_signal", arguments: { signal: "cadence" } }));
    const explainedCli = localCli(["explain", "cadence"], cliCacheDir);
    assert.equal(explainedCli.status, 0, explainedCli.stderr);
    assert.equal(explained.isError, false);
    assert.equal(explained.text, explainedCli.stdout);

    const video = toolText(
      await client.callTool({
        name: "teardown_video",
        arguments: { video: videoId, transcript, from: file, beats, confirm: true },
      }),
    );
    const videoCli = localCli(["video", videoId, "--transcript", transcript, "--from", file, "--beats", beats, "--confirm", "--json"], cliCacheDir);
    assert.equal(videoCli.status, 0, videoCli.stderr);
    assert.equal(video.isError, false);
    assert.equal(video.text, videoCli.stdout);

    const draft = "Notes on garden wax";
    const diff = toolText(await client.callTool({ name: "check_differentiation", arguments: { title: [draft], against: [breakdown] } }));
    const diffCli = localCli(["diff", "--title", draft, "--against", breakdown, "--json"], cliCacheDir);
    assert.equal(diffCli.status, 0, diffCli.stderr);
    assert.equal(diff.isError, false);
    assert.equal(diff.text, diffCli.stdout);

    const both = toolText(await client.callTool({ name: "break_down_channel", arguments: { channel: "@FictionalBench", from: file } }));
    const bothCli = localCli(["breakdown", "--from", file, "@FictionalBench"], cliCacheDir);
    assert.equal(bothCli.status, 2);
    assert.equal(bothCli.stdout, "");
    assert.equal(both.isError, true);
    assert.equal(both.text, bothCli.stderr);
  } finally {
    await client.close();
    globalThis.fetch = previousFetch;
    if (previousCache === undefined) delete process.env.UNBOX_CACHE_DIR;
    else process.env.UNBOX_CACHE_DIR = previousCache;
  }
});
