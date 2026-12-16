/** Stored beside the cache. It is not a cache entry, and it is never sent except to the Data API. */
export const API_KEY_STORAGE_KEY = "youtubeApiKey";
export const SAVED_REPORT_KEY = "savedReport";

export function normalizeApiKey(raw: string): string | undefined {
  const key = raw.trim();
  return key.length > 0 ? key : undefined;
}

export function readApiKey(all: Record<string, unknown>): string | undefined {
  const value = all[API_KEY_STORAGE_KEY];
  return typeof value === "string" ? normalizeApiKey(value) : undefined;
}
