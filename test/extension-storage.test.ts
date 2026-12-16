import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { THUMBNAILS, VISUAL_STYLE } from "../src/config.ts";
import { cacheGet, cachePut, setCacheBackend } from "../src/ingest/cache.ts";
import { readBreakdownTranscript, TRANSCRIPT_CACHE_DAYS } from "../src/ingest/transcripts.ts";
import { fetchChannel } from "../src/ingest/youtube.ts";
import { API_KEY_STORAGE_KEY, readApiKey, SAVED_REPORT_KEY } from "../extension/api-key.ts";
import type { ExtensionApi } from "../extension/browser.ts";
import { cacheStorageKey, cacheWriter, clearExtensionData, fillCacheMap, installMemoryCache } from "../extension/storage-cache.ts";

const words = Array.from({ length: 20 }, (_, i) => `word${i}`).join(" ");

describe("extension storage", { concurrency: 1 }, () => {
  it("keeps a cache entry under cache:<kind>:<id> and leaves the key and the report out of it", () => {
    const store = new Map<string, string>();
    installMemoryCache(store, () => {});
    try {
      cachePut("transcripts", "videoid0001", "hello");
      assert.equal(store.get(cacheStorageKey("transcripts", "videoid0001")), "hello");
      assert.equal(cacheGet("transcripts", "videoid0001"), "hello");
      const memory = new Map<string, string>();
      fillCacheMap(memory, {
        [API_KEY_STORAGE_KEY]: "secret",
        [SAVED_REPORT_KEY]: "{}",
        [cacheStorageKey("transcripts", "videoid0001")]: "hello",
      });
      assert.equal(memory.has(API_KEY_STORAGE_KEY), false);
      assert.equal(memory.has(SAVED_REPORT_KEY), false);
      assert.equal(memory.get(cacheStorageKey("transcripts", "videoid0001")), "hello");
      assert.equal(readApiKey({ [API_KEY_STORAGE_KEY]: "secret" }), "secret");
    } finally {
      setCacheBackend(undefined);
    }
  });

  it("waits for an in-flight cache write, then clears storage and the memory map", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const order: string[] = [];
    const api = {
      storage: {
        local: {
          async get() {
            return {};
          },
          set(items: Record<string, unknown>) {
            return gate.then(() => {
              order.push(Object.keys(items)[0] ?? "");
            });
          },
          async clear() {
            order.push("clear");
          },
        },
      },
    } as unknown as ExtensionApi;
    const store = new Map<string, string>();
    const writer = cacheWriter(() => api);
    installMemoryCache(store, writer.persist);
    cachePut("transcripts", "videoid0001", "hello");
    assert.equal(store.get(cacheStorageKey("transcripts", "videoid0001")), "hello");
    const clearing = clearExtensionData(api, store, writer.settled);
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.deepEqual(order, []);
    release();
    await clearing;
    assert.deepEqual(order, [cacheStorageKey("transcripts", "videoid0001"), "clear"]);
    assert.equal(store.size, 0);
    setCacheBackend(undefined);
  });

  it("does not read a page the cache already serves, and does not call googleapis without a key", async () => {
    const now = Date.parse("2026-11-30T12:00:00.000Z");
    const store = new Map<string, string>();
    installMemoryCache(store, () => {});
    try {
      cachePut("transcripts", "videoid0001", JSON.stringify({ version: 1, readAt: new Date(now).toISOString(), source: "browser", segments: [{ startSeconds: 0, text: words }] }));
      let called = false;
      const got = await readBreakdownTranscript(
        { id: "videoid0001", title: "A fictional video" },
        { fetcher: async () => { called = true; throw new Error("read"); }, now, cache: true, browser: {} },
      );
      assert.equal(called, false);
      assert.equal(got.kind, "segments");
    } finally {
      setCacheBackend(undefined);
    }

    const id = `UC${"a".repeat(22)}`;
    const plain: string[] = [];
    await assert.rejects(() => fetchChannel(id, { fetcher: async (url) => { plain.push(String(url)); throw new Error("stop"); } }));
    assert.equal(plain.length > 0, true);
    assert.equal(plain.some((url) => new URL(url).host === "www.googleapis.com"), false);

    const keyed: string[] = [];
    await assert.rejects(() => fetchChannel(id, { apiKey: "test-key", fetcher: async (url) => { keyed.push(String(url)); throw new Error("stop"); } }));
    assert.equal(keyed.length > 0, true);
    assert.equal(new URL(keyed[0]!).host, "www.googleapis.com");
    assert.equal(keyed[0]!.includes("test-key"), true);
    assert.equal(keyed.every((url) => new URL(url).host === "www.googleapis.com"), true);

    assert.equal(TRANSCRIPT_CACHE_DAYS, 7);
    assert.equal(THUMBNAILS.cacheDays, 7);
    assert.equal(VISUAL_STYLE.cacheDays, 7);
    assert.match(readFileSync("src/ingest/enrich.ts", "utf8"), /COMMENTS_CACHE_DAYS = 3/);
    assert.match(readFileSync("src/ingest/uploads.ts", "utf8"), /UPLOADS_CACHE_DAYS = 7/);
  });
});
