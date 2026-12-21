// Issue #32. Channels, videos and titles here are fictional. No test contacts YouTube.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { runCli } from "../src/cli.ts";
import { cachePut } from "../src/ingest/cache.ts";
import { Refused, type PageFetcher } from "../src/ingest/pages.ts";
import { openerCommand } from "../src/open-report.ts";
import { VERSION } from "../src/version.ts";
import type { ChannelSnapshot, TranscriptSegment, Video } from "../src/types.ts";

const NOW = Date.parse("2026-06-01T00:00:00.000Z");
const CHANNEL = "UCfictional0000000000000";
const TITLE = "Fictional Lantern Bench";
const idOf = (n: number) => `fict${String(n).padStart(7, "0")}`;
const words = (id: string) => Array.from({ length: 20 }, (_, index) => `${id}w${index}`).join(" ");

const video = (n: number, views: number, transcript = false): Video => ({
  id: idOf(n),
  title: `How you fix a lantern ${n}`,
  durationSeconds: 600,
  views,
  publishedAt: "2026-05-01T00:00:00.000Z",
  ...(transcript ? { transcript: words(idOf(n)) } : {}),
});

const snapshot = (transcripts = false): ChannelSnapshot => ({
  channel: { id: CHANNEL, title: TITLE },
  source: "file",
  fetchedAt: "2026-06-01T00:00:00.000Z",
  videos: [video(1, 9_000, transcripts), video(2, 1_000, transcripts)],
});

const pages = (calls: string[]): PageFetcher => async (url) => {
  calls.push(url);
  const body = url.includes("/feeds/") ? FEED : `<link rel="canonical" href="https://www.youtube.com/channel/${CHANNEL}">`;
  return { ok: true, status: 200, text: async () => body };
};

const FEED = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/" xmlns="http://www.w3.org/2005/Atom">
 <yt:channelId>${CHANNEL.slice(2)}</yt:channelId>
 <title>${TITLE}</title>
 <entry>
  <yt:videoId>abcdefghijk</yt:videoId>
  <title>How you fix a lantern</title>
  <published>2026-05-01T00:00:00+00:00</published>
  <media:group><media:description>Fictional</media:description><media:community><media:statistics views="10"/></media:community></media:group>
 </entry>
</feed>`;

async function withCache<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "unbox-one-"));
  const previous = process.env.UNBOX_CACHE_DIR;
  process.env.UNBOX_CACHE_DIR = dir;
  try {
    return await fn(dir);
  } finally {
    if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
    else process.env.UNBOX_CACHE_DIR = previous;
  }
}

const silent = { write: () => {}, writeError: () => {} };

test("the opener passes the saved path as one argument and does not build a shell command", () => {
  const file = "/tmp/UCfictional0000000000000-2026-06-01.html";
  assert.deepEqual(openerCommand("linux", file), { command: "xdg-open", args: [file] });
  assert.deepEqual(openerCommand("darwin", file), { command: "open", args: [file] });
  const win = openerCommand("win32", file);
  assert.equal(win.command, "cmd.exe");
  assert.deepEqual(win.args, ["/c", "start", "", file]);
  assert.equal(win.args[3], file);
  const source = readFileSync(new URL("../src/open-report.ts", import.meta.url), "utf8");
  assert.match(source, /shell:\s*false/);
  assert.doesNotMatch(source, /start ""/);
});

test("a handle with no command runs the breakdown, and no argument prints help", async () => {
  await withCache(async () => {
    const calls: string[] = [];
    const opened: string[] = [];
    const fetcher: PageFetcher = async (url) => {
      calls.push(url);
      const body = url.includes("/feeds/") ? FEED : `<link rel="canonical" href="https://www.youtube.com/channel/${CHANNEL}">`;
      return { ok: true, status: 200, text: async () => body };
    };
    const run = await runCli(["@FictionalBench"], {
      ...silent,
      fetcher,
      apiKey: "",
      now: NOW,
      probeChrome: async () => "found",
      openReport: (file) => {
        opened.push(file);
      },
      fetchTranscript: async () => ({ kind: "status", status: "no captions" }),
      imageFetcher: null,
    });
    assert.equal(run.status, 0, run.stderr);
    assert.equal(calls.length, 2);
    assert.doesNotMatch(run.stdout, /Usage:/);
    assert.match(run.stdout, new RegExp(TITLE));
    assert.match(run.stdout, /# Channel teardown:/);
    assert.ok(run.stdout.indexOf("# Channel teardown:") < run.stdout.indexOf("Selected for a breakdown"));
    assert.equal(opened.length, 1);
    assert.match(opened[0]!, /UCfictional0000000000000-/);

    const bare = await runCli([], silent);
    assert.equal(bare.status, 2);
    assert.match(bare.stdout, /Usage:/);
    assert.match(bare.stdout, /The default command is the breakdown/);
    assert.doesNotMatch(bare.stdout, /not the default command/);

    const jsonOnly = await runCli(["--json"], silent);
    assert.equal(jsonOnly.status, 2);
    assert.match(jsonOnly.stdout, /Usage:/);
  });
});

test("the breakdown prints R1, then the list, then the requests-left line", async () => {
  await withCache(async (dir) => {
    const file = join(dir, "channel.json");
    writeFileSync(file, JSON.stringify(snapshot()));
    const segments: TranscriptSegment[] = [{ startSeconds: 1, text: words(idOf(2)) }];
    cachePut("transcripts", idOf(2), JSON.stringify({ version: 1, readAt: "2026-06-01T00:00:00.000Z", source: "captions", segments }));
    const calls: string[] = [];
    let stdoutAtRead = "";
    const out: string[] = [];
    const run = await runCli(["breakdown", "--from", file], {
      write: (text) => {
        out.push(text);
      },
      writeError: () => {},
      now: NOW,
      apiKey: "",
      probeChrome: async () => "found",
      openReport: () => {},
      imageFetcher: null,
      fetchTranscript: async (item) => {
        calls.push(item.id);
        stdoutAtRead = out.join("");
        return { kind: "status", status: "no captions" };
      },
      fetcher: async () => {
        throw new Error("page fetcher should not run");
      },
    });
    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual(calls, [idOf(1)]);
    assert.match(stdoutAtRead, /# Channel teardown:/);
    assert.match(stdoutAtRead, /Selected for a breakdown/);
    assert.ok(stdoutAtRead.indexOf("# Channel teardown:") < stdoutAtRead.indexOf("Selected for a breakdown"));
    assert.doesNotMatch(stdoutAtRead, /## What drives views/);
    assert.match(run.stderr, /Read transcript 1 of 2\.\n/);
    assert.match(run.stderr, /Read transcript 2 of 2\.\n/);
    assert.match(run.stdout, /## What drives views/);
    assert.match(run.stdout, /Title: Direct "you" \(2 of 2\)/);
  });
});

test("channel does not open, confirm writes nothing, no-open and json follow the open rules", async () => {
  await withCache(async (dir) => {
    const file = join(dir, "channel.json");
    writeFileSync(file, JSON.stringify(snapshot()));
    const opened: string[] = [];
    const base = {
      ...silent,
      now: NOW,
      apiKey: "",
      probeChrome: async () => "found" as const,
      openReport: (path: string) => {
        opened.push(path);
      },
      imageFetcher: null as null,
      fetchTranscript: async () => ({ kind: "status" as const, status: "no captions" as const }),
    };
    const channel = await runCli(["channel", "--from", file], base);
    assert.equal(channel.status, 0, channel.stderr);
    assert.doesNotMatch(channel.stdout, /## What drives views/);
    assert.equal(opened.length, 0);
    const reportDir = join(dir, "reports");
    const beforeConfirm = readdirSync(reportDir).map((name) => [name, readFileSync(join(reportDir, name), "utf8")] as const);

    const confirmed = await runCli(["--from", file, "--confirm"], base);
    assert.equal(confirmed.status, 0, confirmed.stderr);
    assert.match(confirmed.stdout, /# Channel teardown:/);
    assert.match(confirmed.stdout, /Selected for a breakdown/);
    assert.match(confirmed.stderr, /Paused before reading transcripts/);
    assert.doesNotMatch(confirmed.stdout, /## What drives views/);
    assert.equal(opened.length, 0);
    assert.equal(existsSync(join(dir, "breakdowns")), false);
    const afterConfirm = readdirSync(reportDir).map((name) => [name, readFileSync(join(reportDir, name), "utf8")] as const);
    assert.deepEqual(afterConfirm, beforeConfirm);

    const closed = await runCli(["--from", file, "--no-open"], base);
    assert.equal(closed.status, 0, closed.stderr);
    assert.match(closed.stderr, /Report: /);
    assert.equal(opened.length, 0);
    assert.equal(existsSync(join(dir, "reports")), true);

    opened.length = 0;
    const thrown = await runCli(["breakdown", "--from", file], {
      ...base,
      openReport: () => {
        throw new Error("no display");
      },
    });
    assert.equal(thrown.status, 0, thrown.stderr);
    assert.match(thrown.stderr, /Report: /);
    assert.match(thrown.stderr, /Could not open .+ \(no display\)\. The report is saved\./);

    const json = await runCli(["--from", file, "--json"], base);
    assert.equal(json.status, 0, json.stderr);
    assert.equal(opened.length, 0);
    assert.match(json.stderr, /Report: /);
    const parsed = JSON.parse(json.stdout) as {
      keep: { text: string; quotes: unknown[] }[];
      change: { quotes: unknown[] }[];
      notToCopy: { quotes: unknown[] }[];
    };
    assert.match(parsed.keep[0]!.text, /\(2 of 2\)/);
    for (const line of [...parsed.keep, ...parsed.change, ...parsed.notToCopy]) assert.deepEqual(line.quotes, []);
    assert.doesNotMatch(json.stdout, /Report: /);
  });
});

test("the HTML file keeps English breakdown lines and shows the count once", async () => {
  await withCache(async (dir) => {
    const file = join(dir, "channel.json");
    writeFileSync(file, JSON.stringify(snapshot()));
    const run = await runCli(["--from", file, "--no-open"], {
      ...silent,
      now: NOW,
      apiKey: "",
      probeChrome: async () => "found",
      imageFetcher: null,
      fetchTranscript: async () => ({ kind: "status", status: "no captions" }),
    });
    assert.equal(run.status, 0, run.stderr);
    const reportLine = run.stderr.split("\n").find((line) => line.startsWith("Report: "));
    assert.ok(reportLine);
    const html = readFileSync(reportLine.slice("Report: ".length), "utf8");
    const phrases = [...html.matchAll(/<span class="text">([^<]*)<\/span>/g)].map((match) => match[1] ?? "");
    assert.ok(phrases.some((phrase) => phrase.includes("Title: Direct")));
    assert.ok(phrases.every((phrase) => !phrase.includes("seen in 2 of 2")));
    assert.match(html, /<b>2 of 2<\/b>/);
    assert.match(html, /<b>2 trên 2<\/b>/);
    const vi = html.slice(html.indexOf('<div class="vi"'));
    assert.match(vi, /Tiêu đề: Gọi thẳng người xem/);
    assert.doesNotMatch(vi, /Titles address the viewer|Titles talk to the viewer/);
    assert.doesNotMatch(html, /channel breakdown from transcripts/);
    assert.doesNotMatch(html, /phân tích kênh từ transcript/);
  });
});

test("the English and Vietnamese cards both keep the count beside the recurrence mark", async () => {
  await withCache(async (dir) => {
    const file = join(dir, "channel.json");
    writeFileSync(file, JSON.stringify(snapshot()));
    const run = await runCli(["--from", file, "--no-open"], {
      ...silent,
      now: NOW,
      apiKey: "",
      probeChrome: async () => "found",
      imageFetcher: null,
      fetchTranscript: async () => ({ kind: "status", status: "no captions" }),
    });
    assert.equal(run.status, 0, run.stderr);
    const reportLine = run.stderr.split("\n").find((line) => line.startsWith("Report: "));
    assert.ok(reportLine);
    const html = readFileSync(reportLine.slice("Report: ".length), "utf8");
    const enAt = html.indexOf('<div class="en" lang="en">');
    const viAt = html.indexOf('<div class="vi" lang="vi">');
    // The lead repeated the cards, so the page shows each line once, in its card, with its count beside it.
    assert.doesNotMatch(html, /<p class="lead">/);
    const viCards = [...html.slice(viAt).matchAll(/<span class="text">([^<]*)<\/span>/g)].map((match) => match[1] ?? "");
    assert.ok(viCards.some((phrase) => /Gọi thẳng người xem/.test(phrase)), viCards.join(" | "));
    assert.ok(viCards.every((phrase) => !/Titles|provisional|Hay gặp hơn/.test(phrase)));
    assert.match(html.slice(enAt, viAt), /<b>2 of 2<\/b>/);
    assert.match(html.slice(viAt), /<b>2 trên 2<\/b>/);
    const phrases = [...html.matchAll(/<span class="text">([^<]*)<\/span>/g)].map((match) => match[1] ?? "");
    assert.ok(phrases.some((phrase) => phrase.includes("Title: Direct")));
    assert.ok(phrases.every((phrase) => !phrase.includes("seen in 2 of 2")));
  });
});

test("a finished breakdown with no keep line and no change line does not fall back to traits", async () => {
  await withCache(async (dir) => {
    const file = join(dir, "channel.json");
    const high = new Set([8, 15, 22, 29, 36, 43]);
    const day = 86_400_000;
    const quiet: ChannelSnapshot = {
      channel: { id: CHANNEL, title: TITLE },
      source: "file",
      fetchedAt: "2026-06-01T00:00:00.000Z",
      videos: Array.from({ length: 60 }, (_, i): Video => ({
        id: idOf(i + 1),
        title: high.has(i) ? `${3 + (i % 5)} lamp${i}` : `lamp${i}`,
        durationSeconds: 600,
        views: high.has(i) ? 50_000 : 10_000,
        publishedAt: new Date(NOW - (40 + 7 * i) * day).toISOString(),
      })),
    };
    writeFileSync(file, JSON.stringify(quiet));
    const run = await runCli(["--from", file, "--no-open"], {
      ...silent,
      now: NOW,
      apiKey: "",
      probeChrome: async () => "found",
      imageFetcher: null,
      fetchTranscript: async () => ({ kind: "status", status: "no captions" }),
      fetcher: async () => {
        throw new Error("page fetcher should not run");
      },
    });
    assert.equal(run.status, 0, run.stderr);
    const keepPart = run.stdout.slice(run.stdout.indexOf("## What drives views"), run.stdout.indexOf("## Channel playbook"));
    const changePart = run.stdout.slice(run.stdout.indexOf("## Channel playbook"), run.stdout.indexOf("## Next video ideas"));
    assert.match(keepPart, /No clear pattern\./);
    assert.doesNotMatch(keepPart, /^- /m);
    assert.match(changePart, /No playbook line\./);
    assert.doesNotMatch(changePart, /^- /m);
    assert.match(run.stdout, /more common among top videos \(provisional\)/);
    const reportLine = run.stderr.split("\n").find((line) => line.startsWith("Report: "));
    assert.ok(reportLine);
    const html = readFileSync(reportLine.slice("Report: ".length), "utf8");
    const enAt = html.indexOf('<div class="en" lang="en">');
    const viAt = html.indexOf('<div class="vi" lang="vi">');
    const en = html.slice(enAt, viAt);
    // An empty "What drives views" is not drawn; About says why, and no trait card fills it.
    assert.doesNotMatch(en, /<details class="col keep"/);
    const about = en.slice(en.indexOf('class="section about"'));
    assert.match(about, /<b>What drives views<\/b>: No clear pattern among top videos yet\./);
    const cards = [...en.matchAll(/<span class="text">([^<]*)<\/span>/g)].map((match) => match[1] ?? "");
    assert.ok(cards.every((phrase) => !phrase.includes("Contains a number")), cards.join(" | "));
    assert.doesNotMatch(html, /channel breakdown from transcripts/);
    assert.doesNotMatch(html, /phân tích kênh từ transcript/);
  });
});

test("node below 22 stops before a read, a missing Chrome does not, and the first refusal is not retried", async () => {
  await withCache(async () => {
    let fetches = 0;
    let probes = 0;
    const fetcher: PageFetcher = async () => {
      fetches += 1;
      return { ok: true, status: 200, text: async () => FEED };
    };
    const blocked = await runCli(["@FictionalBench"], {
      ...silent,
      nodeVersion: "21.9.0",
      fetcher,
      apiKey: "",
      probeChrome: async () => {
        probes += 1;
        return "found";
      },
    });
    assert.equal(blocked.status, 2);
    assert.match(blocked.stderr, /Node 21\.9\.0 is below 22\. Unbox needs Node 22 or later\./);
    assert.equal(fetches, 0);
    assert.equal(probes, 0);

    const lookedUp: string[] = [];
    const missing = await runCli(["@FictionalBench"], {
      ...silent,
      nodeVersion: "22.0.0",
      fetcher: pages(lookedUp),
      apiKey: "",
      now: NOW,
      probeChrome: async () => "missing",
      openReport: () => {},
      fetchTranscript: async () => ({ kind: "status", status: "no captions" }),
      imageFetcher: null,
    });
    assert.equal(missing.status, 0, missing.stderr);
    assert.match(missing.stderr, /Google Chrome was not found on this machine\. The transcript panel will not be read\. A public caption track and this machine's cache still are\./);
    assert.equal(lookedUp.length, 2);
    assert.doesNotMatch(missing.stderr, /Node 22\.0\.0/);

    let refused = 0;
    const stopped = await runCli(["@FictionalBench"], {
      ...silent,
      fetcher: async () => {
        refused += 1;
        throw new Refused("YouTube answered HTTP 429.");
      },
      apiKey: "",
      probeChrome: async () => "found",
    });
    assert.equal(stopped.status, 2);
    assert.match(stopped.stderr, /YouTube stopped answering \(YouTube answered HTTP 429\.\)\. Nothing was retried\./);
    assert.equal(refused, 1);

    let secondReads = 0;
    const two = await runCli(["@FictionalOne", "@FictionalTwo"], {
      ...silent,
      fetcher: async () => {
        secondReads += 1;
        throw new Error("read");
      },
      probeChrome: async () => "found",
    });
    assert.equal(two.status, 2);
    assert.match(two.stderr, /one channel/);
    assert.match(two.stderr, /nothing was read/i);
    assert.equal(two.stdout, "");
    assert.equal(secondReads, 0);
  });
});

test("setup prints the machine lines, does not read YouTube, and rejects a channel", async () => {
  await withCache(async () => {
    let fetches = 0;
    let probes = 0;
    const secret = "sekret-key-xyz";
    const ready = await runCli(["setup"], {
      ...silent,
      nodeVersion: "22.18.0",
      apiKey: secret,
      probeChrome: async () => {
        probes += 1;
        return "found";
      },
      fetcher: async () => {
        fetches += 1;
        throw new Error("read");
      },
    });
    assert.equal(ready.status, 0, ready.stderr);
    assert.match(ready.stdout, /Node 22\.18\.0\./);
    assert.match(ready.stdout, /Google Chrome was found\./);
    assert.match(ready.stdout, /YOUTUBE_API_KEY is set\. It is not sent to a check request\./);
    assert.match(ready.stdout, /YouTube: not checked here\. A run with a channel checks it on the first read\./);
    assert.equal(ready.stdout.includes(secret), false);
    assert.equal(ready.stderr.includes(secret), false);
    assert.equal(probes, 1);
    assert.equal(fetches, 0);

    const unset = await runCli(["setup"], {
      ...silent,
      nodeVersion: "22.18.0",
      apiKey: "  ",
      probeChrome: async () => "missing",
    });
    assert.equal(unset.status, 0, unset.stderr);
    assert.match(unset.stdout, /YOUTUBE_API_KEY is not set\. The key is optional\./);
    assert.match(unset.stdout, /Google Chrome was not found on this machine/);

    const extra = await runCli(["setup", "@FictionalBench"], {
      ...silent,
      fetcher: async () => {
        fetches += 1;
        throw new Error("read");
      },
      probeChrome: async () => {
        probes += 1;
        return "found";
      },
    });
    assert.equal(extra.status, 2);
    assert.match(extra.stderr, /setup does not take a channel/);
    assert.match(extra.stderr, /Nothing was read/);
    assert.equal(fetches, 0);

    const old = await runCli(["setup"], { ...silent, nodeVersion: "20.0.0", probeChrome: async () => "found" });
    assert.equal(old.status, 2);
    assert.match(old.stderr, /Node 20\.0\.0 is below 22/);
  });
});

test("break_down_channel returns the chat summary and the card and does not open", async () => {
  await withCache(async (dir) => {
    const file = join(dir, "channel.json");
    writeFileSync(file, JSON.stringify(snapshot(true)));
    const block = join(dir, "block-live.mjs");
    writeFileSync(block, "globalThis.fetch = async () => { throw new Error('live fetch blocked in test'); };\n");
    const env: Record<string, string> = {};
    for (const [key, value] of Object.entries(process.env)) if (value !== undefined) env[key] = value;
    env.UNBOX_CACHE_DIR = dir;
    env.NODE_OPTIONS = `${process.env.NODE_OPTIONS ?? ""} --import ${block}`.trim();
    delete env.YOUTUBE_API_KEY;
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL("../src/cli.ts", import.meta.url)), "mcp"],
      cwd: fileURLToPath(new URL("..", import.meta.url)),
      env,
      stderr: "pipe",
    });
    transport.stderr?.on("data", () => {});
    const client = new Client({ name: "unbox-one-command-test", version: "0" });
    await client.connect(transport);
    try {
      const listed = await client.listTools();
      const names = listed.tools.map((tool) => tool.name).sort();
      assert.deepEqual(names, ["break_down_channel", "check_differentiation", "explain_signal", "teardown_channel", "teardown_video"]);
      const result = await client.callTool({ name: "break_down_channel", arguments: { from: file, noOpen: true } });
      assert.equal(result.isError, undefined);
      assert.ok("content" in result && Array.isArray(result.content));
      const block = result.content[0];
      assert.ok(block && block.type === "text" && "text" in block);
      assert.ok(block.text.startsWith("Unbox channel breakdown · "));
      assert.match(block.text, /Title: Direct "you"/);
      assert.match(block.text, /Title: Direct "you" \(2 of 2\)/);
      assert.match(block.text, /^Report: /m);
      assert.match(block.text, /^Card: /m);
      assert.doesNotMatch(block.text, /"keep":/);
      const image = result.content.find((item) => item.type === "image");
      assert.ok(image && image.type === "image" && image.mimeType === "image/png");
      const channel = await client.callTool({ name: "teardown_channel", arguments: { from: [file] } });
      assert.ok("content" in channel && Array.isArray(channel.content));
      const channelBlock = channel.content[0];
      assert.ok(channelBlock && channelBlock.type === "text" && "text" in channelBlock);
      assert.equal(JSON.parse(channelBlock.text).channel.title, TITLE);
      assert.doesNotMatch(channelBlock.text, /Report: /);
    } finally {
      await client.close();
    }
  });
});

test("a live ref and --from together reads nothing", async () => {
  await withCache(async (dir) => {
    const file = join(dir, "channel.json");
    writeFileSync(file, JSON.stringify(snapshot()));
    let fetches = 0;
    const run = await runCli(["breakdown", "--from", file, "@FictionalBench"], {
      ...silent,
      fetcher: async () => {
        fetches += 1;
        throw new Error("should not fetch");
      },
      probeChrome: async () => "found",
    });
    assert.equal(run.status, 2);
    assert.match(run.stderr, /Give a channel, or --from <snapshot\.json>, not both\. Nothing was read\./);
    assert.equal(run.stdout, "");
    assert.equal(fetches, 0);
  });
});

test("a second breakdown reuses the transcript cache, including after --drop", async () => {
  await withCache(async (dir) => {
    const file = join(dir, "channel.json");
    writeFileSync(file, JSON.stringify(snapshot()));
    const cached = (n: number) =>
      JSON.stringify({
        version: 1,
        readAt: "2026-06-01T00:00:00.000Z",
        source: "captions",
        segments: [{ text: words(idOf(n)), startSeconds: 0 }],
      });
    cachePut("transcripts", idOf(1), cached(1));
    cachePut("transcripts", idOf(2), cached(2));
    const calls: string[] = [];
    const base = {
      ...silent,
      now: NOW,
      apiKey: "",
      probeChrome: async () => "found" as const,
      imageFetcher: null,
      fetchTranscript: async (item: Video) => {
        calls.push(item.id);
        return { kind: "status" as const, status: "no captions" as const };
      },
    };
    const first = await runCli(["breakdown", "--from", file, "--no-open"], base);
    assert.equal(first.status, 0, first.stderr);
    assert.deepEqual(calls, []);
    assert.match(first.stderr, /Read transcript 1 of 2\.\n/);
    assert.match(first.stderr, /Read transcript 2 of 2\.\n/);

    const dropped = await runCli(["breakdown", "--from", file, "--drop", "1", "--no-open"], base);
    assert.equal(dropped.status, 0, dropped.stderr);
    assert.deepEqual(calls, []);
    assert.match(dropped.stderr, /Read transcript 1 of 1\.\n/);
    const selected = dropped.stdout.slice(dropped.stdout.indexOf("Selected for a breakdown"));
    assert.equal(selected.includes(idOf(1)), false);
    assert.match(selected, new RegExp(idOf(2)));
  });
});

test("the channel-breakdown skill returns the chat summary unchanged", () => {
  const skill = readFileSync(new URL("../skills/channel-breakdown/SKILL.md", import.meta.url), "utf8");
  assert.match(skill, /When someone asks for a breakdown, call `break_down_channel`\. Return the tool's summary unchanged\./);
});

test("the package version is 0.6.0", () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string };
  assert.equal(pkg.version, "0.6.0");
  assert.equal(VERSION, "0.6.0");
});
