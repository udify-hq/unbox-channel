/**
 * Panel side of the youtube.com relay.
 * When no open tab can relay, one muted background youtube.com tab is opened for the run
 * and closed after a minute without requests. When that fails too, say why instead of an HTTP status.
 */
import { Refused, type PageResponse } from "../src/ingest/pages.ts";
import type { ExtensionApi } from "./browser.ts";
import { RELAY_TYPE, type RelayAnswer } from "./page-relay-core.ts";

export const NO_YOUTUBE_TAB = "Open any youtube.com page so the extension can read the channel's history and comments.";
export const TAB_REQUEST_FAILED = "The YouTube tab could not send the request (network error).";
export const RELOAD_YOUTUBE_TAB = "Reload the YouTube tab once, then check again.";

/** The page the background relay tab opens. Any youtube.com page runs the relay script. */
export const HELPER_TAB_URL = "https://www.youtube.com/?hl=en";

export interface HelperTabOptions {
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  /** How long to wait for the page to load and its relay to answer. */
  loadMs?: number;
  /** How long the tab stays open after its last request. */
  idleMs?: number;
}

function isAnswer(value: unknown): value is RelayAnswer {
  return !!value && typeof value === "object" && typeof (value as RelayAnswer).status === "number" && typeof (value as RelayAnswer).text === "string";
}

function toResponse(answer: RelayAnswer): PageResponse {
  const { status, text } = answer;
  if (status === 0) throw new Refused(TAB_REQUEST_FAILED);
  return { ok: status >= 200 && status < 300, status, text: async () => text };
}

async function ask(api: ExtensionApi, tabId: number, url: string, body: string): Promise<RelayAnswer | undefined> {
  try {
    const answer = await api.tabs.sendMessage(tabId, { type: RELAY_TYPE, url, body });
    return isAnswer(answer) ? answer : undefined;
  } catch {
    return undefined;
  }
}

let helper: { api: ExtensionApi; id: Promise<number | undefined>; timer?: ReturnType<typeof setTimeout> } | undefined;

/** Close the background relay tab now, if one is open. Tests call this between cases. */
export async function closeHelperTab(): Promise<void> {
  const open = helper;
  helper = undefined;
  if (!open) return;
  if (open.timer) clearTimeout(open.timer);
  const id = await open.id;
  if (id !== undefined) await open.api.tabs.remove(id).catch(() => undefined);
}

async function openHelper(api: ExtensionApi, opts: HelperTabOptions): Promise<number | undefined> {
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const now = opts.now ?? Date.now;
  const tab = await api.tabs.create({ url: HELPER_TAB_URL, active: false });
  if (typeof tab.id !== "number") return undefined;
  await api.tabs.update(tab.id, { muted: true }).catch(() => undefined);
  const by = now() + (opts.loadMs ?? 20_000);
  while (now() < by) {
    const state = await api.tabs.get(tab.id).catch(() => undefined);
    if (!state) return undefined;
    if (state.status === "complete") return tab.id;
    await sleep(250);
  }
  return tab.id;
}

async function viaHelper(api: ExtensionApi, url: string, body: string, opts: HelperTabOptions): Promise<PageResponse | undefined> {
  if (typeof api.tabs.create !== "function") return undefined;
  if (!helper || helper.api !== api) helper = { api, id: openHelper(api, opts).catch(() => undefined) };
  const open = helper;
  const id = await open.id;
  if (id === undefined) {
    if (helper === open) helper = undefined;
    return undefined;
  }
  if (open.timer) clearTimeout(open.timer);
  open.timer = setTimeout(() => {
    if (helper === open) void closeHelperTab();
  }, opts.idleMs ?? 60_000);
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  // The relay script runs once the page is idle, a moment after it reports complete.
  for (let attempt = 0; attempt < 12; attempt++) {
    const answer = await ask(api, id, url, body);
    if (answer) return toResponse(answer);
    await sleep(250);
  }
  // The tab never answered (closed by the user, or the relay is gone): drop it so the next request opens a fresh one.
  if (helper === open) await closeHelperTab();
  return undefined;
}

export async function relayFetch(api: ExtensionApi, url: string, body: string, opts: HelperTabOptions = {}): Promise<PageResponse> {
  const tabs = await api.tabs.query({ url: "https://www.youtube.com/*" });
  const ordered = [...tabs].filter((tab) => typeof tab.id === "number").sort((a, b) => Number(!!b.active) - Number(!!a.active));
  for (const tab of ordered) {
    const answer = await ask(api, tab.id as number, url, body);
    if (answer) return toResponse(answer);
  }
  // No open tab could relay: one opened before the extension was installed has no relay script.
  const helped = await viaHelper(api, url, body, opts);
  if (helped) return helped;
  throw new Refused(ordered.length === 0 ? NO_YOUTUBE_TAB : RELOAD_YOUTUBE_TAB);
}
