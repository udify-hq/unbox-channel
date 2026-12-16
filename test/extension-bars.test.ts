import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { Refused } from "../src/ingest/pages.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";
import { htmlWithLang, TRANSCRIPT_NOTE } from "../extension/panel.ts";
import { NO_BUTTON } from "../src/ingest/transcripts.ts";
import { runExtensionBreakdown } from "../extension/run.ts";
import type { TabApi } from "../extension/transcript-tab.ts";

const now = Date.parse("2026-11-30T12:00:00.000Z");

function video(id: string, durationSeconds: number, views: number): Video {
  return { id, title: `Title ${id}`, publishedAt: "2026-11-01T00:00:00.000Z", durationSeconds, views };
}

function snap(videos: Video[]): ChannelSnapshot {
  return {
    channel: { id: "UCfictionalBars000000001", title: "Fictional Bars", url: "https://channel.example/bars" },
    source: "file",
    fetchedAt: "2026-11-30T12:00:00.000Z",
    videos,
  };
}

function tabsFor(answer: unknown, urls?: (string | undefined)[]): TabApi & { created: number } {
  const state = { created: 0 };
  const api = {
    created: 0,
    tabs: {
      async create() {
        state.created += 1;
        api.created = state.created;
        return { id: state.created };
      },
      async update() {
        return {};
      },
      async get() {
        const url = urls?.[state.created - 1];
        return { status: "complete", ...(url ? { url } : {}) };
      },
      async remove() {},
      async sendMessage() {
        return answer;
      },
    },
  };
  return api;
}

describe("extension bars", { concurrency: 1 }, () => {
  it("refuses a second channel before anything is read", async () => {
    let called = false;
    const run = await runExtensionBreakdown({
      refs: ["@abc", "@def"],
      fetcher: async () => {
        called = true;
        throw new Error("read");
      },
    });
    assert.equal(run.status, 2);
    assert.equal(run.stderr, "The breakdown takes one channel. A second channel was given, and nothing was read.\n");
    assert.equal(called, false);
  });

  it("names the videos, prints the progress lines, and stays Not measured below the minimum", async () => {
    const previous = process.env.UNBOX_CACHE_DIR;
    process.env.UNBOX_CACHE_DIR = mkdtempSync(join(tmpdir(), "unbox-bars-"));
    const lines: string[] = [];
    try {
      const run = await runExtensionBreakdown({
        snapshot: snap([video("videoid0001", 600, 10)]),
        now,
        cache: false,
        fetcher: async () => ({ ok: true, status: 200, text: async () => "<!DOCTYPE html><html><body>ytInitialData</body></html>" }),
        imageFetcher: async () => new Uint8Array(),
        tabs: tabsFor({ reason: NO_BUTTON }, ["https://www.youtube.com/watch?v=videoid0001"]),
        onProgress: (line) => lines.push(line),
      });
      const progress = lines.join("");
      assert.match(progress, /Read transcript 1 of 1\. About \d+ transcript reads left\./);
      assert.match(progress, /Read preview frames 1 of 1/);
      assert.match(progress, /Reading transcripts: 1 of 1 \(opens each video in a background tab\)/);
      assert.equal(/second|minute|12 s|20 s/.test(progress), false);
      const text = `${run.stdout}\n${run.html ?? ""}`;
      assert.match(text, /Not measured/);
      assert.match(text, /No clear pattern/);
      assert.equal(run.json?.includes("nextVideoIdeas"), true);
      assert.equal((run.html ?? "").includes("<img"), false);
      assert.equal(run.stdout.includes("## Your channel"), false);
      assert.equal(readFileSync("extension/panel.ts", "utf8").includes("comment-themes"), false);
    } finally {
      if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
      else process.env.UNBOX_CACHE_DIR = previous;
    }
  });

  it("does not analyse a Shorts-only channel as long-form", async () => {
    const previous = process.env.UNBOX_CACHE_DIR;
    process.env.UNBOX_CACHE_DIR = mkdtempSync(join(tmpdir(), "unbox-shorts-"));
    try {
      const run = await runExtensionBreakdown({ snapshot: snap([video("shortvid001", 20, 10)]), now, cache: false, imageFetcher: null });
      assert.match(run.stdout, /Not measured: no long-form videos\./);
    } finally {
      if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
      else process.env.UNBOX_CACHE_DIR = previous;
    }
  });

  it("stops at the first refusal and does not retry", async () => {
    let calls = 0;
    const run = await runExtensionBreakdown({
      refs: ["@abc"],
      fetcher: async () => {
        calls += 1;
        throw new Refused("nope");
      },
    });
    assert.equal(calls, 1);
    assert.match(run.stderr, /YouTube stopped answering \(nope\)\. Nothing was retried\./);
    assert.equal(run.status, 2);
  });

  it("does not save a stale run or open another transcript tab", async () => {
    const previous = process.env.UNBOX_CACHE_DIR;
    process.env.UNBOX_CACHE_DIR = mkdtempSync(join(tmpdir(), "unbox-stale-"));
    const tabs = tabsFor({ reason: NO_BUTTON }, ["https://consent.youtube.com/m", "https://www.youtube.com/watch?v=videoid0002"]);
    try {
      const stopped = await runExtensionBreakdown({
        snapshot: snap([video("videoid0001", 600, 10), video("videoid0002", 700, 20)]),
        now,
        cache: false,
        imageFetcher: null,
        isCurrent: () => false,
        tabs,
      });
      assert.equal(tabs.created, 0);
      assert.equal(stopped.reportPath, undefined);
      assert.equal(stopped.html, undefined);

      const consent = tabsFor({ reason: NO_BUTTON }, ["https://consent.youtube.com/m", "https://www.youtube.com/watch?v=videoid0002"]);
      const run = await runExtensionBreakdown({
        snapshot: snap([video("videoid0001", 600, 10), video("videoid0002", 700, 20)]),
        now,
        cache: false,
        imageFetcher: null,
        tabs: consent,
      });
      assert.equal(consent.created, 1);
      assert.match(run.stderr, /Nothing was retried/);
    } finally {
      if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
      else process.env.UNBOX_CACHE_DIR = previous;
    }
  });

  it("offers EN and VI from the HTML it built, and says a signed-in tab may add watch history", () => {
    const panel = readFileSync("extension/panel.html", "utf8");
    const options = readFileSync("extension/options.html", "utf8");
    const source = readFileSync("extension/panel.ts", "utf8");
    const explain = readFileSync("src/explain.ts", "utf8");
    assert.equal(panel.includes(">EN<"), true);
    assert.equal(panel.includes(">VI<"), true);
    assert.equal(panel.includes("Open full report"), true);
    assert.equal(panel.includes(">.md<"), true);
    assert.equal(panel.includes(">.json<"), true);
    assert.equal(panel.includes(TRANSCRIPT_NOTE), true);
    assert.equal(options.includes(TRANSCRIPT_NOTE), true);
    assert.equal(/udify/i.test(panel + options + readFileSync("extension/manifest.json", "utf8")), false);
    assert.equal(source.includes("child_process"), false);
    assert.equal(source.includes("dist/cli"), false);
    assert.equal(explain.includes("side panel"), false);
    const html = '<input type="radio" name="unbox-lang" id="lang-en" checked><input type="radio" name="unbox-lang" id="lang-vi">';
    const vi = htmlWithLang(html, "vi");
    assert.equal(vi.includes('id="lang-vi" checked'), true);
    assert.equal(vi.includes('id="lang-en" checked'), false);
    assert.equal(htmlWithLang(vi, "en").includes('id="lang-en" checked'), true);
  });
});
