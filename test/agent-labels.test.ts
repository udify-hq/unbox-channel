// Channels, titles and ids are invented. No real channel or video is named.
// Spec: design/specs/2026-12-16-agent-labels.md. Issue #142.
// Decisions: 1A, 2B, 3A, 4A, 5A, 6A, 7A. No edit to src/breakdown-run.ts or src/report/*.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { runCli, type CliDeps } from "../src/cli.ts";
import { createMcpServer } from "../src/mcp.ts";
import { runBreakdownCommand } from "../src/breakdown-run.ts";
import type { BreakdownKeepFlag, BreakdownLabels, BreakdownResult } from "../src/signals/breakdown.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const NOW = Date.parse("2026-06-01T00:00:00.000Z");
const CHANNEL = "UCfictionalLabels00001";
const TITLES = [
  "Amber lantern",
  "Cedar hinge",
  "Dune glass",
  "Elm wick",
  "Flint motor",
  "Grove latch",
  "Hazel spout",
  "Iris valve",
  "Jade pulley",
  "Kelp rudder",
];
const SHAPE = (subject: string) =>
  `${subject} is not an agent labels file: give {"labels":{"beatOrder":{"<video id>":"<string>"},"premise":{"<video id>":"<string>"},"signature":{"<video id>":"<string>"}},"keepFlags":[{"name":"<name>","text":"<text>","kind":"measured" or "judgment","values":{"<video id>":true or false},"hook":true}]}.\n`;

const idOf = (n: number) => `fict${String(n).padStart(7, "0")}`;
const transcriptOf = (id: string) => Array.from({ length: 20 }, (_, index) => `${id}w${index}`).join(" ");

const video = (n: number, transcript: boolean): Video => ({
  id: idOf(n),
  title: TITLES[n - 1] ?? `Tape ${n}`,
  durationSeconds: 600,
  views: 10_000 - n,
  publishedAt: "2026-05-01T00:00:00.000Z",
  ...(transcript ? { transcript: transcriptOf(idOf(n)) } : {}),
});

const snapshot = (transcripts = true): ChannelSnapshot => ({
  channel: { id: CHANNEL, title: "Fictional Bench" },
  source: "file",
  fetchedAt: "2026-06-01T00:00:00.000Z",
  videos: TITLES.map((_, index) => video(index + 1, transcripts)),
});

const labels = (): BreakdownLabels => ({
  beatOrder: Object.fromEntries(Array.from({ length: 8 }, (_, index) => [idOf(index + 1), "Open then close"])),
  premise: Object.fromEntries(Array.from({ length: 8 }, (_, index) => [idOf(index + 1), "Same worry"])),
  signature: Object.fromEntries([1, 2].map((n) => [idOf(n), "Mascot Pip"])),
});

const flag = (hook: boolean): BreakdownKeepFlag => ({
  name: "questionEarly",
  text: "Main question early",
  kind: "judgment",
  values: Object.fromEntries(Array.from({ length: 8 }, (_, index) => [idOf(index + 1), true])),
  ...(hook ? { hook: true as const } : {}),
});

const payload = (hook = false) => ({ labels: labels(), ...(hook ? { keepFlags: [flag(true)] } : { keepFlags: [flag(false)] }) });

type ToolResult = Awaited<ReturnType<Client["callTool"]>>;

const toolText = (result: ToolResult): { text: string; isError: boolean } => {
  assert.ok("content" in result && Array.isArray(result.content));
  const block = result.content[0];
  assert.ok(block && block.type === "text" && "text" in block);
  return { text: block.text, isError: result.isError === true };
};

async function withCache<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "unbox-agent-labels-"));
  const previous = process.env.UNBOX_CACHE_DIR;
  process.env.UNBOX_CACHE_DIR = dir;
  try {
    return await fn(dir);
  } finally {
    if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
    else process.env.UNBOX_CACHE_DIR = previous;
  }
}

function deps(calls: string[], fetchTranscript?: CliDeps["fetchTranscript"]): CliDeps {
  return {
    now: NOW,
    apiKey: "",
    probeChrome: async () => "found",
    openReport: () => {},
    imageFetcher: null,
    fetcher: async () => {
      calls.push("page");
      throw new Error("page fetcher should not run");
    },
    ...(fetchTranscript ? { fetchTranscript } : {}),
  };
}

function linesOf(result: BreakdownResult) {
  return [...result.keep, ...result.change, ...result.notToCopy];
}

test("quiet, with no caller payload", async () => {
  await withCache(async (dir) => {
    const file = join(dir, "channel.json");
    writeFileSync(file, JSON.stringify(snapshot()));
    const calls: string[] = [];
    const confirmed = await runCli(["breakdown", "--from", file, "--confirm"], deps(calls));
    assert.equal(confirmed.status, 0, confirmed.stderr);
    assert.deepEqual(calls, []);
    assert.equal(existsSync(join(dir, "breakdowns")), false);
    for (const args of [
      ["breakdown", "--from", file, "--json", "--no-open"],
      ["--from", file, "--json", "--no-open"],
    ]) {
      const calls: string[] = [];
      const run = await runCli(args, deps(calls));
      assert.equal(run.status, 0, run.stderr);
      assert.deepEqual(calls, []);
      const parsed = JSON.parse(run.stdout) as BreakdownResult;
      assert.equal(parsed.order.length, 10);
      assert.equal(parsed.change.some((item) => item.id === "title-frame"), false);
      assert.equal(parsed.change.some((item) => item.id.startsWith("script-skeleton-")), false);
      assert.equal(parsed.change.some((item) => item.id.startsWith("premise-")), false);
      assert.equal(parsed.notToCopy.some((item) => item.id.startsWith("signature-")), false);
      assert.equal((parsed.nextVideoIdeas?.ideas ?? []).some((item) => item.kind === "hook"), false);
      for (const line of linesOf(parsed)) assert.deepEqual(line.quotes, []);
      assert.ok(parsed.notMeasured.some((sentence) => sentence.includes("Characters, mascots, art style, logo and palette were not labelled")));
    }
  });
});

test("the payload reaches the breakdown result", async () => {
  await withCache(async (dir) => {
    const file = join(dir, "channel.json");
    const labelsFile = join(dir, "labels.json");
    writeFileSync(file, JSON.stringify(snapshot()));
    const body = { labels: labels() };
    writeFileSync(labelsFile, JSON.stringify(body));
    const calls: string[] = [];
    const run = await runCli(["breakdown", "--from", file, "--json", "--no-open", "--agent-labels", labelsFile], deps(calls));
    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual(calls, []);
    rmSync(join(dir, "snapshots"), { recursive: true, force: true });
    const direct = await runBreakdownCommand({
      files: [file],
      refs: [],
      drop: [],
      add: [],
      confirm: false,
      json: true,
      noOpen: true,
      now: NOW,
      apiKey: "",
      probeChrome: async () => "found",
      imageFetcher: null,
      labels: body.labels,
      fetcher: async () => {
        throw new Error("page fetcher should not run");
      },
    });
    assert.equal(direct.status, 0, direct.stderr);
    assert.equal(run.stdout, direct.stdout);
    const parsed = JSON.parse(run.stdout) as BreakdownResult;
    assert.equal(parsed.order.length, 10);
    assert.equal(parsed.change.some((item) => item.id === "title-frame"), false);
    const skeleton = parsed.change.find((item) => item.id === "script-skeleton-1");
    assert.ok(skeleton);
    assert.equal(skeleton.kind, "measured+judgment");
    assert.equal(skeleton.seen, 8);
    assert.equal(skeleton.of, 10);
    assert.deepEqual(skeleton.policy?.sections, ["Generic or Repetitive Content"]);
    assert.equal(skeleton.policy?.evidenceLevel, "official example");
    const premise = parsed.change.find((item) => item.id === "premise-1");
    assert.ok(premise);
    assert.equal(premise.kind, "judgment");
    assert.deepEqual(premise.policy?.sections, ["Generic or Repetitive Content", "Unsatisfying or Off-putting Content"]);
    assert.equal(premise.policy?.evidenceLevel, "official example");
    const signature = parsed.notToCopy.find((item) => item.id === "signature-1");
    assert.ok(signature);
    assert.equal(signature.kind, "judgment");
    assert.equal(signature.seen, 2);
    assert.equal(signature.of, 10);
    assert.deepEqual(signature.policy?.sections, ["Impersonation (Community Guidelines)"]);
    assert.equal(signature.policy?.evidenceLevel, "official example");
    for (const line of linesOf(parsed)) assert.deepEqual(line.quotes, []);
    assert.equal(run.stdout.includes(transcriptOf(idOf(1))), false);
    assert.equal(Object.hasOwn(parsed, "labels"), false);
    assert.equal(parsed.notMeasured.some((sentence) => sentence.includes("Characters, mascots, art style, logo and palette were not labelled")), false);
    const savedPath = join(dir, "breakdowns", `${CHANNEL}.json`);
    assert.equal(existsSync(savedPath), true);
    assert.equal(readFileSync(savedPath, "utf8"), run.stdout);
    const saved = JSON.parse(readFileSync(savedPath, "utf8")) as BreakdownResult;
    assert.equal(Object.hasOwn(saved, "labels"), false);
    const plain = await runCli(["--from", file, "--json", "--no-open", "--agent-labels", labelsFile], deps([]));
    assert.equal(plain.status, 0, plain.stderr);
    assert.equal(JSON.parse(plain.stdout).change.some((item: { id: string }) => item.id === "script-skeleton-1"), true);
  });
});

test("below the existing floors, and a smuggled window", async () => {
  await withCache(async (dir) => {
    const file = join(dir, "channel.json");
    writeFileSync(file, JSON.stringify(snapshot()));
    const four = join(dir, "four.json");
    writeFileSync(four, JSON.stringify({ labels: { beatOrder: Object.fromEntries([1, 2, 3, 4].map((n) => [idOf(n), "Open then close"])) } }));
    const fourRun = await runCli(["breakdown", "--from", file, "--json", "--no-open", "--agent-labels", four], deps([]));
    assert.equal(fourRun.status, 0, fourRun.stderr);
    const fourParsed = JSON.parse(fourRun.stdout) as BreakdownResult;
    assert.equal(fourParsed.change.some((item) => item.id.startsWith("script-skeleton-")), false);
    assert.equal(fourParsed.patternsTried, 1);

    const one = join(dir, "one.json");
    writeFileSync(one, JSON.stringify({ labels: { signature: { [idOf(1)]: "Mascot Pip" } } }));
    const oneRun = await runCli(["breakdown", "--from", file, "--json", "--no-open", "--agent-labels", one], deps([]));
    assert.equal(oneRun.status, 0, oneRun.stderr);
    const oneParsed = JSON.parse(oneRun.stdout) as BreakdownResult;
    assert.equal(oneParsed.notToCopy.some((item) => item.id.startsWith("signature-")), false);
    assert.equal(oneParsed.notMeasured.some((sentence) => sentence.includes("Characters, mascots, art style, logo and palette were not labelled")), false);

    const partial = join(dir, "partial.json");
    writeFileSync(partial, JSON.stringify(snapshot(false)));
    const onFive = join(dir, "five.json");
    writeFileSync(onFive, JSON.stringify({ labels: { beatOrder: Object.fromEntries(Array.from({ length: 5 }, (_, index) => [idOf(index + 1), "Open then close"])) } }));
    let reads = 0;
    const fiveRun = await runCli(["breakdown", "--from", partial, "--json", "--no-open", "--agent-labels", onFive], deps([], async (item) => {
      reads += 1;
      const n = Number(item.id.slice(4));
      if (n <= 5) return { kind: "text", text: transcriptOf(item.id) };
      return { kind: "status", status: "no captions" };
    }));
    assert.equal(fiveRun.status, 0, fiveRun.stderr);
    assert.equal(reads, 10);
    const fiveParsed = JSON.parse(fiveRun.stdout) as BreakdownResult;
    assert.equal(fiveParsed.transcriptsNotMeasured, "Not measured: transcripts for 5 of 10 selected videos. 6 needed.");
    assert.equal(fiveParsed.change.some((item) => item.id.startsWith("script-skeleton-")), false);

    const window = transcriptOf(idOf(1)).split(" ").slice(0, 5).join(" ");
    const smuggle = join(dir, "smuggle.json");
    writeFileSync(smuggle, JSON.stringify({ labels: { premise: Object.fromEntries(Array.from({ length: 8 }, (_, index) => [idOf(index + 1), window])) } }));
    const smuggled = await runCli(["breakdown", "--from", file, "--json", "--no-open", "--agent-labels", smuggle], deps([]));
    assert.equal(smuggled.status, 0, smuggled.stderr);
    const smuggledParsed = JSON.parse(smuggled.stdout) as BreakdownResult;
    assert.equal(smuggledParsed.change.some((item) => item.id.startsWith("premise-")), false);
    assert.equal(smuggled.stdout.includes(window), false);
    assert.equal(smuggled.stderr.includes(window), false);
    const saved = join(dir, "breakdowns", `${CHANNEL}.json`);
    assert.equal(readFileSync(saved, "utf8").includes(window), false);
  });
});

test("hook type, and a bad payload", async () => {
  await withCache(async (dir) => {
    const file = join(dir, "channel.json");
    writeFileSync(file, JSON.stringify(snapshot()));
    const hooked = join(dir, "hook.json");
    writeFileSync(hooked, JSON.stringify(payload(true)));
    const bad = join(dir, "bad.json");
    writeFileSync(bad, JSON.stringify({ labels: { readsOut: { [idOf(1)]: true } } }));
    const missing = join(dir, "missing-snapshot.json");
    const calls: string[] = [];
    const rejected = await runCli(["breakdown", "--from", missing, "--json", "--no-open", "--agent-labels", bad], deps(calls));
    assert.equal(rejected.status, 2);
    assert.equal(rejected.stdout, "");
    assert.equal(rejected.stderr, SHAPE(bad));
    assert.deepEqual(calls, []);
    assert.equal(existsSync(join(dir, "breakdowns")), false);
    assert.equal(existsSync(missing), false);
    const json = await runCli(["breakdown", "--from", file, "--json", "--no-open", "--agent-labels", hooked], deps([]));
    assert.equal(json.status, 0, json.stderr);
    const parsed = JSON.parse(json.stdout) as BreakdownResult;
    const idea = parsed.nextVideoIdeas?.ideas.find((item) => item.id === "hook:keep:questionEarly");
    assert.ok(idea);
    assert.equal(idea.kind, "hook");
    assert.equal(idea.sentence, undefined);
    const keep = parsed.keep.find((item) => item.id === "keep:questionEarly");
    assert.ok(keep);
    assert.match(keep.text, /in 8 of the 10 videos we read/);
    assert.equal(keep.provisional, true);
    assert.doesNotMatch(keep.text, /provisional/);
    const markdown = await runCli(["breakdown", "--from", file, "--no-open", "--agent-labels", hooked], deps([]));
    assert.equal(markdown.status, 0, markdown.stderr);
    assert.match(markdown.stdout, /Pattern(?: in the stronger videos)?: /);

    const plain = join(dir, "plain.json");
    writeFileSync(plain, JSON.stringify(payload(false)));
    const unmarked = await runCli(["breakdown", "--from", file, "--json", "--no-open", "--agent-labels", plain], deps([]));
    assert.equal(unmarked.status, 0, unmarked.stderr);
    const unmarkedParsed = JSON.parse(unmarked.stdout) as BreakdownResult;
    assert.equal((unmarkedParsed.nextVideoIdeas?.ideas ?? []).some((item) => item.kind === "hook"), false);

    const confirmDir = mkdtempSync(join(tmpdir(), "unbox-agent-labels-confirm-"));
    const previous = process.env.UNBOX_CACHE_DIR;
    process.env.UNBOX_CACHE_DIR = confirmDir;
    try {
      const fresh = join(confirmDir, "channel.json");
      writeFileSync(fresh, JSON.stringify(snapshot()));
      const paused = await runCli(["breakdown", "--from", fresh, "--confirm", "--agent-labels", hooked], deps([]));
      assert.equal(paused.status, 0, paused.stderr);
      assert.equal(existsSync(join(confirmDir, "breakdowns")), false);
    } finally {
      if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
      else process.env.UNBOX_CACHE_DIR = previous;
    }

    for (const command of ["channel", "video"]) {
      const callsFor: string[] = [];
      const other = await runCli([command, "--from", missing, "--agent-labels", hooked], deps(callsFor));
      assert.equal(other.status, 2);
      assert.equal(other.stderr, "--agent-labels belongs to the breakdown command.\n");
      assert.deepEqual(callsFor, []);
      assert.equal(existsSync(missing), false);
    }

    const help = await runCli(["--help"], deps([]));
    assert.equal(help.status, 0);
    assert.match(help.stdout, /--agent-labels/);
  });
});

test("MCP passes the same object and rejects a bad payload", async () => {
  await withCache(async (dir) => {
    const file = join(dir, "channel.json");
    writeFileSync(file, JSON.stringify(snapshot()));
    const previousFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      throw new Error("live fetch blocked in test");
    };
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const server = createMcpServer();
    const client = new Client({ name: "unbox-agent-labels-test", version: "0" });
    await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);
    try {
      const listed = await client.listTools();
      assert.deepEqual(
        listed.tools.map((tool) => tool.name).sort(),
        ["break_down_channel", "check_differentiation", "explain_signal", "teardown_channel", "teardown_video"],
      );
      const body = payload(true);
      const summary = toolText(await client.callTool({ name: "break_down_channel", arguments: { from: file, agentLabels: body } }));
      assert.equal(summary.isError, false);
      assert.equal(summary.text.includes('"keep":'), false);
      assert.match(summary.text, /## Next video ideas/);
      assert.match(summary.text, /Main question early, in 8 of the 10 videos we read/);
      assert.match(summary.text, /Pattern(?: in the stronger videos)?: /);
      assert.match(summary.text, /Script skeleton "Open then close"/);
      assert.equal(summary.text.includes("Same worry"), false);
      assert.match(summary.text, /Mascot Pip/);
      writeFileSync(join(dir, "mcp.json"), JSON.stringify(body));
      const again = await runCli(["breakdown", "--from", file, "--json", "--no-open", "--agent-labels", join(dir, "mcp.json")], deps([]));
      assert.equal(again.status, 0, again.stderr);
      const parsed = JSON.parse(again.stdout) as BreakdownResult;
      const first = parsed.change[0];
      assert.ok(first);
      assert.match(summary.text, new RegExp(first.text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));

      const paused = toolText(await client.callTool({ name: "break_down_channel", arguments: { from: file, confirm: true, agentLabels: body } }));
      assert.equal(paused.isError, false);
      assert.match(paused.text, /Paused before reading transcripts/);
      assert.equal(paused.text.includes("Card:"), false);

      const bad = toolText(
        await client.callTool({
          name: "break_down_channel",
          arguments: { from: join(dir, "missing.json"), agentLabels: { labels: { readsOut: { [idOf(1)]: true } } } },
        }),
      );
      assert.equal(bad.isError, true);
      assert.equal(bad.text, SHAPE("agentLabels"));
      assert.equal(existsSync(join(dir, "missing.json")), false);
    } finally {
      await client.close();
      globalThis.fetch = previousFetch;
    }
  });
});
