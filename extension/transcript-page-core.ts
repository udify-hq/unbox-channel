/**
 * Reads the page's own "Show transcript" panel. Tested with a fake page, not a browser.
 */
import { NO_BUTTON } from "../src/ingest/transcripts.ts";

export const TRANSCRIPT_TYPE = "unbox-transcript";

export interface PanelRow {
  stamp: string;
  text: string;
}

/** https://www.youtube.com/watch?v=<id>, nothing else. */
export function isWatchUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return !parsed.username && !parsed.password && parsed.origin === "https://www.youtube.com" && parsed.pathname === "/watch" && !!parsed.searchParams.get("v");
  } catch {
    return false;
  }
}

type ElementLike = {
  textContent: string | null;
  innerText?: string | null;
  getAttribute?(name: string): string | null;
  click?(): void;
  querySelector?(selector: string): ElementLike | null;
};

export interface PanelDocument {
  querySelector(selector: string): ElementLike | null;
  querySelectorAll(selector: string): ArrayLike<ElementLike>;
}

export interface PageDeps {
  href(): string;
  ready(): boolean;
  pauseVideos(): void;
  press(waitMs: number): Promise<boolean>;
  rows(): PanelRow[];
  gate(): string | undefined;
  sleep(ms: number): Promise<void>;
  now(): number;
}

export interface PageBudget {
  readyMs: number;
  buttonMs: number;
  rowsMs: number;
  tickMs: number;
}

/** The button wait is 12 s, inside the panel's 20 s budget. */
export const PAGE_BUDGET: PageBudget = { readyMs: 2_000, buttonMs: 12_000, rowsMs: 4_000, tickMs: 300 };

export type TranscriptAnswer = { rows: PanelRow[] } | { reason: string };

const STAMP = /^(\d+:\d\d(:\d\d)?|\d+ (second|minute|hour)s?(,? \d+ (second|minute|hour)s?)*)$/i;

/** Lines from a transcript panel, older renderer first, then the newer one. */
export function readPanelRows(doc: PanelDocument): PanelRow[] {
  const older = Array.from(doc.querySelectorAll("ytd-transcript-segment-renderer"), (node) => ({
    stamp: (node.querySelector?.(".segment-timestamp")?.textContent ?? "").trim(),
    text: (node.querySelector?.(".segment-text")?.textContent ?? "").trim(),
  }));
  if (older.length) return older;
  return Array.from(doc.querySelectorAll("transcript-segment-view-model"), (node) => {
    const lines = (node.innerText ?? node.textContent ?? "").split("\n").map((line) => line.trim()).filter(Boolean);
    return {
      stamp: lines.find((line) => /^\d+:\d\d(:\d\d)?$/.test(line)) ?? "",
      text: lines.filter((line) => !STAMP.test(line)).join(" "),
    };
  });
}

/** Press the page's own "Show transcript" button. Returns false when the wait runs out. */
export async function pressShowTranscript(doc: PanelDocument, waitMs: number, now: () => number, sleep: (ms: number) => Promise<void>): Promise<boolean> {
  const started = now();
  for (;;) {
    const inSection = doc.querySelector("ytd-video-description-transcript-section-renderer button");
    const buttons = Array.from(doc.querySelectorAll("button, [role=button]"));
    const byLabel = buttons.find((button) => /show transcript/i.test(`${button.getAttribute?.("aria-label") ?? ""} ${button.textContent ?? ""}`));
    const button = inSection ?? byLabel;
    if (button?.click) {
      button.click();
      return true;
    }
    doc.querySelector("ytd-text-inline-expander #expand, #description-inline-expander #expand")?.click?.();
    if (now() - started >= waitMs) return false;
    await sleep(400);
  }
}

/** Answer a transcript message from this extension, or undefined for anything else. */
export async function answerTranscript(
  message: unknown,
  sender: { id?: string } | undefined,
  runtimeId: string,
  deps: PageDeps,
  budget: PageBudget = PAGE_BUDGET,
): Promise<TranscriptAnswer | undefined> {
  if (!message || typeof message !== "object" || (message as { type?: unknown }).type !== TRANSCRIPT_TYPE) return undefined;
  if (sender?.id !== runtimeId || !isWatchUrl(deps.href())) return undefined;
  deps.pauseVideos();
  const readyBy = deps.now() + budget.readyMs;
  while (!deps.ready()) {
    if (deps.now() >= readyBy) return { reason: "the video page did not finish loading" };
    await deps.sleep(budget.tickMs);
    deps.pauseVideos();
  }
  const pressed = await deps.press(budget.buttonMs);
  deps.pauseVideos();
  if (!pressed) {
    const gate = deps.gate()?.replace(/\s+/g, " ").trim();
    if (gate && /not a bot|unusual traffic|consent|verif/i.test(gate)) return { reason: "YouTube asked for a verification on the video page" };
    if (gate) return { reason: "the video page showed a message instead of the video" };
    return { reason: NO_BUTTON };
  }
  const rowsBy = deps.now() + budget.rowsMs;
  let rows = deps.rows();
  for (;;) {
    if (deps.now() >= rowsBy) break;
    await deps.sleep(budget.tickMs);
    const again = deps.rows();
    if (rows.length > 0 && again.length === rows.length) break;
    rows = again;
  }
  deps.pauseVideos();
  return rows.length > 0 ? { rows } : { reason: "the transcript panel stayed empty" };
}
