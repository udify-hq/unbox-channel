import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Refused } from "../src/ingest/pages.ts";
import { answerRelay, isRelayUrl, RELAY_TYPE } from "../extension/page-relay-core.ts";
import { closeHelperTab, HELPER_TAB_URL, NO_YOUTUBE_TAB, RELOAD_YOUTUBE_TAB, relayFetch } from "../extension/relay-fetch.ts";
import { createRoutedFetch, PACE_MS } from "../extension/paced-fetch.ts";
import type { ExtensionApi } from "../extension/browser.ts";

const browse = "https://www.youtube.com/youtubei/v1/browse";
const runtime = "ext";

describe("page relay", () => {
  it("accepts only the two continuation paths", () => {
    assert.equal(isRelayUrl(browse), true);
    assert.equal(isRelayUrl("https://www.youtube.com/youtubei/v1/next"), true);
    assert.equal(isRelayUrl("https://www.youtube.com/youtubei/v1/browse.x"), false);
    assert.equal(isRelayUrl("https://www.youtube.com/youtubei/v1/player"), false);
    assert.equal(isRelayUrl("https://example.com/youtubei/v1/browse"), false);
    assert.equal(isRelayUrl("http://www.youtube.com/youtubei/v1/browse"), false);
    assert.equal(isRelayUrl("https://user:pass@www.youtube.com/youtubei/v1/browse"), false);
    assert.equal(isRelayUrl("not a url"), false);
  });

  it("does not answer a wrong type, another sender, or a URL outside the two paths", async () => {
    let called = 0;
    const fetchFn = async () => {
      called += 1;
      return new Response("no");
    };
    assert.equal(await answerRelay({ type: "other", url: browse, body: "{}" }, { id: runtime }, runtime, fetchFn), undefined);
    assert.equal(await answerRelay({ type: RELAY_TYPE, url: browse, body: "{}" }, { id: "someone-else" }, runtime, fetchFn), undefined);
    assert.equal(await answerRelay({ type: RELAY_TYPE, url: "https://www.youtube.com/youtubei/v1/player", body: "{}" }, { id: runtime }, runtime, fetchFn), undefined);
    assert.equal(called, 0);
  });

  it("posts with no cookies and only the content-type header", async () => {
    let init: RequestInit | undefined;
    const fetchFn = async (_url: string, options?: RequestInit) => {
      init = options;
      return new Response("{}", { status: 200 });
    };
    const answer = await answerRelay({ type: RELAY_TYPE, url: browse, body: "{\"a\":1}" }, { id: runtime }, runtime, fetchFn);
    assert.deepEqual(answer, { status: 200, text: "{}" });
    assert.equal(init?.method, "POST");
    assert.equal(init?.credentials, "omit");
    assert.equal(init?.body, "{\"a\":1}");
    assert.deepEqual(init?.headers, { "content-type": "application/json" });
  });

  it("asks youtube.com tabs, active tab first", async () => {
    const asked: number[] = [];
    const api = {
      tabs: {
        async query() {
          return [
            { id: 2, url: "https://www.youtube.com/feed/history", active: false },
            { id: 7, url: "https://www.youtube.com/watch?v=abcdefghijk", active: true },
          ];
        },
        async sendMessage(id: number) {
          asked.push(id);
          return { status: 200, text: "ok" };
        },
      },
    } as unknown as ExtensionApi;
    const res = await relayFetch(api, browse, "{}");
    assert.equal(res.ok, true);
    assert.deepEqual(asked, [7]);
  });

  it("sends GETs straight to fetch and paces POSTs 500 ms apart, one at a time", async () => {
    let direct = 0;
    let relayedOnGet = 0;
    const gets = createRoutedFetch({
      now: () => 10_000,
      sleep: async () => {},
      relay: async () => {
        relayedOnGet += 1;
        return { ok: true, status: 200, text: async () => "{}" };
      },
      direct: async () => {
        direct += 1;
        return { ok: true, status: 200, text: async () => "page" };
      },
    });
    const got = await gets("https://www.youtube.com/watch?v=abcdefghijk");
    assert.equal(direct, 1);
    assert.equal(relayedOnGet, 0);
    assert.equal(await got.text(), "page");

    let t = 10_000;
    const sleeps: number[] = [];
    let relayed = 0;
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const posts = createRoutedFetch({
      now: () => t,
      sleep: async (ms) => {
        sleeps.push(ms);
        t += ms;
      },
      relay: async () => {
        relayed += 1;
        if (relayed === 1) await gate;
        return { ok: true, status: 200, text: async () => "{}" };
      },
      direct: async () => ({ ok: true, status: 200, text: async () => "" }),
    });
    const first = posts(browse, { method: "POST", body: "{}" });
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(relayed, 1);
    const second = posts(browse, { method: "POST", body: "{}" });
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(relayed, 1);
    release();
    await first;
    await second;
    assert.equal(relayed, 2);
    assert.equal(PACE_MS, 500);
    assert.deepEqual(sleeps, [500]);
  });

  it("names a missing tab, and a tab with no relay, without an HTTP status", async () => {
    const none = { tabs: { async query() { return []; } } } as unknown as ExtensionApi;
    await assert.rejects(() => relayFetch(none, browse, "{}"), (err: unknown) => {
      assert.ok(err instanceof Refused);
      assert.equal(err.message, NO_YOUTUBE_TAB);
      assert.equal("status" in err, false);
      return true;
    });
    const missing = {
      tabs: {
        async query() {
          return [{ id: 3, active: true }];
        },
        async sendMessage() {
          return undefined;
        },
      },
    } as unknown as ExtensionApi;
    await assert.rejects(() => relayFetch(missing, browse, "{}"), (err: unknown) => {
      assert.ok(err instanceof Refused);
      assert.equal(err.message, RELOAD_YOUTUBE_TAB);
      assert.equal(err.message.includes("HTTP"), false);
      return true;
    });
    const gone = {
      tabs: {
        async query() {
          return [{ id: 3, active: true }];
        },
        async sendMessage() {
          throw new Error("Could not establish connection. Receiving end does not exist.");
        },
      },
    } as unknown as ExtensionApi;
    await assert.rejects(() => relayFetch(gone, browse, "{}"), (err: unknown) => {
      assert.ok(err instanceof Refused);
      assert.equal(err.message, RELOAD_YOUTUBE_TAB);
      return true;
    });
  });

  it("opens one muted background youtube.com tab when no open tab can relay, and closes it", async () => {
    const created: { url: string; active: boolean }[] = [];
    const muted: number[] = [];
    const removed: number[] = [];
    const api = {
      tabs: {
        async query() {
          return [];
        },
        async create(props: { url: string; active: boolean }) {
          created.push(props);
          return { id: 40 };
        },
        async update(id: number) {
          muted.push(id);
        },
        async get() {
          return { status: "complete" };
        },
        async remove(id: number) {
          removed.push(id);
        },
        async sendMessage(id: number) {
          return id === 40 ? { status: 200, text: "relayed" } : undefined;
        },
      },
    } as unknown as ExtensionApi;
    const first = await relayFetch(api, browse, "{}", { sleep: async () => {}, idleMs: 10_000 });
    const second = await relayFetch(api, browse, "{}", { sleep: async () => {}, idleMs: 10_000 });
    assert.equal(await first.text(), "relayed");
    assert.equal(await second.text(), "relayed");
    assert.deepEqual(created, [{ url: HELPER_TAB_URL, active: false }]);
    assert.deepEqual(muted, [40]);
    await closeHelperTab();
    assert.deepEqual(removed, [40]);
  });
});
