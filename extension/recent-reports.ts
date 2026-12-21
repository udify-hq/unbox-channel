/**
 * Up to 10 finished reports, one per channel, newest first, kept on this machine only.
 * Spec: design/specs/2026-12-21-panel-recent-reports.md.
 */
import { SAVED_REPORT_KEY } from "./api-key.ts";

export const RECENT_KEY = "recentReports";
export const RECENT_MAX = 10;

export interface RecentReport {
  html: string;
  markdown: string;
  json: string;
  channel: string;
  summary?: string;
  log?: string;
  videos?: number;
  minutes?: number;
  channelId: string;
  title: string;
  /** Milliseconds since 1970, when the run finished. */
  savedAt: number;
}

function isRecent(value: unknown): value is RecentReport {
  if (!value || typeof value !== "object") return false;
  const row = value as RecentReport;
  return typeof row.html === "string" && typeof row.json === "string" && typeof row.channel === "string" && typeof row.channelId === "string" && typeof row.savedAt === "number";
}

/** The channel id and title from the breakdown JSON, or the typed channel when the JSON has none. */
export function reportIdentity(json: string, channel: string): { channelId: string; title: string } {
  try {
    const parsed = JSON.parse(json) as { channelId?: unknown; channelTitle?: unknown };
    const channelId = typeof parsed.channelId === "string" && parsed.channelId ? parsed.channelId : channel;
    const title = typeof parsed.channelTitle === "string" && parsed.channelTitle ? parsed.channelTitle : channel;
    return { channelId, title };
  } catch {
    return { channelId: channel, title: channel };
  }
}

export function addRecent(list: RecentReport[], entry: RecentReport): RecentReport[] {
  return [entry, ...list.filter((row) => row.channelId !== entry.channelId)].slice(0, RECENT_MAX);
}

export function removeRecent(list: RecentReport[], channelId: string): RecentReport[] {
  return list.filter((row) => row.channelId !== channelId);
}

/**
 * The stored list. A report saved by an older version (one savedReport) becomes the first entry,
 * only while the list has never been written, so a report the creator removed does not come back.
 */
export function readRecent(all: Record<string, unknown>): RecentReport[] {
  const written = Array.isArray(all[RECENT_KEY]);
  const stored = written ? (all[RECENT_KEY] as unknown[]).filter(isRecent) : [];
  const old = all[SAVED_REPORT_KEY] as Partial<RecentReport> | undefined;
  if (!written && old && typeof old.html === "string" && typeof old.json === "string" && typeof old.channel === "string") {
    const { channelId, title } = reportIdentity(old.json, old.channel);
    if (!stored.some((row) => row.channelId === channelId)) {
      const moved: RecentReport = { html: old.html, markdown: old.markdown ?? "", json: old.json, channel: old.channel, channelId, title, savedAt: 0 };
      if (old.summary) moved.summary = old.summary;
      if (old.log) moved.log = old.log;
      return [moved, ...stored].slice(0, RECENT_MAX);
    }
  }
  return stored.slice(0, RECENT_MAX);
}

interface LocalStore {
  storage: { local: { set(items: Record<string, unknown>): Promise<void> | void } };
}

/** Save the list. When storage is full, drop the oldest entry and try again. Returns what was kept. */
export async function writeRecent(api: LocalStore, list: RecentReport[]): Promise<RecentReport[]> {
  let kept = list.slice(0, RECENT_MAX);
  for (;;) {
    try {
      await api.storage.local.set({ [RECENT_KEY]: kept });
      return kept;
    } catch (err) {
      if (kept.length <= 1) throw err;
      kept = kept.slice(0, -1);
    }
  }
}
