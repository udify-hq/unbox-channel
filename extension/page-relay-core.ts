/**
 * The part of the youtube.com content script that can be tested without a browser.
 * It sends the continuation POSTs the breakdown already makes, from the youtube.com page,
 * so the request carries that page's origin. It sets no header but content-type and sends no cookies.
 */

export const RELAY_TYPE = "unbox-relay";

const RELAY_PATHS = new Set(["/youtubei/v1/browse", "/youtubei/v1/next"]);

/** Only https://www.youtube.com/youtubei/v1/browse or /next, matched exactly. */
export function isRelayUrl(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.username || parsed.password) return false;
  return parsed.origin === "https://www.youtube.com" && RELAY_PATHS.has(parsed.pathname);
}

export interface RelayAnswer {
  status: number;
  text: string;
}

type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

/** Answer a relay message from this extension, or undefined for anything else. */
export async function answerRelay(
  message: unknown,
  sender: { id?: string } | undefined,
  runtimeId: string,
  fetchFn: FetchFn,
): Promise<RelayAnswer | undefined> {
  if (!message || typeof message !== "object") return undefined;
  const { type, url, body } = message as { type?: unknown; url?: unknown; body?: unknown };
  if (type !== RELAY_TYPE || sender?.id !== runtimeId) return undefined;
  if (typeof url !== "string" || typeof body !== "string" || !isRelayUrl(url)) return undefined;
  try {
    const res = await fetchFn(url, {
      method: "POST",
      credentials: "omit",
      headers: { "content-type": "application/json" },
      body,
    });
    return { status: res.status, text: await res.text() };
  } catch {
    return { status: 0, text: "" };
  }
}
