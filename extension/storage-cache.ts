/**
 * Cache backend over the extension's local storage.
 * Keys stay `cache:<kind>:<id>`. The API key and the saved report are not cache entries.
 */
import { setCacheBackend, type CacheBackend } from "../src/ingest/cache.ts";
import type { ExtensionApi } from "./browser.ts";

export const CACHE_PREFIX = "cache:";

export function cacheStorageKey(kind: string, id: string): string {
  return `${CACHE_PREFIX}${kind}:${id}`;
}

export function memoryCache(store: Map<string, string>, persist: (kind: string, id: string, text: string) => void): CacheBackend {
  return {
    get(kind, id) {
      return store.get(cacheStorageKey(kind, id));
    },
    put(kind, id, text) {
      store.set(cacheStorageKey(kind, id), text);
      persist(kind, id, text);
    },
  };
}

export function installMemoryCache(store: Map<string, string>, persist: (kind: string, id: string, text: string) => void): void {
  setCacheBackend(memoryCache(store, persist));
}

/**
 * Writes cache entries to local storage and remembers the ones still in flight,
 * so Clear data can wait for them.
 */
export function cacheWriter(api: () => ExtensionApi): {
  persist: (kind: string, id: string, text: string) => void;
  settled: () => Promise<void>;
} {
  const pending = new Set<Promise<void>>();
  return {
    persist(kind, id, text) {
      const write = api()
        .storage.local.set({ [cacheStorageKey(kind, id)]: text })
        .then(
          () => undefined,
          () => undefined,
        );
      pending.add(write);
      void write.finally(() => {
        pending.delete(write);
      });
    },
    async settled() {
      while (pending.size > 0) await Promise.all([...pending]);
    },
  };
}

/** Copy cache entries out of a storage dump. The API key and the saved report are not cache entries. */
export function fillCacheMap(store: Map<string, string>, all: Record<string, unknown>): void {
  store.clear();
  for (const [key, value] of Object.entries(all)) {
    if (key.startsWith(CACHE_PREFIX) && typeof value === "string") store.set(key, value);
  }
}

/**
 * Empty the extension's local storage and the in-memory copy of the cache.
 * Cache writes still in flight finish first, so none can land after the clear.
 */
export async function clearExtensionData(
  api: ExtensionApi,
  store: Map<string, string>,
  writesSettled: () => Promise<void> = async () => {},
): Promise<void> {
  await writesSettled();
  await api.storage.local.clear();
  store.clear();
  setCacheBackend(undefined);
}
