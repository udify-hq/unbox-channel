import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CHROME_MISSING, nodeLine, resolvedApiKey } from "./checks.ts";
import { BREAKDOWN, REPORT } from "./config.ts";
import { readableFloorFor } from "./signals/channel-tier.ts";
import { cacheDir } from "./ingest/cache.ts";
import { loadSnapshot } from "./ingest/files.ts";
import { fetchChannel, parseChannelRef, RunStopped } from "./ingest/youtube.ts";
import { paced, Refused, type PageFetcher } from "./ingest/pages.ts";
import { defaultImageFetcher, type ImageFetcher } from "./ingest/thumbnails.ts";
import { readVisualStoryboards } from "./ingest/visual-frames.ts";
import {
  cachedBreakdownTranscript,
  isUsableSegments,
  isUsableTranscriptText,
  openBrowser,
  readBreakdownTranscript,
  usableFileTranscript,
  type BreakdownBrowserSlot,
  type BreakdownTranscriptRead,
} from "./ingest/transcripts.ts";
import { fetchWatchPage, parseWatchPage } from "./ingest/watch.ts";
import { buildBreakdown, renderBreakdownParts, type BreakdownKeepFlag, type BreakdownKind, type BreakdownLabels, type BreakdownLine, type BreakdownResult, type BreakdownVideoInput } from "./signals/breakdown.ts";
import { compareMine, renderMine } from "./signals/mine.ts";
import { buildNextVideoIdeas, nextVideoDirectionLine, renderNextVideoIdeas } from "./signals/next-video-ideas.ts";
import { buildNextVideoBlueprint, nextVideoBlueprintMarkdown } from "./signals/next-video-blueprint.ts";
import { buildChannelBlueprint, channelBlueprintMarkdown } from "./signals/channel-blueprint.ts";
import { buildVisualLines, visualStyleFromRead, type VisualBreakdownLine, type VisualLabelInput, type VisualStyle } from "./signals/visual-style.ts";
import { buildReport, watchUrl, type ReportLine } from "./report/build.ts";
import { buildCard, renderCardPng, renderCardSvg } from "./report/card.ts";
import { renderChatSummary } from "./report/chat.ts";
import { renderHtml } from "./report/html.ts";
import { saveReport } from "./report/save.ts";
import { summaryBullets } from "./report/headline.ts";
import { rememberChannelRun } from "./signals/snapshot-diff.ts";
import { renderMarkdown, teardownChannel } from "./teardown.ts";
import { adjustBreakdown, applyPageFacts, breakdownCandidates, rejectionForAdd, renderBreakdown, selectBreakdown } from "./signals/breakdown-selection.ts";
import type { ChannelSnapshot, Video } from "./types.ts";

/**
 * The `breakdown` command: select videos, print the list, then read those transcripts.
 * `--confirm` prints the list and exits before the read. Without an API key, missing exact dates
 * are read from named public video pages before the list, and a refusal stops that walk.
 * The transcript walk uses the same reader, one selected video at a time, and stops at the first refusal.
 */

export interface BreakdownRunInput {
  files: string[];
  refs: string[];
  drop: string[];
  add: string[];
  more?: string;
  confirm: boolean;
  /** Print the breakdown JSON on stdout. The selection list goes to stderr. The HTML path does too. */
  json?: boolean;
  /** Print the fixed chat summary on stdout. The list and the progress lines go to stderr. */
  format?: "chat";
  /** The two progress lines, as printed. Used by the MCP tool for progress notifications. */
  onProgress?: (line: string) => void;
  /** en or vi. Any other value is an error and writes no report. Default en. */
  lang?: string;
  /** Also write a copy of the HTML report to this file. */
  html?: string;
  /** Write the HTML file and do not open it. */
  noOpen?: boolean;
  /** One snapshot JSON file. A live handle, id or URL is refused and nothing is fetched. */
  mine?: string;
  /** The extension's "My channel": a handle, id or link read live after the reference. A failed read leaves it out and the run goes on. */
  mineRef?: string;
  /** Your channel as a snapshot already in memory (tests, and the extension when it has one). */
  mineSnapshot?: ChannelSnapshot;
  /** Node's version string. Below 22 blocks before a read. Default is this process. */
  nodeVersion?: string;
  /** When set, Chrome is checked once. A miss prints one line and the run continues. */
  probeChrome?: () => Promise<"found" | "missing">;
  /** Opens the saved HTML file. Not called for --confirm, --json or --no-open. */
  openReport?: (file: string) => void | Promise<void>;
  /** A set key is sent only on a live channel read. The value is never printed. Omit to use the environment. */
  apiKey?: string;
  snapshot?: ChannelSnapshot;
  now?: number;
  fetcher?: PageFetcher;
  /** When set, used instead of the transcript reader. Not paced, and not called for a usable file transcript. */
  fetchTranscript?: (video: Video) => Promise<BreakdownTranscriptRead>;
  openBrowser?: typeof openBrowser;
  /** Labels and keep flags are caller input. The command does not invent them, and the CLI does not take a flag for them. */
  labels?: BreakdownLabels;
  keepFlags?: readonly BreakdownKeepFlag[];
  /** False skips the transcript cache and the frame cache. The breakdown JSON is still written. Not forwarded to fetchChannel. */
  cache?: boolean;
  /**
   * Opt in to the extra public-page reads when a fetcher is passed. Omitted, a passed fetcher stays a stand-in.
   * fetchCache is fetchChannel's cache. It is not `cache`.
   */
  history?: boolean;
  frames?: boolean;
  comments?: boolean;
  fetchCache?: boolean;
  /**
   * When this returns false, the run stops opening further reads and does not write its report.
   * The CLI does not set it. The extension sets it so Clear data cannot be undone by a run already going.
   */
  isCurrent?: () => boolean;
  /**
   * The CLI omits this and keeps the org links. The extension sets false so its report has none.
   * The HTML string is otherwise the same.
   */
  orgLinks?: boolean;
  /** Preview-frame labels the caller already decided, keyed by video id. The CLI does not take a flag for them. */
  visualLabels?: Readonly<Record<string, readonly VisualLabelInput[]>>;
  /**
   * Sheet bytes. Passed: read frames after the transcript walk, including when transcripts are local.
   * Null: do not read frames. Omitted: read frames only when a transcript was fetched from the network and that walk did not refuse.
   */
  imageFetcher?: ImageFetcher | null;
  write?: (text: string) => void;
  writeError?: (text: string) => void;
}

export type BreakdownRun = {
  status: 0 | 2;
  stdout: string;
  stderr: string;
  /** Set once the HTML file is written. */
  reportPath?: string;
  /** The three lines printed after the parts: keep, change, what not to copy. */
  mainLines?: [string, string, string];
  /** Set when this run wrote the share-card PNG. */
  cardPath?: string;
};

const MORE_ERROR = (got: string) => `--more needs a whole number of 1 or more, for example --more 10. Got "${got}".\n`;
const LIVE_MINE = "breakdown does not fetch --mine. Give a snapshot JSON file. A live fetch is a later command.\n";
const OLD_NAME = "Channel name and handle are not compared in this read.";

function mineArgumentKind(value: string): "file" | "live" {
  if (value.endsWith(".json")) return "file";
  try {
    parseChannelRef(value);
    return "live";
  } catch {
    return "file";
  }
}

function realChannelId(id: string): string | undefined {
  return id !== "" && id !== "local" ? id : undefined;
}

/** Copy readable transcripts from this walk onto an in-memory snapshot. The copy is not written as a transcript file. */
function attachBreakdownTranscripts(snapshot: ChannelSnapshot, videos: readonly BreakdownVideoInput[]): ChannelSnapshot {
  const byId = new Map(videos.map((entry) => [entry.videoId, entry] as const));
  return {
    ...snapshot,
    videos: snapshot.videos.map((video) => {
      const entry = byId.get(video.id);
      if (!entry || "status" in entry) return video;
      if ("segments" in entry) {
        return { ...video, transcriptSegments: entry.segments, transcript: entry.segments.map((segment) => segment.text).join(" "), transcriptSource: video.transcriptSource ?? "cache" };
      }
      return { ...video, transcript: entry.text, transcriptSource: video.transcriptSource ?? "file" };
    }),
  };
}

function mineVideos(snapshot: ChannelSnapshot): BreakdownVideoInput[] {
  const videos: BreakdownVideoInput[] = [];
  for (const video of snapshot.videos) {
    const filed = usableFileTranscript(video);
    if (filed?.kind === "segments") videos.push({ videoId: video.id, segments: filed.segments });
    else if (filed?.kind === "text") videos.push({ videoId: video.id, text: filed.text });
  }
  return videos;
}

function parseMore(more: string | undefined): { ok: true; more?: number } | { ok: false; error: string } {
  if (more === undefined) return { ok: true };
  if (!/^\d+$/.test(more)) return { ok: false, error: MORE_ERROR(more) };
  const value = Number(more);
  if (!Number.isSafeInteger(value) || value < 1) return { ok: false, error: MORE_ERROR(more) };
  return { ok: true, more: value };
}

function parseDrops(drop: readonly string[]): { ok: true; drop: number[] } | { ok: false; error: string } {
  const positions: number[] = [];
  for (const raw of drop) {
    if (!/^\d+$/.test(raw)) return { ok: false, error: `--drop needs a whole number of 1 or more, got "${raw}".\n` };
    const position = Number(raw);
    if (!Number.isSafeInteger(position) || position < 1) return { ok: false, error: `--drop needs a whole number of 1 or more, got "${raw}".\n` };
    positions.push(position);
  }
  return { ok: true, drop: positions };
}

function announcement(snapshot: ChannelSnapshot, ids: readonly string[]): string {
  const lines = ids.map((id) => {
    const title = snapshot.videos.find((video) => video.id === id)?.title ?? "";
    return `- https://www.youtube.com/watch?v=${id} "${title}"`;
  });
  return [
    `Reading exact dates from these public video pages, most viewed first, until ${BREAKDOWN.mostViewed} long-form videos in the last 12 months have an exact date:`,
    ...lines,
    "",
  ].join("\n");
}

function livePages(): PageFetcher {
  return (url, init) =>
    fetch(url, {
      ...init,
      headers: { "user-agent": "unbox-channel", "accept-language": "en-US,en;q=0.9", ...(init?.headers ?? {}) },
      signal: AbortSignal.timeout(30_000),
    });
}

async function readDates(snapshot: ChannelSnapshot, fetcher: PageFetcher, now: number | undefined, emit: (text: string) => void): Promise<ChannelSnapshot> {
  const named = breakdownCandidates(snapshot, now);
  if (named.length === 0) return snapshot;
  emit(announcement(snapshot, named));
  const reader = paced(fetcher);
  let current = snapshot;
  for (const id of named) {
    if (!breakdownCandidates(current, now).includes(id)) break;
    try {
      const page = await fetchWatchPage(reader, id);
      current = applyPageFacts(current, id, { publishedAt: page?.publishedAt, durationSeconds: page?.durationSeconds });
    } catch (err) {
      if (!(err instanceof Refused)) throw err;
      emit(`YouTube stopped answering (${err.message}). Nothing was retried.\n\n`);
      break;
    }
  }
  return current;
}

function breakdownFile(channelId: string): string {
  const safe = channelId.replace(/[^\w-]/g, "_");
  return join(cacheDir(), "breakdowns", `${safe}.json`);
}

function writeBreakdown(channelId: string, body: string): string {
  const path = breakdownFile(channelId);
  mkdirSync(join(cacheDir(), "breakdowns"), { recursive: true });
  writeFileSync(path, body);
  return path;
}

function fetchedInput(videoId: string, got: BreakdownTranscriptRead): BreakdownVideoInput {
  switch (got.kind) {
    case "segments":
      return isUsableSegments(got.segments) ? { videoId, segments: got.segments } : { videoId, status: "no narration" };
    case "text":
      return isUsableTranscriptText(got.text) ? { videoId, text: got.text } : { videoId, status: "no narration" };
    case "status":
      return { videoId, status: got.status };
    case "refused":
      return { videoId, status: "could not fetch" };
    default: {
      const never: never = got;
      return never;
    }
  }
}

const PAUSE = "Paused before reading transcripts. Run the same command without --confirm to read them.\n";

export async function runBreakdownCommand(input: BreakdownRunInput): Promise<BreakdownRun> {
  const out: string[] = [];
  const err: string[] = [];
  const emitOut = (text: string) => {
    out.push(text);
    input.write?.(text);
  };
  const emitErr = (text: string) => {
    err.push(text);
    input.writeError?.(text);
  };
  const chat = input.format === "chat";
  const emit = (text: string) => {
    if (input.json || (chat && !input.confirm)) emitErr(text);
    else emitOut(text);
  };
  const note = (line: string) => {
    emitErr(line);
    input.onProgress?.(line);
  };
  const fail = (error: string): BreakdownRun => {
    emitErr(error);
    return { status: 2, stdout: out.join(""), stderr: err.join("") };
  };
  if (chat && input.json) return fail("--format chat cannot be combined with --json.\n");
  if (input.refs.length > 1) return fail("The breakdown takes one channel. A second channel was given, and nothing was read.\n");
  if (input.refs.length > 0 && (input.files.length > 0 || input.snapshot !== undefined)) {
    return fail("Give a channel, or --from <snapshot.json>, not both. Nothing was read.\n");
  }
  if (input.mine !== undefined && mineArgumentKind(input.mine) === "live") return fail(LIVE_MINE);
  const more = parseMore(input.more);
  if (!more.ok) return fail(more.error);
  const drops = parseDrops(input.drop);
  if (!drops.ok) return fail(drops.error);
  if (input.lang !== undefined && input.lang !== "en" && input.lang !== "vi") return fail(`--lang must be en or vi, got "${input.lang}".\n`);
  if (input.refs.length === 1 && input.snapshot === undefined && input.files.length === 0) {
    try {
      parseChannelRef(input.refs[0]!);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return fail(message.endsWith("\n") ? message : `${message}\n`);
    }
  }
  if (input.snapshot === undefined && input.files.length > 1) return fail("breakdown takes one --from.\n");
  if (input.snapshot === undefined && input.files.length === 0 && input.refs.length === 0) return fail("Give one channel, or --from <snapshot.json>.\n");
  const node = nodeLine(input.nodeVersion ?? process.versions.node);
  if (!node.ok) return fail(node.line);
  if (input.probeChrome) {
    const chrome = await input.probeChrome();
    if (chrome === "missing") emitErr(CHROME_MISSING);
  }
  let snapshot: ChannelSnapshot;
  if (input.snapshot !== undefined) snapshot = input.snapshot;
  else if (input.files.length === 1) {
    try {
      snapshot = loadSnapshot(input.files[0]!);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : String(caught);
      return fail(message.endsWith("\n") ? message : `${message}\n`);
    }
  }
  else {
    const key = resolvedApiKey(input.apiKey);
    try {
      snapshot = await fetchChannel(input.refs[0]!, {
        ...(key ? { apiKey: key } : {}),
        ...(input.fetcher ? { fetcher: input.fetcher } : {}),
        ...(input.imageFetcher !== undefined ? { imageFetcher: input.imageFetcher } : {}),
        ...(input.now !== undefined ? { now: input.now } : {}),
        ...(input.history !== undefined ? { history: input.history } : {}),
        ...(input.frames !== undefined ? { frames: input.frames } : {}),
        ...(input.comments !== undefined ? { comments: input.comments } : {}),
        ...(input.fetchCache !== undefined ? { cache: input.fetchCache } : {}),
        onProgress: (message) => input.onProgress?.(message.endsWith("\n") ? message : `${message}\n`),
        ...(input.isCurrent ? { isCurrent: input.isCurrent } : {}),
      });
    } catch (caught) {
      if (caught instanceof RunStopped) return { status: 0, stdout: out.join(""), stderr: err.join("") };
      if (caught instanceof Refused) return fail(`YouTube stopped answering (${caught.message}). Nothing was retried.\n`);
      const message = caught instanceof Error ? caught.message : String(caught);
      return fail(message.endsWith("\n") ? message : `${message}\n`);
    }
  }
  let mineSnapshot: ChannelSnapshot | undefined = input.mineSnapshot;
  if (mineSnapshot === undefined && input.mine === undefined && input.mineRef !== undefined && input.mineRef.trim() !== "") {
    // Said before it happens (spec 2026-12-21-extension-compare-mine-video). Comments and frames are not read for it.
    const said = `Also reading your channel ${input.mineRef.trim()}.\n`;
    emitErr(said);
    input.onProgress?.(said);
    const key = resolvedApiKey(input.apiKey);
    try {
      mineSnapshot = await fetchChannel(input.mineRef.trim(), {
        ...(key ? { apiKey: key } : {}),
        ...(input.fetcher ? { fetcher: input.fetcher } : {}),
        imageFetcher: null,
        ...(input.now !== undefined ? { now: input.now } : {}),
        ...(input.history !== undefined ? { history: input.history } : {}),
        frames: false,
        comments: false,
        ...(input.fetchCache !== undefined ? { cache: input.fetchCache } : {}),
        ...(input.isCurrent ? { isCurrent: input.isCurrent } : {}),
      });
    } catch (caught) {
      if (caught instanceof RunStopped) return { status: 0, stdout: out.join(""), stderr: err.join("") };
      const message = caught instanceof Error ? caught.message.trim() : String(caught);
      emitErr(`Your channel could not be read (${message.replace(/\.$/, "")}). The report leaves it out.\n`);
    }
    if (mineSnapshot !== undefined) {
      const refId = realChannelId(snapshot.channel.id);
      if (refId !== undefined && refId === realChannelId(mineSnapshot.channel.id)) {
        emitErr("Your channel is the channel being broken down, so it is not put next to itself.\n");
        mineSnapshot = undefined;
      }
    }
  }
  if (input.mine !== undefined) {
    try {
      mineSnapshot = loadSnapshot(input.mine);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return fail(message.endsWith("\n") ? message : `${message}\n`);
    }
    const refId = realChannelId(snapshot.channel.id);
    const mineId = realChannelId(mineSnapshot.channel.id);
    if (refId !== undefined && refId === mineId) return fail(`The same channel was given more than once (${refId}). Give each channel once.\n`);
  }
  for (const raw of input.add) {
    const rejection = rejectionForAdd(snapshot, raw);
    if (rejection !== undefined) return fail(rejection);
  }
  const opening = rememberChannelRun(teardownChannel(snapshot, { now: referenceNow(snapshot) }));
  emit(`## Summary\n\n${summaryBullets(opening).map((bullet) => `- ${bullet}`).join("\n")}\n\n`);
  emit(renderMarkdown(opening));
  snapshot = await readDates(snapshot, input.fetcher ?? livePages(), input.now, emit);
  const selected = selectBreakdown(snapshot, input.now);
  const adjusted = adjustBreakdown(selected, snapshot, { drop: drops.drop, add: input.add, ...(more.more !== undefined ? { more: more.more } : {}) }, input.now);
  if (!adjusted.ok) return fail(adjusted.error);
  emit(
    renderBreakdown(adjusted.selection, {
      mostViewed: opening.mostViewed.map((video) => video.id),
      newest: opening.newest.map((video) => video.id),
    }),
  );
  if (input.confirm) {
    emitErr(PAUSE);
    return { status: 0, stdout: out.join(""), stderr: err.join("") };
  }

  const browser: BreakdownBrowserSlot = {};
  const videos: BreakdownVideoInput[] = [];
  let refused = false;
  const byId = new Map(snapshot.videos.map((video) => [video.id, video]));
  const order = adjusted.selection.order;
  const seenPages = new Map<string, { storyboardSpec?: string; playability?: string; playabilityReason?: string }>();
  const transcriptFetcher = paced(async (url, init) => {
    const res = await (input.fetcher ?? livePages())(url, init);
    if (!url.includes("/watch?")) return res;
    const html = await res.text();
    const id = /[?&]v=([^&]+)/.exec(url)?.[1];
    if (id) {
      const videoId = decodeURIComponent(id);
      const page = parseWatchPage(videoId, html);
      seenPages.set(videoId, {
        ...(page?.storyboardSpec ? { storyboardSpec: page.storyboardSpec } : {}),
        ...(page?.playability ? { playability: page.playability } : {}),
        ...(page?.playabilityReason ? { playabilityReason: page.playabilityReason } : {}),
      });
    }
    return { ok: res.ok, status: res.status, text: async () => html };
  });
  const readNow = input.now ?? Date.now();
  const useCache = input.cache !== false;
  try {
    for (let index = 0; index < order.length; index++) {
      if (input.isCurrent && !input.isCurrent()) break;
      const id = order[index]!;
      const video = byId.get(id);
      const filed = video ? usableFileTranscript(video) : undefined;
      const cached = !filed && video && useCache ? cachedBreakdownTranscript(video.id, readNow) : undefined;
      let entry: BreakdownVideoInput;
      if (filed?.kind === "segments") entry = { videoId: id, segments: filed.segments };
      else if (filed?.kind === "text") entry = { videoId: id, text: filed.text };
      else if (cached) entry = { videoId: id, segments: cached };
      else if (!video || refused) entry = { videoId: id, status: "could not fetch" };
      else if (input.fetchTranscript) {
        const got = await input.fetchTranscript(video);
        if (got.kind === "refused") {
          refused = true;
          emitErr(`YouTube stopped answering (${got.message}). Nothing was retried.\n\n`);
          entry = { videoId: id, status: "could not fetch" };
        } else entry = fetchedInput(id, got);
      } else {
        const got = await readBreakdownTranscript(video, {
          fetcher: transcriptFetcher,
          now: input.now ?? Date.now(),
          cache: input.cache !== false,
          browser,
          openBrowser: input.openBrowser ?? openBrowser,
        });
        if (got.kind === "refused") {
          refused = true;
          emitErr(`YouTube stopped answering (${got.message}). Nothing was retried.\n\n`);
          entry = { videoId: id, status: "could not fetch" };
        } else entry = fetchedInput(id, got);
      }
      videos.push(entry);
      const left = readsLeft(order, index + 1, byId, readNow, useCache);
      note(`Read transcript ${index + 1} of ${order.length}.${left > 0 ? ` About ${left} transcript reads left.` : ""}\n`);
    }
  } finally {
    await browser.reader?.close();
  }

  if (input.isCurrent && !input.isCurrent()) return { status: 0, stdout: out.join(""), stderr: err.join("") };
  const result = buildBreakdown(snapshot, adjusted.selection, {
    videos,
    ...(input.labels ? { labels: input.labels } : {}),
    ...(input.keepFlags ? { keepFlags: input.keepFlags } : {}),
  });
  const styles = await visualForBreakdown({ input, snapshot, order, byId, refused, emitErr, seenPages });
  const visual = buildVisualLines({
    videos: order.map((id) => ({ videoId: id, title: byId.get(id)?.title ?? "", style: styles.get(id) })),
    minMeasured: readableFloorFor(snapshot),
  });
  result.keep.push(...visual.keep.map(asBreakdownLine));
  result.change.push(...visual.change.map(asBreakdownLine));
  result.notMeasured.push(...visual.notMeasured);
  result.patternsShown = result.keep.length;
  const hookFlags = [...new Set((input.keepFlags ?? []).filter((flag) => flag.hook === true).map((flag) => flag.name))];
  const reportSnapshot = attachBreakdownTranscripts(snapshot, videos);
  const teardown = teardownChannel(reportSnapshot, { now: referenceNow(snapshot) });
  if (opening.whatChanged) teardown.whatChanged = opening.whatChanged;
  result.hookComparison = teardown.hookComparison;
  const nextVideoIdeas = buildNextVideoIdeas(teardown, result, { hookFlags });
  result.nextVideoIdeas = nextVideoIdeas;
  const visualPaces = [...styles.values()].flatMap((style) => {
    const pace = style.numbers["pictureChangesPerMinute:body"];
    return style.measured && typeof pace === "number" ? [pace] : [];
  });
  const nextVideoBlueprint = buildNextVideoBlueprint({ teardown, ideas: nextVideoIdeas, breakdown: result, snapshot: reportSnapshot, visualPaces });
  result.nextVideoBlueprint = nextVideoBlueprint;
  const channelBlueprint = buildChannelBlueprint({ teardown, ideas: nextVideoIdeas, breakdown: result, snapshot: reportSnapshot, visualPaces });
  result.channelBlueprint = channelBlueprint;
  if (mineSnapshot) result.notMeasured = result.notMeasured.filter((sentence) => sentence !== OLD_NAME);
  const mine = mineSnapshot ? compareMine(snapshot, mineSnapshot, result, { videos: mineVideos(mineSnapshot) }) : undefined;
  const body = { ...(mine ? { ...result, mine } : result), ...(opening.whatChanged ? { whatChanged: opening.whatChanged } : {}) };
  const json = `${JSON.stringify(body, null, 2)}\n`;
  const path = writeBreakdown(snapshot.channel.id, json);
  emitErr(`Breakdown: ${path}\n`);
  const firstIdea = nextVideoIdeas.ideas[0];
  const yourNext = firstIdea
    ? `## Your next video\n\n${nextVideoDirectionLine(firstIdea.sentence, firstIdea)}\n\n`
    : `## Your next video\n\n${nextVideoIdeas.empty ?? "No idea with enough evidence."}\n\n`;
  const blueprintMarkdown = nextVideoBlueprintMarkdown(nextVideoBlueprint, "en");
  const channelMarkdown = channelBlueprintMarkdown(channelBlueprint, "en");
  const parts = `${yourNext}${renderBreakdownParts(result)}${renderNextVideoIdeas(nextVideoIdeas, result)}${blueprintMarkdown.length ? `${blueprintMarkdown.join("\n")}\n` : ""}${channelMarkdown.length ? `${channelMarkdown.join("\n")}\n` : ""}${mine ? renderMine(mine) : ""}`;
  if (input.json) emitOut(json);
  else if (chat) emitErr(parts);
  else emitOut(parts);
  const lines = mainLines(result);
  const keep = reportLines(result.keep);
  const change = reportLines(result.change);
  const report = buildReport(teardown, { keep, change, transcriptBreakdown: true, transcriptsRead: { read: result.readable, of: result.selected } });
  const saved = saveReport(report, renderHtml(report, { markdown: renderMarkdown(teardown), lang: input.lang === "vi" ? "vi" : "en", nextVideoIdeas: { ideas: nextVideoIdeas, breakdown: result }, ...(mine ? { mine } : {}), ...(input.orgLinks === false ? { orgLinks: false } : {}) }), input.html ? { copyTo: input.html } : {});
  emitErr(`Report: ${saved.html}\n${saved.copy ? `Copy: ${saved.copy}\n` : ""}`);
  let cardPath: string | undefined;
  if (chat) {
    cardPath = saved.json.replace(/\.json$/, "") + "-card.png";
    writeFileSync(cardPath, await renderCardPng(renderCardSvg(buildCard(report))));
    emitOut(
      renderChatSummary({
        report,
        breakdown: result,
        ideas: nextVideoIdeas,
        reportPath: saved.html,
        cardPath,
        mineCompared: mineSnapshot !== undefined,
      }),
    );
  }
  if (!input.noOpen && !input.json && input.openReport) {
    try {
      await input.openReport(saved.html);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      emitErr(`Could not open ${saved.html} (${message}). The report is saved.\n`);
    }
  }
  return { status: 0, stdout: out.join(""), stderr: err.join(""), reportPath: saved.html, mainLines: lines, ...(cardPath ? { cardPath } : {}) };
}

function referenceNow(snapshot: ChannelSnapshot): number {
  const fetched = snapshot.fetchedAt !== undefined ? Date.parse(snapshot.fetchedAt) : Number.NaN;
  return Number.isNaN(fetched) ? Date.now() : fetched;
}

/** Selected videos from this one through the last that a file or the 7-day cache does not already serve. */
function readsLeft(order: readonly string[], from: number, byId: ReadonlyMap<string, Video>, now: number, cache: boolean): number {
  let left = 0;
  for (let index = from; index < order.length; index++) {
    const video = byId.get(order[index]!);
    if (!video) {
      left += 1;
      continue;
    }
    if (usableFileTranscript(video)) continue;
    if (cache && cachedBreakdownTranscript(video.id, now)) continue;
    left += 1;
  }
  return left;
}

/** The first line of each part, or that part's empty sentence. The text is the breakdown's own sentence. */
export function mainLines(result: BreakdownResult): [string, string, string] {
  return [result.keep[0]?.text ?? "No clear pattern.", result.change[0]?.text ?? "No change line.", result.notToCopy[0]?.text ?? "No signature element found."];
}

/** Drop `, seen in N of M <unit>` so the report shows that count once, beside the phrase. */
export function breakdownPhrase(line: Pick<BreakdownLine, "text" | "seen" | "of" | "ofWhat">): string {
  const marker = `, seen in ${line.seen} of ${line.of}`;
  const at = line.text.indexOf(marker);
  if (at < 0) return line.text;
  let rest = line.text.slice(at + marker.length);
  const short = line.ofWhat.replace(/^(?:selected|readable) /, "");
  const units = short === line.ofWhat ? [line.ofWhat] : [line.ofWhat, short];
  for (const unit of units) {
    if (rest.startsWith(` ${unit}`)) {
      rest = rest.slice(unit.length + 1);
      break;
    }
  }
  return `${line.text.slice(0, at)}${rest}`;
}

function reportKind(kind: BreakdownKind): "measured" | "judgment" {
  switch (kind) {
    case "measured":
      return "measured";
    case "judgment":
    case "measured+judgment":
      return "judgment";
    default: {
      const never: never = kind;
      return never;
    }
  }
}

function reportLines(lines: readonly BreakdownLine[]): ReportLine[] {
  return lines.map((line) => {
    const evidence = line.evidence.slice(0, REPORT.maxEvidence).map((item) => ({
      videoId: item.videoId,
      title: item.title,
      url: watchUrl(item.videoId, item.startSeconds),
    }));
    return {
      id: line.id,
      text: breakdownPhrase(line),
      count: [line.seen, line.of],
      note: line.ofWhat,
      kind: reportKind(line.kind),
      evidence,
      ...(line.evidence.length > REPORT.maxEvidence ? { more: line.evidence.length - REPORT.maxEvidence } : {}),
    };
  });
}

function asBreakdownLine(line: VisualBreakdownLine): BreakdownLine {
  return {
    id: line.id,
    part: line.part,
    text: line.text,
    seen: line.seen,
    of: line.of,
    ofWhat: "videos",
    kind: line.kind,
    evidence: line.evidence.map((item) => ({ videoId: item.videoId, title: item.title })),
    quotes: [],
    ...(line.recurrence !== undefined ? { recurrence: line.recurrence } : {}),
    ...(line.provisional ? { provisional: true as const } : {}),
    ...(line.policy ? { policy: line.policy } : {}),
  };
}

function knownDuration(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined;
}

function breakdownImages(input: BreakdownRunInput, refused: boolean): ImageFetcher | null {
  if (refused || input.imageFetcher === null) return null;
  return input.imageFetcher ?? defaultImageFetcher;
}

async function visualForBreakdown(args: {
  input: BreakdownRunInput;
  snapshot: ChannelSnapshot;
  order: readonly string[];
  byId: ReadonlyMap<string, Video>;
  refused: boolean;
  emitErr: (text: string) => void;
  seenPages: ReadonlyMap<string, { storyboardSpec?: string; playability?: string; playabilityReason?: string }>;
}): Promise<Map<string, VisualStyle>> {
  const { input, snapshot, order, byId, refused, emitErr, seenPages } = args;
  const styles = new Map<string, VisualStyle>();
  const channelId = snapshot.channel.id;
  const baseFor = (id: string) => {
    const video = byId.get(id);
    const duration = knownDuration(video?.durationSeconds);
    const labels = input.visualLabels?.[id];
    return {
      videoId: id,
      title: video?.title ?? "",
      channelId,
      ...(duration !== undefined ? { durationSeconds: duration } : {}),
      ...(labels !== undefined ? { labels: [...labels] } : {}),
    };
  };
  if (refused) {
    for (const id of order) styles.set(id, visualStyleFromRead({ blocked: "refused" }, baseFor(id)));
    return styles;
  }
  const images = breakdownImages(input, refused);
  if (!images) {
    for (const id of order) styles.set(id, visualStyleFromRead(undefined, baseFor(id)));
    return styles;
  }
  const read = await readVisualStoryboards({
    videos: order.map((id) => {
      const seen = seenPages.get(id);
      if (!seen) return { id };
      return {
        id,
        pageRead: true,
        ...(seen.storyboardSpec ? { storyboardSpec: seen.storyboardSpec } : {}),
        ...(seen.playability ? { playability: seen.playability } : {}),
        ...(seen.playabilityReason ? { playabilityReason: seen.playabilityReason } : {}),
      };
    }),
    pages: paced(input.fetcher ?? livePages()),
    images,
    now: input.now ?? Date.now(),
    cache: input.cache !== false,
    onProgress: (done, total) => {
      const line = `Read preview frames ${done} of ${total}\n`;
      emitErr(line);
      input.onProgress?.(line);
    },
  });
  if (read.refused) emitErr(`YouTube stopped answering (${read.message ?? "the preview-frame read stopped"}). Nothing was retried.\n`);
  const byRead = new Map(read.results.map((row) => [row.id, row]));
  for (const id of order) styles.set(id, visualStyleFromRead(byRead.get(id), baseFor(id)));
  return styles;
}
