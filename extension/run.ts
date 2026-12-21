/**
 * One breakdown from the side panel. The numbers are the engine's.
 * The extension's transcript path is the background tab, not the CLI's Chrome reader.
 */
import { readFileSync, unlinkSync } from "node:fs";
import { withoutOrgLinks } from "../src/report/unlock.ts";
import { runBreakdownCommand, type BreakdownRunInput } from "../src/breakdown-run.ts";
import type { BreakdownTranscriptRead } from "../src/ingest/transcripts.ts";
import { NO_BUTTON } from "../src/ingest/transcripts.ts";
import type { PageFetcher } from "../src/ingest/pages.ts";
import type { ChannelSnapshot } from "../src/types.ts";
import { openTabReader, TAB_REFUSAL, type TabApi } from "./transcript-tab.ts";

export interface ExtensionRunInput {
  refs?: string[];
  snapshot?: ChannelSnapshot;
  fetcher?: PageFetcher;
  apiKey?: string;
  /** Options > My channel. Read after the reference and shown as Your channel; empty keeps today's run. */
  mine?: string;
  lang?: "en" | "vi";
  now?: number;
  cache?: boolean;
  /** Opt in to the extra public-page reads. Omitted, a passed fetcher stays a stand-in. fetchCache is not `cache`. */
  history?: boolean;
  frames?: boolean;
  comments?: boolean;
  fetchCache?: boolean;
  onProgress?: (line: string) => void;
  isCurrent?: () => boolean;
  tabs?: TabApi;
  imageFetcher?: BreakdownRunInput["imageFetcher"];
  /** The parity test passes the no-button reader. The panel omits it and uses the background tab. */
  openBrowser?: BreakdownRunInput["openBrowser"];
}

export interface ExtensionRunResult {
  status: 0 | 2;
  stdout: string;
  stderr: string;
  html?: string;
  markdown?: string;
  json?: string;
  reportPath?: string;
}

function breakdownJsonPath(stderr: string): string | undefined {
  const line = stderr.split("\n").find((item) => item.startsWith("Breakdown: "));
  return line ? line.slice("Breakdown: ".length) : undefined;
}

/** Transcripts read in the background tab, as the panel's breakdown reads them. A refusal stops the read. */
export function tabTranscripts(tabs: TabApi, isCurrent: () => boolean): { read: (video: { id: string }) => Promise<BreakdownTranscriptRead>; close: () => Promise<void> } {
  const reader = openTabReader(tabs, { isCurrent });
  const read = async (video: { id: string }): Promise<BreakdownTranscriptRead> => {
    if (!isCurrent()) return { kind: "status", status: "could not fetch" };
    const got = await reader.read(video.id);
    if (got.reason === TAB_REFUSAL || (got.reason ?? "").includes("consent") || (got.reason ?? "").includes("verification")) {
      return { kind: "refused", message: got.reason ?? TAB_REFUSAL };
    }
    if (got.segments && got.segments.length > 0) return { kind: "segments", segments: got.segments };
    if (got.reason === NO_BUTTON) return { kind: "status", status: "no captions" };
    return { kind: "status", status: "could not fetch" };
  };
  return { read, close: async () => reader.close() };
}

export async function runExtensionBreakdown(input: ExtensionRunInput): Promise<ExtensionRunResult> {
  const progress = input.onProgress ?? (() => undefined);
  const reader = input.tabs ? tabTranscripts(input.tabs, input.isCurrent ?? (() => true)) : undefined;
  const fetchTranscript = reader?.read;

  const runInput: BreakdownRunInput = {
    files: [],
    refs: input.refs ?? [],
    drop: [],
    add: [],
    confirm: false,
    noOpen: true,
    lang: input.lang ?? "en",
    cache: input.cache ?? true,
    ...(input.snapshot ? { snapshot: input.snapshot } : {}),
    ...(input.fetcher ? { fetcher: input.fetcher } : {}),
    ...(input.apiKey ? { apiKey: input.apiKey } : {}),
    ...(input.mine && input.mine.trim() !== "" ? { mineRef: input.mine.trim() } : {}),
    ...(input.now !== undefined ? { now: input.now } : {}),
    ...(input.isCurrent ? { isCurrent: input.isCurrent } : {}),
    ...(input.imageFetcher !== undefined ? { imageFetcher: input.imageFetcher } : {}),
    ...(input.history !== undefined ? { history: input.history } : {}),
    ...(input.frames !== undefined ? { frames: input.frames } : {}),
    ...(input.comments !== undefined ? { comments: input.comments } : {}),
    ...(input.fetchCache !== undefined ? { fetchCache: input.fetchCache } : {}),
    ...(input.openBrowser ? { openBrowser: input.openBrowser } : {}),
    orgLinks: false,
    ...(fetchTranscript ? { fetchTranscript } : {}),
    onProgress: (line) => {
      progress(line);
    },
  };

  let run: Awaited<ReturnType<typeof runBreakdownCommand>>;
  try {
    run = await runBreakdownCommand(runInput);
  } finally {
    await reader?.close();
  }
  if (!run.reportPath || (input.isCurrent && !input.isCurrent())) {
    return { status: run.status, stdout: run.stdout, stderr: run.stderr };
  }
  const jsonPath = breakdownJsonPath(run.stderr);
  return {
    status: run.status,
    stdout: run.stdout,
    stderr: run.stderr,
    reportPath: run.reportPath,
    html: withoutOrgLinks(readFileSync(run.reportPath, "utf8")),
    markdown: withoutOrgLinks(run.stdout),
    ...(jsonPath ? { json: withoutOrgLinks(readFileSync(jsonPath, "utf8")) } : {}),
  };
}

/** The same inputs the parity test gives the CLI path and the bundled engine. No network. */
export function parityFetcher(): PageFetcher {
  return async () => ({ ok: true, status: 200, text: async () => "<!DOCTYPE html><html><body>ytInitialData</body></html>" });
}

/** What `breakdown --from` computes for one snapshot when preview frames and the CLI reader are not used. */
export function snapshotBreakdownInput(snapshot: ChannelSnapshot): BreakdownRunInput {
  const parsed = snapshot.fetchedAt !== undefined ? Date.parse(snapshot.fetchedAt) : Number.NaN;
  return {
    files: [],
    refs: [],
    drop: [],
    add: [],
    confirm: false,
    noOpen: true,
    lang: "en",
    cache: false,
    snapshot,
    now: Number.isNaN(parsed) ? 0 : parsed,
    imageFetcher: null,
    fetcher: parityFetcher(),
    openBrowser: async () => ({ reason: NO_BUTTON }),
  };
}

export async function reportFromSnapshot(snapshot: ChannelSnapshot): Promise<{ html: string; markdown: string; json: string }> {
  const previous = process.env.UNBOX_CACHE_DIR;
  const cache = `/tmp/unbox-extension-${snapshot.channel.id.replace(/[^\w-]/g, "_")}`;
  process.env.UNBOX_CACHE_DIR = cache;
  try {
    unlinkSync(`${cache}/snapshots/${snapshot.channel.id.replace(/[^\w-]/g, "_")}.txt`);
  } catch {
    // No previous snapshot: this parity run stays a first run.
  }
  try {
    const run = await runBreakdownCommand(snapshotBreakdownInput(snapshot));
    if (!run.reportPath) throw new Error("the breakdown did not write a report");
    const jsonPath = breakdownJsonPath(run.stderr);
    if (!jsonPath) throw new Error("the breakdown did not write a JSON file");
    return { html: readFileSync(run.reportPath, "utf8"), markdown: run.stdout, json: readFileSync(jsonPath, "utf8") };
  } finally {
    if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
    else process.env.UNBOX_CACHE_DIR = previous;
  }
}
