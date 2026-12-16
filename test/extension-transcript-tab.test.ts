import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { NO_BUTTON } from "../src/ingest/transcripts.ts";
import { answerTranscript, isWatchUrl, PAGE_BUDGET, TRANSCRIPT_TYPE } from "../extension/transcript-page-core.ts";
import { openTabReader, TAB_REFUSAL, type TabApi } from "../extension/transcript-tab.ts";
import { ensureExtensionBuild } from "./extension-build.ts";

const watch = "https://www.youtube.com/watch?v=abcdefghijk";

describe("transcript tab", () => {
  it("reads a watch page for this extension and pauses it", async () => {
    let paused = 0;
    let waited = 0;
    const answer = await answerTranscript({ type: TRANSCRIPT_TYPE }, { id: "ext" }, "ext", {
      href: () => watch,
      ready: () => true,
      pauseVideos: () => {
        paused += 1;
      },
      press: async (waitMs) => {
        waited = waitMs;
        return true;
      },
      rows: () => [{ stamp: "0:01", text: "Hello there" }],
      gate: () => undefined,
      sleep: async () => {},
      now: () => 0,
    });
    assert.deepEqual(answer, { rows: [{ stamp: "0:01", text: "Hello there" }] });
    assert.equal(paused > 0, true);
    assert.equal(waited, 12_000);
    assert.equal(PAGE_BUDGET.buttonMs, 12_000);
    assert.equal(await answerTranscript({ type: "other" }, { id: "ext" }, "ext", { href: () => watch, ready: () => true, pauseVideos: () => {}, press: async () => false, rows: () => [], gate: () => undefined, sleep: async () => {}, now: () => 0 }), undefined);
    assert.equal(await answerTranscript({ type: TRANSCRIPT_TYPE }, { id: "other" }, "ext", { href: () => watch, ready: () => true, pauseVideos: () => {}, press: async () => false, rows: () => [], gate: () => undefined, sleep: async () => {}, now: () => 0 }), undefined);
    assert.equal(isWatchUrl("https://www.youtube.com/feed/history"), false);
    assert.equal(await answerTranscript({ type: TRANSCRIPT_TYPE }, { id: "ext" }, "ext", { href: () => "https://www.youtube.com/feed/history", ready: () => true, pauseVideos: () => {}, press: async () => false, rows: () => [], gate: () => undefined, sleep: async () => {}, now: () => 0 }), undefined);
  });

  it("counts a ready page with no transcript button as no captions", async () => {
    const answer = await answerTranscript({ type: TRANSCRIPT_TYPE }, { id: "ext" }, "ext", {
      href: () => watch,
      ready: () => true,
      pauseVideos: () => {},
      press: async () => false,
      rows: () => [],
      gate: () => undefined,
      sleep: async () => {},
      now: () => 0,
    });
    assert.deepEqual(answer, { reason: NO_BUTTON });
    assert.equal(NO_BUTTON, "the page has no transcript button");
  });

  it("opens one muted inactive tab and closes it on success, timeout, failure and a stale run", async () => {
    const removed: number[] = [];
    const created: { url: string; active: boolean }[] = [];
    let muted = false;
    const api = {
      tabs: {
        async create(props: { url: string; active: boolean }) {
          created.push(props);
          return { id: created.length };
        },
        async update(_id: number, props: { muted: boolean }) {
          muted = props.muted;
        },
        async get() {
          return { status: "complete", url: watch };
        },
        async remove(id: number) {
          removed.push(id);
        },
        async sendMessage() {
          return { rows: [{ stamp: "0:02", text: "A spoken line" }] };
        },
      },
    } as TabApi;
    let now = 1_000;
    const sleeps: number[] = [];
    const reader = openTabReader(api, {
      isCurrent: () => true,
      now: () => now,
      sleep: async (ms) => {
        sleeps.push(ms);
        now += ms;
      },
    });
    const first = await reader.read("abcdefghijk");
    const second = await reader.read("abcdefghijk");
    assert.equal(first.segments?.[0]?.text.includes("spoken"), true);
    assert.equal(second.segments?.length, 1);
    assert.equal(created.every((tab) => tab.active === false), true);
    assert.equal(muted, true);
    assert.equal(removed.length, 2);
    assert.equal(sleeps.includes(1_500), true);

    let calls = 0;
    const failing = openTabReader({
      tabs: {
        ...api.tabs,
        async sendMessage() {
          calls += 1;
          throw new Error("Receiving end does not exist.");
        },
      },
    }, { isCurrent: () => true, now: () => 0, sleep: async () => {} });
    const failed = await failing.read("abcdefghijk");
    assert.equal(calls, 1);
    assert.equal(failed.segments, undefined);
    assert.notEqual(failed.reason, NO_BUTTON);
    assert.match(failed.reason ?? "", /Receiving end does not exist/);

    let clock = 0;
    const timingOut = openTabReader({
      tabs: {
        ...api.tabs,
        async sendMessage() {
          return new Promise(() => {});
        },
        async remove(id: number) {
          removed.push(id);
        },
      },
    }, {
      isCurrent: () => true,
      timeoutMs: 20_000,
      now: () => clock,
      sleep: async (ms) => {
        clock += ms;
      },
    });
    const before = removed.length;
    const timed = await timingOut.read("abcdefghijk");
    assert.match(timed.reason ?? "", /did not answer in time/);
    assert.notEqual(timed.reason, NO_BUTTON);
    assert.equal(removed.length > before, true);

    let opened = false;
    const stale = openTabReader({
      tabs: {
        ...api.tabs,
        async create() {
          opened = true;
          return { id: 9 };
        },
      },
    }, { isCurrent: () => false, now: () => 0, sleep: async () => {} });
    const stopped = await stale.read("abcdefghijk");
    assert.equal(opened, false);
    assert.match(stopped.reason ?? "", /stopped/);

    const removedOnStale: number[] = [];
    let current = true;
    const mid = openTabReader({
      tabs: {
        async create() {
          return { id: 4 };
        },
        async update() {},
        async get() {
          current = false;
          return { status: "complete", url: watch };
        },
        async remove(id: number) {
          removedOnStale.push(id);
        },
        async sendMessage() {
          throw new Error("should not be asked");
        },
      },
    }, { isCurrent: () => current, now: () => 0, sleep: async () => {} });
    const midRead = await mid.read("abcdefghijk");
    assert.match(midRead.reason ?? "", /stopped/);
    assert.deepEqual(removedOnStale, [4]);

    const consent = openTabReader({
      tabs: {
        async create() {
          return { id: 5 };
        },
        async update() {},
        async get() {
          return { status: "complete", url: "https://consent.youtube.com/m" };
        },
        async remove() {},
        async sendMessage() {
          throw new Error("should not be asked");
        },
      },
    }, { isCurrent: () => true, now: () => 0, sleep: async () => {} });
    const refused = await consent.read("abcdefghijk");
    assert.equal(refused.reason, TAB_REFUSAL);
  });

  it("keeps the CLI reader in transcripts.ts and out of the bundle", () => {
    const source = readFileSync("src/ingest/transcripts.ts", "utf8");
    assert.match(source, /temporary profile/);
    assert.match(source, /chromium\.launch/);
    ensureExtensionBuild();
    const built = readFileSync("dist-extension/chromium/panel.js", "utf8");
    assert.equal(built.includes("chromium.launch"), false);
    const worker = readFileSync("extension/background.ts", "utf8");
    assert.equal(worker.includes("runExtensionBreakdown"), false);
    assert.equal(worker.includes("setInterval"), false);
  });
});
