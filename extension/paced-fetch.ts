/**
 * One request at a time, 500 ms apart, credentials omitted.
 * Continuation POSTs go through an open youtube.com tab. Everything else is a plain fetch.
 */
import type { PageResponse } from "../src/ingest/pages.ts";
import { extensionApi } from "./browser.ts";
import { isRelayUrl } from "./page-relay-core.ts";
import { relayFetch } from "./relay-fetch.ts";

export const PACE_MS = 500;

type Relay = (url: string, body: string) => Promise<PageResponse>;
type Direct = (url: string, init?: RequestInit) => Promise<PageResponse>;

export interface PacedDeps {
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  relay?: Relay;
  direct?: Direct;
}

const defaultRelay: Relay = (url, body) => relayFetch(extensionApi(), url, body);

const defaultDirect: Direct = async (url, init) => {
  const res = await fetch(url, { ...init, credentials: "omit" });
  return { ok: res.ok, status: res.status, text: () => res.text() };
};

/** A paced fetcher. Tests pass a clock and a relay. The panel uses the defaults. */
export function createRoutedFetch(deps: PacedDeps = {}): (url: string | URL, init?: RequestInit) => Promise<PageResponse> {
  const now = deps.now ?? Date.now;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const relay = deps.relay ?? defaultRelay;
  const direct = deps.direct ?? defaultDirect;
  let last = 0;
  let queue: Promise<unknown> = Promise.resolve();

  const inTurn = (send: () => Promise<PageResponse>): Promise<PageResponse> => {
    const run = queue.then(async () => {
      const elapsed = now() - last;
      if (last !== 0 && elapsed < PACE_MS) await sleep(PACE_MS - elapsed);
      last = now();
      return send();
    });
    queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };

  return (url, init) => {
    const href = String(url);
    if (init?.method === "POST" && typeof init.body === "string" && isRelayUrl(href)) return inTurn(() => relay(href, init.body as string));
    return inTurn(() => direct(href, init));
  };
}

/** The fetcher the panel passes into the breakdown. */
export const pacedFetch = createRoutedFetch();
