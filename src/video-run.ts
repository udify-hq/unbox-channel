import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { cacheDir } from "./ingest/cache.ts";
import { captionsToSegments, loadSnapshot } from "./ingest/files.ts";
import { paced, Refused, type PageFetcher } from "./ingest/pages.ts";
import { defaultImageFetcher, type ImageFetcher } from "./ingest/thumbnails.ts";
import { readVisualStoryboards } from "./ingest/visual-frames.ts";
import {
  cleanTranscriptSegments,
  cleanTranscriptText,
  isUsableSegments,
  isUsableTranscriptText,
  openBrowser,
  readBreakdownTranscript,
  usableFileTranscript,
  type BreakdownBrowserSlot,
  type BreakdownTranscriptRead,
} from "./ingest/transcripts.ts";
import { parseWatchPage, type WatchPage } from "./ingest/watch.ts";
import { unlock } from "./report/unlock.ts";
import { resolveAdded } from "./signals/breakdown-selection.ts";
import { buildVideoTeardown, videoTeardownNumbers, type VideoTeardown, type VideoTeardownBeatInput, type VideoTeardownPrior } from "./signals/video-teardown.ts";
import { buildVisualStyle, renderVisualMarkdown, visualStyleFromRead, type VisualLabelInput, type VisualStyle } from "./signals/visual-style.ts";
import { ratioShown } from "./stats.ts";
import { clock } from "./teardown.ts";
import type { ChannelSnapshot, TranscriptSegment, Video } from "./types.ts";

/**
 * The `video` command: one video's hook, structure and pace, then visual style from public preview frames.
 * A transcript the user already gave is not fetched for the transcript. The public storyboard is still read when the command has a video id, unless --confirm stopped the run, the transcript walk refused, or imageFetcher is null.
 * A fetch uses the existing reader and stops when YouTube refuses.
 */

export interface VideoRunInput {
  ref?: string;
  transcriptPath?: string;
  /** Pasted text. No segments. */
  transcriptText?: string;
  /** Stdin, already read. No segments. */
  stdin?: string;
  from?: string;
  beatsPath?: string;
  /** Already parsed. A test can pass beats without a file. */
  beats?: VideoTeardownBeatInput[];
  confirm: boolean;
  json?: boolean;
  snapshot?: ChannelSnapshot;
  now?: number;
  fetcher?: PageFetcher;
  /** When set, used instead of the transcript reader. */
  readTranscript?: (video: Video) => Promise<BreakdownTranscriptRead>;
  openBrowser?: typeof openBrowser;
  /** False skips the transcript cache and the frame cache. Saved number files are separate. */
  cache?: boolean;
  /** Preview-frame labels the caller already decided. The CLI does not take a flag for them. */
  visualLabels?: VisualLabelInput[];
  /**
   * Sheet bytes. Passed: use it.
   * Null: do not read frames. Omitted: still read the public storyboard when the command has a video id, unless --confirm stopped the run or the transcript walk refused.
   * A transcript the user already gave is not fetched for the transcript.
   */
  imageFetcher?: ImageFetcher | null;
  write?: (text: string) => void;
  writeError?: (text: string) => void;
  /**
   * The video's public page, already read by the caller (the extension reads transcripts in a tab, so the
   * command does not read the page itself). Gives the title, the length and the channel for the comparison.
   */
  page?: Pick<WatchPage, "title" | "durationSeconds" | "channelId">;
}

/** json: the same body `--json` prints, set when the run built one. */
export type VideoRun = { status: 0 | 2; stdout: string; stderr: string; json?: unknown };

const SOURCES = [
  "a file the user provides",
  "this machine's cache from the last 7 days",
  "a public caption track",
  "the transcript panel in Chrome",
];

const BEAT_FILE = (path: string) => `${path} is not a beat file. Give a JSON array of beats, each with a name, text, startWord and startSeconds.\n`;

function livePages(): PageFetcher {
  return (url, init) =>
    fetch(url, {
      ...init,
      headers: { "user-agent": "unbox-channel", "accept-language": "en-US,en;q=0.9", ...(init?.headers ?? {}) },
      signal: AbortSignal.timeout(30_000),
    });
}

function safeId(id: string): string {
  return id.replace(/[^\w-]/g, "_");
}

function videoDir(channelId: string): string {
  return join(cacheDir(), "video-teardowns", safeId(channelId));
}

function knownDuration(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined;
}

function oneDecimal(value: number): string {
  return ratioShown(value).toFixed(1);
}

function medianSuffix(medians: Record<string, number> | undefined, key: string): string {
  const value = medians?.[key];
  return value === undefined ? "" : ` (median ${value})`;
}

function loadBeats(path: string): { ok: true; beats: VideoTeardownBeatInput[] } | { ok: false; error: string } {
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return { ok: false, error: BEAT_FILE(path) };
  }
  if (!Array.isArray(data)) return { ok: false, error: BEAT_FILE(path) };
  const beats: VideoTeardownBeatInput[] = [];
  for (const item of data) {
    if (!item || typeof item !== "object") return { ok: false, error: BEAT_FILE(path) };
    const beat = item as Partial<VideoTeardownBeatInput>;
    beats.push({
      name: typeof beat.name === "string" ? beat.name : "",
      text: typeof beat.text === "string" ? beat.text : "",
      startWord: typeof beat.startWord === "number" ? beat.startWord : Number.NaN,
      startSeconds: typeof beat.startSeconds === "number" ? beat.startSeconds : null,
    });
  }
  return { ok: true, beats };
}

function readUserFile(path: string): { ok: true; transcript: string; segments?: TranscriptSegment[] } | { ok: false; error: string } {
  let raw: string;
  try {
    raw = readFileSync(path, "utf8");
  } catch {
    return { ok: false, error: `Could not read ${path}.\n` };
  }
  const ext = extname(path).toLowerCase();
  if (ext === ".srt" || ext === ".vtt") {
    const segments = cleanTranscriptSegments(captionsToSegments(raw));
    return { ok: true, transcript: segments.map((segment) => segment.text).join(" "), segments };
  }
  return { ok: true, transcript: cleanTranscriptText(raw) };
}

function readPriors(channelId: string, videoId: string): VideoTeardownPrior[] {
  const dir = videoDir(channelId);
  if (!existsSync(dir)) return [];
  const priors: VideoTeardownPrior[] = [];
  for (const name of readdirSync(dir)) {
    if (!name.endsWith(".json")) continue;
    try {
      const data = JSON.parse(readFileSync(join(dir, name), "utf8")) as { videoId?: unknown; numbers?: unknown };
      if (typeof data.videoId !== "string" || data.videoId === videoId) continue;
      if (!data.numbers || typeof data.numbers !== "object" || Array.isArray(data.numbers)) continue;
      const numbers: Record<string, number> = {};
      for (const [key, value] of Object.entries(data.numbers)) {
        if (typeof value === "number" && Number.isFinite(value)) numbers[key] = value;
      }
      priors.push({ videoId: data.videoId, numbers });
    } catch {
      // Unreadable, or not this numbers JSON. It is not one of the five.
    }
  }
  return priors;
}

function writeNumbers(channelId: string, videoId: string, title: string | undefined, numbers: Record<string, number>): string {
  const dir = videoDir(channelId);
  mkdirSync(dir, { recursive: true });
  const path = join(dir, `${safeId(videoId)}.json`);
  const body = { videoId, channelId, ...(title !== undefined && title !== "" ? { title } : {}), numbers };
  writeFileSync(path, `${JSON.stringify(body, null, 2)}\n`);
  return path;
}

function sources(videoId: string): string {
  return [`Reading the transcript of ${videoId}. A refusal stops the read. Nothing is retried. Sources, in order:`, ...SOURCES.map((source) => `- ${source}`), ""].join("\n");
}

function statusReport(status: string, refused?: string): { stdout: string; stderr: string } {
  const sentence = `Not measured: ${status}.`;
  const stderr = `${refused !== undefined ? `YouTube stopped answering (${refused}). Nothing was retried.\n` : ""}${unlock("no-transcript")}\n`;
  return { stdout: `${sentence}\n`, stderr };
}

/** Markdown in the order hook, structure, pace, against the channel. A quote sits under the hook or its beat. */
export function renderVideoMarkdown(result: VideoTeardown): string {
  const lines: string[] = [];
  lines.push(result.title !== undefined && result.title !== "" ? `# ${result.title}` : "# Video teardown");
  if (result.videoId) lines.push("", `Video ${result.videoId}`);
  lines.push("", "## Hook");
  if (result.hook) {
    lines.push(
      "",
      `Words: ${result.hook.words}${medianSuffix(result.medians, "hookWords")}`,
      `Questions: ${result.hook.questions}${medianSuffix(result.medians, "hookQuestions")}`,
      `You/your: ${result.hook.youYour}${medianSuffix(result.medians, "hookYouYour")}`,
      `Numbers: ${result.hook.numbers}${medianSuffix(result.medians, "hookNumbers")}`,
    );
    if (result.hook.estimatedFromWordCount) lines.push("Estimated from word count.");
    if (result.hook.mainQuestionSeconds !== undefined) lines.push(`Main question's second: ${result.hook.mainQuestionSeconds}${medianSuffix(result.medians, "mainQuestionSeconds")}`);
  }
  for (const quote of result.quotes.filter((item) => item.role === "hook")) lines.push("", quote.text, `${quote.videoId} at ${clock(quote.startSeconds)}`);
  if (result.openingTechnique) lines.push("", `Opening technique (judgment): ${result.openingTechnique.text}`);

  lines.push("", "## Structure");
  for (const beat of result.beats ?? []) {
    const parts: string[] = [beat.name];
    if (beat.share !== undefined) parts.push(`share ${oneDecimal(beat.share * 100)}%`);
    if (beat.startSeconds !== undefined) parts.push(`start ${beat.startSeconds}s`);
    if (beat.lengthSeconds !== undefined) parts.push(`length ${oneDecimal(beat.lengthSeconds)}s`);
    if (beat.lengthWords !== undefined) parts.push(`length ${beat.lengthWords} words`);
    if (beat.estimatedFromWordCount) parts.push("estimated from word count");
    lines.push(`- ${parts.join(", ")}`);
    for (const quote of result.quotes.filter((item) => item.role === "section-opener" && item.section === beat.name)) {
      lines.push(`  ${quote.text}`, `  ${quote.videoId} at ${clock(quote.startSeconds)}`);
    }
  }

  lines.push("", "## Pace");
  for (const row of result.pace ?? []) {
    const parts = [`${row.words} words`];
    if (row.wordsPerMinute !== undefined) parts.push(`${oneDecimal(row.wordsPerMinute)} words per minute`);
    if (row.questionsPerThousand !== undefined) parts.push(`${oneDecimal(row.questionsPerThousand)} questions per 1,000 words`);
    if (row.youYourPerThousand !== undefined) parts.push(`${oneDecimal(row.youYourPerThousand)} you/your per 1,000 words`);
    lines.push(`- ${row.name}: ${parts.join(", ")}`);
  }

  lines.push("", "## Against the channel");
  if (result.medians) {
    for (const [key, value] of Object.entries(result.medians)) lines.push(`- ${key}: ${value}`);
  }

  if (result.notMeasured.length > 0) {
    lines.push("", "## Not measured");
    for (const line of result.notMeasured) lines.push(line);
  }
  lines.push("");
  return lines.join("\n");
}

function fromRead(got: BreakdownTranscriptRead): { ok: true; transcript: string; segments?: TranscriptSegment[] } | { ok: false; status: string; refused?: string } {
  switch (got.kind) {
    case "segments":
      return isUsableSegments(got.segments) ? { ok: true, transcript: got.segments.map((segment) => segment.text).join(" "), segments: got.segments } : { ok: false, status: "no narration" };
    case "text":
      return isUsableTranscriptText(got.text) ? { ok: true, transcript: cleanTranscriptText(got.text) } : { ok: false, status: "no narration" };
    case "status":
      return { ok: false, status: got.status };
    case "refused":
      return { ok: false, status: "could not fetch", refused: got.message };
    default: {
      const never: never = got;
      return never;
    }
  }
}

export async function runVideoCommand(input: VideoRunInput): Promise<VideoRun> {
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
  let built: unknown;
  const finish = (status: 0 | 2): VideoRun => ({ status, stdout: out.join(""), stderr: err.join(""), ...(built !== undefined ? { json: built } : {}) });
  const fail = (error: string): VideoRun => {
    emitErr(error);
    return finish(2);
  };

  let videoId: string | undefined;
  if (input.ref !== undefined && input.ref !== "") {
    const resolved = resolveAdded(input.ref);
    if (!resolved.ok) return fail(resolved.error);
    videoId = resolved.id;
  }

  let beats = input.beats;
  if (beats === undefined && input.beatsPath !== undefined) {
    const loaded = loadBeats(input.beatsPath);
    if (!loaded.ok) return fail(loaded.error);
    beats = loaded.beats;
  }

  let snapshot = input.snapshot;
  if (snapshot === undefined && input.from !== undefined) {
    try {
      snapshot = loadSnapshot(input.from);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return fail(message.endsWith("\n") ? message : `${message}\n`);
    }
  }
  if (snapshot !== undefined && videoId === undefined) return fail("video --from needs a video id.\n");

  let found: Video | undefined;
  if (snapshot !== undefined && videoId !== undefined) {
    found = snapshot.videos.find((video) => video.id === videoId);
    if (!found) return fail(`${videoId} is not in this snapshot.\n`);
  }

  let supplied: { transcript: string; segments?: TranscriptSegment[] } | undefined;
  let transcriptStatus: string | undefined;
  let source = "";
  if (input.transcriptPath !== undefined) {
    const loaded = readUserFile(input.transcriptPath);
    if (!loaded.ok) return fail(loaded.error);
    supplied = loaded;
    source = "Source: a file the user provides\n";
  } else if (input.transcriptText !== undefined) {
    supplied = { transcript: cleanTranscriptText(input.transcriptText) };
    source = "Source: text the user passed\n";
  } else if (input.stdin !== undefined) {
    supplied = { transcript: cleanTranscriptText(input.stdin) };
    source = "Source: text the user pasted\n";
  } else if (found) {
    const filed = usableFileTranscript(found);
    if (filed?.kind === "segments") {
      supplied = { transcript: filed.segments.map((segment) => segment.text).join(" "), segments: filed.segments };
      source = "Source: a transcript already on the snapshot\n";
    } else if (filed?.kind === "text") {
      supplied = { transcript: filed.text };
      source = "Source: a transcript already on the snapshot\n";
    }
  }

  if (supplied === undefined && videoId === undefined) return fail("Give a video id or --transcript.\n");

  const wouldFetch = supplied === undefined && videoId !== undefined;
  if (wouldFetch && videoId !== undefined) {
    emitErr(sources(videoId));
    if (input.confirm) return finish(0);
  } else if (source !== "") emitErr(source);

  let watched: WatchPage | undefined;
  let pageRead = false;
  if (wouldFetch && videoId !== undefined) {
    const video = found ?? { id: videoId, title: "" };
    const base = input.fetcher ?? livePages();
    const watching: PageFetcher = async (url, init) => {
      const res = await base(url, init);
      if (!url.includes("/watch?")) return res;
      const html = await res.text();
      pageRead = true;
      const page = parseWatchPage(videoId, html);
      if (page) watched = page;
      return { ok: res.ok, status: res.status, text: async () => html };
    };
    let got: BreakdownTranscriptRead;
    if (input.readTranscript) got = await input.readTranscript(video);
    else {
      const browser: BreakdownBrowserSlot = {};
      try {
        got = await readBreakdownTranscript(video, {
          fetcher: paced(watching),
          now: input.now ?? Date.now(),
          cache: input.cache !== false,
          browser,
          openBrowser: input.openBrowser ?? openBrowser,
        });
      } finally {
        await browser.reader?.close();
      }
    }
    const read = fromRead(got);
    const refused = !read.ok && read.refused !== undefined;
    if (pageRead && watched === undefined && !refused) {
      return fail(`Could not read "${videoId}" as a video. Give an 11-character video id or a watch URL.\n`);
    }
    if (!read.ok) {
      if (read.refused !== undefined) {
        const report = statusReport(read.status, read.refused);
        emitOut(input.json ? `${JSON.stringify({ quotes: [], notMeasured: [report.stdout.trim()] }, null, 2)}\n` : report.stdout);
        emitErr(report.stderr);
        return finish(0);
      }
      transcriptStatus = read.status;
    } else supplied = read;
  }

  const transcript = supplied?.transcript ?? "";
  const duration = knownDuration(found?.durationSeconds) ?? (wouldFetch ? knownDuration(watched?.durationSeconds ?? input.page?.durationSeconds) : undefined);
  const title = found?.title && found.title !== "" ? found.title : watched?.title ?? input.page?.title;
  const channelId = snapshot?.channel.id ?? watched?.channelId ?? input.page?.channelId;
  const priors = channelId !== undefined && videoId !== undefined ? readPriors(channelId, videoId) : undefined;
  const result = buildVideoTeardown({
    ...(videoId !== undefined ? { videoId } : {}),
    ...(title !== undefined && title !== "" ? { title } : {}),
    ...(channelId !== undefined ? { channelId } : {}),
    ...(duration !== undefined ? { durationSeconds: duration } : {}),
    transcript,
    ...(supplied?.segments !== undefined ? { segments: supplied.segments } : {}),
    ...(beats !== undefined ? { beats } : {}),
    ...(priors !== undefined ? { priors } : {}),
  });
  const visual = await visualForVideo({
    input,
    emitErr,
    videoId,
    title,
    channelId,
    duration,
    beats,
    priors,
    pageRead,
    watched,
  });
  if (transcriptStatus !== undefined) {
    const report = statusReport(transcriptStatus);
    emitErr(report.stderr);
    const sentence = report.stdout.trim();
    if (channelId !== undefined && videoId !== undefined && Object.keys(visual.numbers).length > 0) {
      const path = writeNumbers(channelId, videoId, title, visual.numbers);
      emitErr(`Video teardown: ${path}\n`);
    }
    built = { quotes: [], notMeasured: [sentence], visual };
    emitOut(input.json ? `${JSON.stringify(built, null, 2)}\n` : `${report.stdout}${renderVisualMarkdown(visual)}`);
    return finish(0);
  }
  const numbers = { ...videoTeardownNumbers(result), ...visual.numbers };
  if (channelId !== undefined && videoId !== undefined && Object.keys(numbers).length > 0) {
    const path = writeNumbers(channelId, videoId, title, numbers);
    emitErr(`Video teardown: ${path}\n`);
  }
  const body = { ...result, visual };
  built = body;
  emitOut(input.json ? `${JSON.stringify(body, null, 2)}\n` : `${renderVideoMarkdown(result)}${renderVisualMarkdown(visual)}`);
  return finish(0);
}

function visualBeats(beats: readonly VideoTeardownBeatInput[] | undefined): { name: string; startSeconds: number | null }[] | undefined {
  if (beats === undefined) return undefined;
  return beats.map((beat) => ({
    name: beat.name,
    startSeconds: typeof beat.startSeconds === "number" && Number.isFinite(beat.startSeconds) ? beat.startSeconds : null,
  }));
}

async function visualForVideo(args: {
  input: VideoRunInput;
  emitErr: (text: string) => void;
  videoId: string | undefined;
  title: string | undefined;
  channelId: string | undefined;
  duration: number | undefined;
  beats: VideoTeardownBeatInput[] | undefined;
  priors: VideoTeardownPrior[] | undefined;
  pageRead: boolean;
  watched: WatchPage | undefined;
}): Promise<VisualStyle> {
  const { input, emitErr, videoId, title, channelId, duration, beats, priors, pageRead, watched } = args;
  const base = {
    ...(videoId !== undefined ? { videoId } : {}),
    ...(title !== undefined && title !== "" ? { title } : {}),
    ...(channelId !== undefined ? { channelId } : {}),
    ...(duration !== undefined ? { durationSeconds: duration } : {}),
    ...(beats !== undefined ? { beats: visualBeats(beats) } : {}),
    ...(input.visualLabels !== undefined ? { labels: input.visualLabels } : {}),
    ...(priors !== undefined ? { priors } : {}),
  };
  if (videoId === undefined || input.confirm) return buildVisualStyle(base);
  const images = videoImages(input, videoId);
  if (!images) return buildVisualStyle(base);
  const known = pageRead
    ? {
        id: videoId,
        pageRead: true as const,
        ...(watched?.storyboardSpec ? { storyboardSpec: watched.storyboardSpec } : {}),
        ...(watched?.playability ? { playability: watched.playability } : {}),
        ...(watched?.playabilityReason ? { playabilityReason: watched.playabilityReason } : {}),
      }
    : { id: videoId };
  try {
    const read = await readVisualStoryboards({
      videos: [known],
      ...(pageRead ? {} : { pages: paced(input.fetcher ?? livePages()) }),
      images,
      now: input.now ?? Date.now(),
      cache: input.cache !== false,
      onProgress: (done, total) => emitErr(`Read preview frames ${done} of ${total}\n`),
    });
    if (read.refused) emitErr("YouTube stopped answering. Nothing was retried.\n");
    return visualStyleFromRead(read.results[0], base);
  } catch (error) {
    if (!(error instanceof Refused)) throw error;
    emitErr(`YouTube stopped answering (${error.message}). Nothing was retried.\n`);
    return visualStyleFromRead({ blocked: "refused" }, base);
  }
}

function videoImages(input: VideoRunInput, videoId: string | undefined): ImageFetcher | null {
  if (videoId === undefined || input.imageFetcher === null) return null;
  return input.imageFetcher ?? defaultImageFetcher;
}
