/**
 * Panel side of the youtube.com relay.
 * When no tab can relay, say why instead of an HTTP status.
 */
import { Refused, type PageResponse } from "../src/ingest/pages.ts";
import type { ExtensionApi } from "./browser.ts";
import { RELAY_TYPE, type RelayAnswer } from "./page-relay-core.ts";

export const NO_YOUTUBE_TAB = "Open any youtube.com page so the extension can read the channel's history and comments.";
export const TAB_REQUEST_FAILED = "The YouTube tab could not send the request (network error).";
export const RELOAD_YOUTUBE_TAB = "Reload the YouTube tab once, then check again.";

function isAnswer(value: unknown): value is RelayAnswer {
  return !!value && typeof value === "object" && typeof (value as RelayAnswer).status === "number" && typeof (value as RelayAnswer).text === "string";
}

export async function relayFetch(api: ExtensionApi, url: string, body: string): Promise<PageResponse> {
  const tabs = await api.tabs.query({ url: "https://www.youtube.com/*" });
  const ordered = [...tabs].filter((tab) => typeof tab.id === "number").sort((a, b) => Number(!!b.active) - Number(!!a.active));
  if (ordered.length === 0) throw new Refused(NO_YOUTUBE_TAB);
  for (const tab of ordered) {
    let answer: unknown;
    try {
      answer = await api.tabs.sendMessage(tab.id as number, { type: RELAY_TYPE, url, body });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (/receiving end does not exist/i.test(message)) continue;
      continue;
    }
    if (!isAnswer(answer)) continue;
    const { status, text } = answer;
    if (status === 0) throw new Refused(TAB_REQUEST_FAILED);
    return { ok: status >= 200 && status < 300, status, text: async () => text };
  }
  throw new Refused(RELOAD_YOUTUBE_TAB);
}
