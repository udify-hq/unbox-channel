// Copied from unslop-channel@53cd10c (src/ingest/cache.ts). Changes for Unbox are listed in NOTICE.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/**
 * A small cache on this machine, so that a second run only reads what is new.
 * It lives in UNBOX_CACHE_DIR, or the user's cache folder. Nothing in it leaves the machine.
 */
export function cacheDir(): string {
  return process.env.UNBOX_CACHE_DIR ?? join(process.env.XDG_CACHE_HOME ?? join(homedir(), ".cache"), "unbox-channel");
}

const file = (kind: string, id: string) => join(cacheDir(), kind, `${id.replace(/[^\w-]/g, "_")}.txt`);

/** The extension points this at its local storage. The CLI leaves it unset and keeps using files. */
export interface CacheBackend {
  get(kind: string, id: string): string | undefined;
  put(kind: string, id: string, text: string): void;
}

let backend: CacheBackend | undefined;

export function setCacheBackend(next: CacheBackend | undefined): void {
  backend = next;
}

export function cacheGet(kind: string, id: string): string | undefined {
  if (backend) return backend.get(kind, id);
  try {
    const p = file(kind, id);
    return existsSync(p) ? readFileSync(p, "utf8") : undefined;
  } catch {
    return undefined;
  }
}

export function cachePut(kind: string, id: string, text: string): void {
  if (backend) {
    backend.put(kind, id, text);
    return;
  }
  try {
    mkdirSync(join(cacheDir(), kind), { recursive: true });
    writeFileSync(file(kind, id), text);
  } catch {
    // A cache that cannot be written is only a slower next run.
  }
}
