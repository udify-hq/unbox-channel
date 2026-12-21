/**
 * One video from the side panel (issue #253, PRD R4): the engine's `video` teardown (hook, structure, pace, visual style).
 * The transcript is read in the background tab, as the breakdown reads it. No beats file is passed.
 * Spec: design/specs/2026-12-21-extension-compare-mine-video.md.
 */
import type { PageFetcher } from "../src/ingest/pages.ts";
import { parseWatchPage, type WatchPage } from "../src/ingest/watch.ts";
import { videoMarkdownVi } from "../src/report/video-vi.ts";
import type { BreakdownTranscriptRead } from "../src/ingest/transcripts.ts";
import { markdownToHtml } from "../src/report/markdown-html.ts";
import { runVideoCommand, type VideoRunInput } from "../src/video-run.ts";
import { reportPage } from "./compare.ts";
import { tabTranscripts } from "./run.ts";
import type { TabApi } from "./transcript-tab.ts";

export interface ExtensionVideoInput {
  ref: string;
  /** The panel's language. The report is written in it. */
  lang?: "en" | "vi";
  fetcher?: PageFetcher;
  imageFetcher?: VideoRunInput["imageFetcher"];
  /** The panel reads transcripts in the background tab. Tests pass a stand-in reader instead. */
  tabs?: TabApi;
  readTranscript?: (video: { id: string }) => Promise<BreakdownTranscriptRead>;
  cache?: boolean;
  isCurrent?: () => boolean;
}

export interface ExtensionVideoResult {
  status: 0 | 2;
  stderr: string;
  markdown?: string;
  html?: string;
  /** The `video --json` body, for the panel's .json download. */
  json?: string;
}

/** The video's public page: its title, length and channel. Read once; a refusal leaves them out. */
async function readPage(fetcher: PageFetcher | undefined, ref: string): Promise<Pick<WatchPage, "title" | "durationSeconds" | "channelId"> | undefined> {
  const id = /^[\w-]{11}$/.test(ref) ? ref : /(?:[?&]v=|youtu\.be\/|\/shorts\/)([\w-]{11})/.exec(ref)?.[1];
  if (!fetcher || !id) return undefined;
  try {
    const res = await fetcher(`https://www.youtube.com/watch?v=${id}&hl=en`);
    if (!res.ok) return undefined;
    const page = parseWatchPage(id, await res.text());
    if (!page) return undefined;
    return {
      ...(page.title ? { title: page.title } : {}),
      ...(page.durationSeconds !== undefined ? { durationSeconds: page.durationSeconds } : {}),
      ...(page.channelId ? { channelId: page.channelId } : {}),
    };
  } catch {
    return undefined;
  }
}

export async function runExtensionVideo(input: ExtensionVideoInput): Promise<ExtensionVideoResult> {
  const tab = input.readTranscript === undefined && input.tabs ? tabTranscripts(input.tabs, input.isCurrent ?? (() => true)) : undefined;
  const readTranscript = input.readTranscript ?? tab?.read;
  const page = await readPage(input.fetcher, input.ref);
  let run: Awaited<ReturnType<typeof runVideoCommand>>;
  try {
    run = await runVideoCommand({
      ref: input.ref,
      confirm: false,
      json: false,
      ...(input.fetcher ? { fetcher: input.fetcher } : {}),
      ...(input.imageFetcher !== undefined ? { imageFetcher: input.imageFetcher } : {}),
      ...(readTranscript ? { readTranscript } : {}),
      ...(input.cache !== undefined ? { cache: input.cache } : {}),
      ...(page ? { page } : {}),
    });
  } finally {
    await tab?.close();
  }
  if (run.status !== 0) return { status: 2, stderr: run.stderr };
  const vi = input.lang === "vi";
  const markdown = vi ? videoMarkdownVi(run.stdout) : run.stdout;
  const title = /^# (.+)$/m.exec(markdown)?.[1] ?? (vi ? "Mổ xẻ video" : "Video teardown");
  return {
    status: 0,
    stderr: run.stderr,
    markdown,
    html: reportPage(title, markdownToHtml(markdown, { headingOffset: 0 }), vi ? "vi" : "en"),
    ...(run.json !== undefined ? { json: `${JSON.stringify(run.json, null, 2)}\n` } : {}),
  };
}
