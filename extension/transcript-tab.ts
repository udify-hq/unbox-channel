/**
 * Read one selected video by opening its public page in a muted, inactive tab,
 * then asking the content script to press "Show transcript". One tab at a time.
 * The tab is always closed. A failed read is not retried.
 */
import type { BrowserReader } from "../src/ingest/transcripts.ts";
import { panelRowsToSegments } from "../src/ingest/transcripts.ts";
import { isWatchUrl, TRANSCRIPT_TYPE, type PanelRow } from "./transcript-page-core.ts";

export interface TabApi {
  tabs: {
    create(props: { url: string; active: boolean }): Promise<{ id?: number }>;
    update(tabId: number, props: { muted: boolean }): Promise<unknown>;
    get(tabId: number): Promise<{ status?: string; url?: string }>;
    remove(tabId: number): Promise<void>;
    sendMessage(tabId: number, message: unknown): Promise<unknown>;
  };
}

export const TAB_REFUSAL = "YouTube showed a consent or verification page instead of the video";
export const STOPPED = "the check was stopped";

/** Shown in the panel and on the options page. A signed-in tab can add watch history or a view. */
export const TRANSCRIPT_NOTE = "If you are signed in to YouTube, a background tab uses your YouTube session and may add the videos to your watch history.";

export function watchTabUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&hl=en`;
}

export function transcriptProgress(done: number, total: number): string {
  return `Reading transcripts: ${done} of ${total} (opens each video in a background tab)\n`;
}

export interface TabReaderOptions {
  isCurrent: () => boolean;
  gapMs?: number;
  timeoutMs?: number;
  loadMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

const TICK_MS = 250;

export function openTabReader(api: TabApi, opts: TabReaderOptions): BrowserReader {
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const now = opts.now ?? Date.now;
  const gapMs = opts.gapMs ?? 1_500;
  const timeoutMs = opts.timeoutMs ?? 20_000;
  const loadMs = opts.loadMs ?? 20_000;
  let queue: Promise<unknown> = Promise.resolve();
  let lastEnd: number | undefined;

  async function loaded(tabId: number): Promise<{ url?: string } | string> {
    const by = now() + loadMs;
    for (;;) {
      if (!opts.isCurrent()) return STOPPED;
      const tab = await api.tabs.get(tabId);
      if (tab.status === "complete") return tab;
      if (now() >= by) return "the video page did not finish loading";
      await sleep(TICK_MS);
    }
  }

  async function ask(tabId: number): Promise<unknown> {
    let settled: { value?: unknown; error?: unknown } | undefined;
    void api.tabs.sendMessage(tabId, { type: TRANSCRIPT_TYPE }).then(
      (value) => {
        settled = { value };
      },
      (error: unknown) => {
        settled = { error };
      },
    );
    const by = now() + timeoutMs;
    for (;;) {
      if (settled && "error" in settled) {
        const message = settled.error instanceof Error ? settled.error.message : String(settled.error);
        return { reason: `the video page did not answer (${message.split("\n")[0]})` };
      }
      if (settled) return settled.value;
      if (!opts.isCurrent()) return { reason: STOPPED };
      if (now() >= by) return { reason: "the video page did not answer in time" };
      await sleep(TICK_MS);
    }
  }

  async function readOne(videoId: string): Promise<{ segments?: ReturnType<typeof panelRowsToSegments>; reason?: string }> {
    if (!opts.isCurrent()) return { reason: STOPPED };
    if (lastEnd !== undefined) {
      const wait = lastEnd + gapMs - now();
      if (wait > 0) await sleep(wait);
      if (!opts.isCurrent()) return { reason: STOPPED };
    }
    let tabId: number | undefined;
    try {
      tabId = (await api.tabs.create({ url: watchTabUrl(videoId), active: false })).id;
      if (tabId === undefined) return { reason: "the browser did not open a tab" };
      await api.tabs.update(tabId, { muted: true }).catch(() => undefined);
      const tab = await loaded(tabId);
      if (typeof tab === "string") return { reason: tab };
      if (!isWatchUrl(tab.url)) return { reason: TAB_REFUSAL };
      const answer = (await ask(tabId)) as { rows?: unknown; reason?: unknown } | undefined;
      if (answer && Array.isArray(answer.rows)) {
        const rows = answer.rows.filter((row): row is PanelRow => !!row && typeof row === "object" && typeof (row as PanelRow).text === "string");
        const segments = panelRowsToSegments(rows.map((row) => ({ stamp: String(row.stamp ?? ""), text: row.text })));
        return segments.length > 0 ? { segments } : { reason: "the transcript panel stayed empty" };
      }
      if (answer && typeof answer.reason === "string") return { reason: answer.reason };
      return { reason: "the video page did not answer" };
    } catch (err) {
      return { reason: err instanceof Error ? err.message.split("\n")[0]! : String(err) };
    } finally {
      if (tabId !== undefined) await api.tabs.remove(tabId).catch(() => undefined);
      lastEnd = now();
    }
  }

  return {
    read(videoId) {
      const run = queue.then(() => readOne(videoId));
      queue = run.catch(() => undefined);
      return run;
    },
    close: async () => {
      await queue;
    },
  };
}
