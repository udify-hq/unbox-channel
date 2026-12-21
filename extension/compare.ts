/**
 * Several channels side by side from the side panel (issue #253, PRD R1).
 * The numbers and the Markdown are the `channel` command's; this file only draws them as one page.
 * Spec: design/specs/2026-12-21-extension-compare-mine-video.md.
 */
import { runChannelCommand } from "../src/channel-run.ts";
import { CHANNELS } from "../src/config.ts";
import type { PageFetcher } from "../src/ingest/pages.ts";
import { markdownToHtml } from "../src/report/markdown-html.ts";

export interface ExtensionCompareInput {
  refs: string[];
  fetcher?: PageFetcher;
  apiKey?: string;
  /** Opt in to the upload history read. Omitted, a passed fetcher stays a stand-in. */
  history?: boolean;
  cache?: boolean;
  onProgress?: (line: string) => void;
  isCurrent?: () => boolean;
}

export interface ExtensionCompareResult {
  status: 0 | 2;
  stderr: string;
  markdown?: string;
  html?: string;
}

const STYLE = `
body { font: 15px/1.5 system-ui, sans-serif; max-width: 1100px; margin: 24px auto; padding: 0 16px; color: #1d1d1f; }
table { border-collapse: collapse; width: 100%; margin: 12px 0; font-size: 14px; }
.table-wrap { overflow-x: auto; max-width: 100%; }
th, td { border: 1px solid #d8d8dc; padding: 6px 8px; text-align: left; vertical-align: top; }
th { background: #f4f4f6; }
details { border: 1px solid #d8d8dc; border-radius: 8px; padding: 8px 12px; margin: 12px 0; }
summary { cursor: pointer; font-weight: 600; }
code { background: #f4f4f6; padding: 0 3px; border-radius: 3px; }
footer { color: #6e6e73; font-size: 13px; margin-top: 24px; }
`;

/** The link text of "# Channel teardown: [Title](url)", or the plain text after the colon. */
function teardownTitle(heading: string): string {
  const rest = heading.replace(/^#\s+Channel teardown:\s*/, "");
  return /^\[([^\]]+)\]/.exec(rest)?.[1] ?? rest;
}

const escapeHtml = (text: string): string =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** One self-contained page: the side-by-side table first, then each channel's teardown in its own closed section. */
export function comparePage(markdown: string): string {
  const lines = markdown.split("\n");
  const starts = lines.flatMap((line, index) => (/^# Channel teardown/.test(line) ? [index] : []));
  const head = lines.slice(0, starts[0] ?? lines.length).join("\n");
  const sections = starts.map((start, i) => {
    const chunk = lines.slice(start, starts[i + 1] ?? lines.length).join("\n");
    return `<details><summary>${escapeHtml(teardownTitle(lines[start]!))}</summary>${markdownToHtml(chunk)}</details>`;
  });
  return reportPage("Channels side by side", [markdownToHtml(head, { headingOffset: 0 }), ...sections].join("\n"));
}

/** A self-contained page around HTML the engine's Markdown was drawn into. No script. */
export function reportPage(title: string, body: string): string {
  return [
    "<!DOCTYPE html>",
    `<html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>`,
    `<style>${STYLE}</style></head><body>`,
    body,
    "<footer>Unbox estimate · not YouTube data</footer>",
    "</body></html>",
  ].join("\n");
}

export async function runExtensionCompare(input: ExtensionCompareInput): Promise<ExtensionCompareResult> {
  const refs = input.refs.map((ref) => ref.trim()).filter(Boolean);
  if (refs.length < 2) return { status: 2, stderr: `Compare needs at least 2 channels, up to ${CHANNELS.maxPerRun}.\n` };
  const run = await runChannelCommand({
    files: [],
    refs,
    top: undefined,
    lang: "en",
    thumbnailLabelsPath: undefined,
    json: false,
    ...(input.fetcher ? { fetcher: input.fetcher } : {}),
    read: {
      ...(input.fetcher ? { fetcher: input.fetcher } : {}),
      ...(input.apiKey ? { apiKey: input.apiKey } : {}),
      ...(input.history !== undefined ? { history: input.history } : {}),
      ...(input.cache !== undefined ? { cache: input.cache } : {}),
      ...(input.onProgress ? { onProgress: input.onProgress } : {}),
      ...(input.isCurrent ? { isCurrent: input.isCurrent } : {}),
      frames: false,
      comments: false,
    },
  });
  if (run.status === 2) return { status: 2, stderr: run.stderr };
  return { status: 0, stderr: "", markdown: run.stdout, html: comparePage(run.stdout) };
}
