/**
 * One video from the side panel (issue #253, PRD R4): the engine's `video` teardown (hook, structure, pace, visual style).
 * The transcript is read in the background tab, as the breakdown reads it. No beats file is passed.
 * Spec: design/specs/2026-12-21-extension-compare-mine-video.md.
 */
import type { PageFetcher } from "../src/ingest/pages.ts";
import type { BreakdownTranscriptRead } from "../src/ingest/transcripts.ts";
import { markdownToHtml } from "../src/report/markdown-html.ts";
import { runVideoCommand, type VideoRunInput } from "../src/video-run.ts";
import { reportPage } from "./compare.ts";
import { tabTranscripts } from "./run.ts";
import type { TabApi } from "./transcript-tab.ts";

export interface ExtensionVideoInput {
  ref: string;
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
}

export async function runExtensionVideo(input: ExtensionVideoInput): Promise<ExtensionVideoResult> {
  const tab = input.readTranscript === undefined && input.tabs ? tabTranscripts(input.tabs, input.isCurrent ?? (() => true)) : undefined;
  const readTranscript = input.readTranscript ?? tab?.read;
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
    });
  } finally {
    await tab?.close();
  }
  if (run.status !== 0) return { status: 2, stderr: run.stderr };
  const title = /^# (.+)$/m.exec(run.stdout)?.[1] ?? "Video teardown";
  return { status: 0, stderr: run.stderr, markdown: run.stdout, html: reportPage(title, markdownToHtml(run.stdout, { headingOffset: 0 })) };
}
