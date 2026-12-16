// Copied from unslop-channel@53cd10c (src/ingest/transcripts.ts). Changes for Unbox are listed in NOTICE.
import type { ChannelSnapshot, TranscriptSegment, Video } from "../types.ts";
import { cacheGet, cachePut } from "./cache.ts";
import { findAll, Refused, type PageFetcher } from "./pages.ts";
import { fetchWatchPage, type WatchPage } from "./watch.ts";

/**
 * Where a video's transcript comes from, tried in this order:
 *  1. a file the user provided (attached before this module runs, always wins)
 *  2. this machine's cache from a run in the last 7 days
 *  3. the public caption track, when YouTube serves it to a plain request (now rare)
 *  4. the "Show transcript" panel of the public video page, read in the Chrome installed on
 *     this machine, started hidden with a temporary profile that is deleted afterwards.
 *     The user's own Chrome profile, tabs and accounts are never opened.
 * Nothing here signs in, forges a verification token, uses a proxy or downloads video or audio.
 * When every route fails the video is marked, and the report says the script check was not measured.
 *
 * Each line keeps the second it starts at. A transcript read from YouTube is kept in this machine's cache
 * for 7 days, with its times, so that a second run does not read the same pages again. The cache stays on
 * this machine and is never committed or sent anywhere; --no-cache turns it off.
 */

type Obj = Record<string, unknown>;
const obj = (x: unknown): Obj => (x && typeof x === "object" ? (x as Obj) : {});
/** One line of text, without sound tags such as [music] that captions add and a script does not have. */
const clean = (s: string) => s.replace(/\[[^\]\[]{1,24}\]/g, " ").replace(/\s+/g, " ").trim();

const seconds = (ms: number) => Math.round(ms) / 1000;
/**
 * Segments with text left after cleaning, in the order the source gives them (its time order).
 * A line whose time could not be read keeps its text, with a null start: the words were read even if the time was not.
 */
const keep = (segments: { startSeconds: number; text: string }[]): TranscriptSegment[] =>
  segments.map((s) => ({ startSeconds: Number.isFinite(s.startSeconds) ? s.startSeconds : null, text: clean(s.text) })).filter((s) => s.text);

/** The whole transcript as one text, for checks that read words and not times. */
export const segmentsToText = (segments: TranscriptSegment[]): string => segments.map((s) => s.text).join(" ");

/** Caption lines from YouTube's json3 caption format, one per caption event. */
export function parseJson3(body: string): TranscriptSegment[] {
  try {
    const events = obj(JSON.parse(body)).events;
    return keep(
      (Array.isArray(events) ? events : []).map((e) => ({
        startSeconds: seconds(Number(obj(e).tStartMs ?? NaN)),
        text: (Array.isArray(obj(e).segs) ? (obj(e).segs as unknown[]) : []).map((s) => String(obj(s).utf8 ?? "")).join(""),
      })),
    );
  } catch {
    return [];
  }
}

const STAMP = /^(\d+:\d\d(:\d\d)?|\d+ (second|minute|hour)s?(,? \d+ (second|minute|hour)s?)*)$/i;
const CLOCK = /^\d+:\d\d(:\d\d)?$/;
/** "1:02:03" or "2:05" in seconds. */
const clockSeconds = (stamp: string) => stamp.split(":").map(Number).reduce((total, n) => total * 60 + n, 0);

/** Every string under a node, in order. */
function strings(node: unknown, out: string[] = []): string[] {
  if (typeof node === "string") out.push(node);
  else if (Array.isArray(node)) for (const x of node) strings(x, out);
  else if (node && typeof node === "object") for (const [k, v] of Object.entries(node)) if (!/tracking|params|endpoint|command|accessib|a11y|label/i.test(k)) strings(v, out);
  return out;
}

/**
 * Transcript lines from the answer the page gets when a viewer opens "Show transcript".
 * Two shapes are known: the older transcriptSegmentRenderer, which gives startMs, and the newer panel whose
 * segments are transcriptSegmentViewModel. The newer one is read loosely (the start is the text shaped like
 * a clock, the spoken line is the longest text in a segment that is not a time stamp), so a renamed field does not break it.
 */
export function parseTranscriptPanel(json: unknown): TranscriptSegment[] {
  const older = findAll(json, "transcriptSegmentRenderer").map((seg) => {
    const snippet = obj(obj(seg).snippet);
    const stamp = String(obj(obj(seg).startTimeText).simpleText ?? "");
    return {
      startSeconds: obj(seg).startMs !== undefined ? seconds(Number(obj(seg).startMs)) : CLOCK.test(stamp) ? clockSeconds(stamp) : NaN,
      text: Array.isArray(snippet.runs) ? snippet.runs.map((r) => String(obj(r).text ?? "")).join("") : String(snippet.simpleText ?? ""),
    };
  });
  if (older.length) return keep(older);
  return keep(
    findAll(json, "transcriptSegmentViewModel").map((seg) => {
      const all = strings(seg).map(clean);
      const clock = all.find((t) => CLOCK.test(t));
      const direct = obj(seg).simpleText;
      // Field renamed: the spoken line is the longest text that is neither a time stamp nor a setting name.
      const text = typeof direct === "string" ? direct : (all.filter((t) => t && !STAMP.test(t) && !/^[A-Z0-9_]+$/.test(t)).sort((a, b) => b.length - a.length)[0] ?? "");
      return { startSeconds: clock ? clockSeconds(clock) : NaN, text };
    }),
  );
}

/** Too short to be a script: a music video's "[Music]", or a failed read. At least 20 words. */
export function isUsableSegments(segments: TranscriptSegment[] | undefined): segments is TranscriptSegment[] {
  return !!segments && segmentsToText(segments).split(/\s+/).length >= 20;
}
const usable = isUsableSegments;

/** The reader's cleaning, then the same 20-word check, for a plain transcript string. */
export function cleanTranscriptText(text: string): string {
  return clean(text);
}

/** Timed lines from a page's own transcript panel, cleaned the same way as the CLI reader. */
export function panelRowsToSegments(rows: readonly { stamp: string; text: string }[]): TranscriptSegment[] {
  return keep(rows.map((row) => ({ startSeconds: CLOCK.test(row.stamp) ? clockSeconds(row.stamp) : Number.NaN, text: row.text })));
}

export function isUsableTranscriptText(text: string): boolean {
  const cleaned = cleanTranscriptText(text);
  return cleaned.length > 0 && cleaned.split(/\s+/).length >= 20;
}

/** Segments after the reader's cleaning. A time that is not a number becomes null. */
export function cleanTranscriptSegments(segments: TranscriptSegment[]): TranscriptSegment[] {
  return keep(segments.map((segment) => ({ startSeconds: segment.startSeconds ?? Number.NaN, text: segment.text })));
}

/** A usable transcript already on the video: segments, or a plain string when the segments are not usable. */
export function usableFileTranscript(video: Video): { kind: "segments"; segments: TranscriptSegment[] } | { kind: "text"; text: string } | undefined {
  if (video.transcriptSegments) {
    const segments = cleanTranscriptSegments(video.transcriptSegments);
    if (isUsableSegments(segments)) return { kind: "segments", segments };
  }
  if (video.transcript && isUsableTranscriptText(video.transcript)) return { kind: "text", text: cleanTranscriptText(video.transcript) };
  return undefined;
}

export async function readCaptionTrack(fetcher: PageFetcher, page: WatchPage): Promise<TranscriptSegment[] | undefined> {
  const open = page.captionTracks.filter((t) => !t.needsToken && t.url);
  const track = open.find((t) => !t.auto) ?? open[0];
  if (!track?.url) return undefined;
  const res = await fetcher(`${track.url}&fmt=json3`);
  if (!res.ok) return undefined;
  const segments = parseJson3(await res.text());
  return segments.length ? segments : undefined;
}

export const NO_BUTTON = "the page has no transcript button";

export interface BrowserReader {
  /** The transcript lines with their start times, or undefined with a reason. */
  read(videoId: string): Promise<{ segments?: TranscriptSegment[]; reason?: string }>;
  close(): Promise<void>;
}

/** Runs inside the page: open the description if needed and press the page's own "Show transcript" button. */
/* c8 ignore start */
function pressShowTranscript(waitMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const started = Date.now();
    const tick = () => {
      const inSection = document.querySelector<HTMLElement>("ytd-video-description-transcript-section-renderer button");
      const byLabel = [...document.querySelectorAll<HTMLElement>("button, [role=button]")].find((b) => /show transcript/i.test(`${b.getAttribute("aria-label") ?? ""} ${b.textContent ?? ""}`));
      const button = inSection ?? byLabel;
      if (button) {
        button.click();
        resolve(true);
        return;
      }
      document.querySelector<HTMLElement>("ytd-text-inline-expander #expand, #description-inline-expander #expand")?.click();
      if (Date.now() - started > waitMs) resolve(false);
      else setTimeout(tick, 400);
    };
    tick();
  });
}
/** The panel on screen, as [time stamp, spoken line] pairs. */
function readPanel(): [string, string][] {
  const older = [...document.querySelectorAll("ytd-transcript-segment-renderer")].map((n): [string, string] => [
    (n.querySelector(".segment-timestamp")?.textContent ?? "").trim(),
    n.querySelector(".segment-text")?.textContent ?? "",
  ]);
  if (older.length) return older;
  // The newer panel: each segment shows a time, the same time in words, and the spoken line.
  const stamp = /^(\d+:\d\d(:\d\d)?|\d+ (second|minute|hour)s?(,? \d+ (second|minute|hour)s?)*)$/i;
  return [...document.querySelectorAll<HTMLElement>("transcript-segment-view-model")].map((n): [string, string] => {
    const lines = (n.innerText ?? n.textContent ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
    return [lines.find((l) => /^\d+:\d\d(:\d\d)?$/.test(l)) ?? "", lines.filter((l) => !stamp.test(l)).join(" ")];
  });
}
/* c8 ignore stop */

export interface BrowserOptions {
  /** Show the window instead of hiding it, to watch or to answer a check by hand. */
  show?: boolean;
  /** For tests: where the page of a video lives. */
  watchUrl?: (videoId: string) => string;
  /** For tests: how long to wait for the page's button and for its answer. */
  timeoutMs?: number;
}

/**
 * Start the Chrome installed on this machine with a fresh temporary profile.
 * Returns a reason instead when Chrome or the automation library is not there.
 */
export async function openBrowser(opts: BrowserOptions = {}): Promise<BrowserReader | { reason: string }> {
  let chromium: typeof import("playwright-core").chromium;
  try {
    ({ chromium } = await import("playwright-core"));
  } catch {
    return { reason: "the browser automation library could not be loaded" };
  }
  let browser: import("playwright-core").Browser;
  try {
    // launch() gives the browser a new temporary profile and removes it on close. channel "chrome" is the user's installed Chrome, never a download.
    browser = await chromium.launch({ channel: "chrome", headless: !opts.show });
  } catch {
    return { reason: "Google Chrome was not found on this machine" };
  }
  const context = await browser.newContext({ locale: "en-US", viewport: { width: 1280, height: 900 } });
  const watchUrl = opts.watchUrl ?? ((id: string) => `https://www.youtube.com/watch?v=${encodeURIComponent(id)}&hl=en`);
  return {
    async read(videoId) {
      const page = await context.newPage();
      try {
        // The page asks for the transcript itself once the button is pressed: get_panel on the current page, get_transcript on the older one.
        const wait = opts.timeoutMs ?? (opts.show ? 120_000 : 20_000);
        const answers: Promise<TranscriptSegment[]>[] = [];
        page.on("response", (r) => {
          if (/\/youtubei\/v1\/(get_transcript|get_panel)/.test(r.url()) && r.ok()) answers.push(r.json().then(parseTranscriptPanel, () => []));
        });
        await page.goto(watchUrl(videoId), { waitUntil: "domcontentloaded", timeout: 30_000 });
        if (/consent\.|\/sorry\//.test(page.url()) && !opts.show) return { reason: "YouTube showed a consent or verification page; run again with --show-browser to answer it" };
        const pressed = await page.evaluate(pressShowTranscript, opts.timeoutMs ?? 12_000);
        if (!pressed) return { reason: NO_BUTTON };
        // The panel on screen is the proof that the transcript arrived; the answer behind it is the fuller copy when it can be read.
        await page.waitForSelector("ytd-transcript-segment-renderer, transcript-segment-view-model", { timeout: wait, state: "attached" }).catch(() => undefined);
        const fromAnswers = (await Promise.all(answers)).sort((a, b) => b.length - a.length)[0] ?? [];
        const onScreen = keep((await page.evaluate(readPanel)).map(([stamp, text]) => ({ startSeconds: CLOCK.test(stamp) ? clockSeconds(stamp) : NaN, text })));
        const segments = segmentsToText(fromAnswers).length >= segmentsToText(onScreen).length ? fromAnswers : onScreen;
        return segments.length ? { segments } : { reason: "the transcript panel stayed empty" };
      } catch (err) {
        return { reason: err instanceof Error ? err.message.split("\n")[0]! : String(err) };
      } finally {
        await page.close().catch(() => undefined);
      }
    },
    close: () => browser.close().catch(() => undefined),
  };
}

/** n videos spread evenly over the list (newest first), so that old and new uploads are both compared. */
export function pickSpread<T>(items: T[], n: number): T[] {
  if (items.length <= n) return [...items];
  return Array.from({ length: n }, (_, i) => items[Math.round((i * (items.length - 1)) / (n - 1))]!);
}

/** Bump when the cached transcript changes shape, so that older entries (such as Unslop's plain text) are read again. */
const TRANSCRIPT_CACHE_VERSION = 1;
export const TRANSCRIPT_CACHE_DAYS = 7;
const DAY_MS = 86_400_000;

interface CachedTranscript {
  version: number;
  readAt: string;
  source: "captions" | "browser";
  segments: TranscriptSegment[];
}

/** A transcript this machine cached in the last 7 days, when the file is still usable. */
export function cachedBreakdownTranscript(id: string, now: number): TranscriptSegment[] | undefined {
  return cachedTranscript(id, now)?.segments;
}

function cachedTranscript(id: string, now: number): CachedTranscript | undefined {
  try {
    const raw = cacheGet("transcripts", id);
    if (!raw) return undefined;
    const c = JSON.parse(raw) as CachedTranscript;
    const age = now - Date.parse(c.readAt);
    if (c.version !== TRANSCRIPT_CACHE_VERSION || !(age >= 0 && age < TRANSCRIPT_CACHE_DAYS * DAY_MS)) return undefined;
    if (c.source !== "captions" && c.source !== "browser") return undefined;
    const ok = Array.isArray(c.segments) && c.segments.every((x) => x && typeof x.text === "string" && (x.startSeconds === null || typeof x.startSeconds === "number"));
    return ok && usable(c.segments) ? c : undefined;
  } catch {
    return undefined;
  }
}

export interface TranscriptOptions {
  sample: number;
  /** Reuse transcripts read in the last 7 days and keep new ones, on this machine only. */
  cache: boolean;
  /** For tests: the current time in milliseconds. */
  now?: number;
  /** Read the public caption track where YouTube still serves it. */
  direct: boolean;
  /** Fall back to the installed Chrome. */
  browser: boolean;
  show?: boolean;
  /** For tests. */
  openBrowser?: typeof openBrowser;
  onProgress?: (message: string) => void;
}

/**
 * Fill in transcripts for a sample of videos spread over the channel's history.
 * Videos that already carry a transcript (the user's files) are kept and count toward the sample.
 */
export async function attachFetchedTranscripts(snapshot: ChannelSnapshot, pages: PageFetcher, opts: TranscriptOptions): Promise<ChannelSnapshot> {
  const now = opts.now ?? Date.now();
  const videos = snapshot.videos.map((v) => ({ ...v }));
  const have = videos.filter((v) => v.transcript?.trim());
  for (const v of have) v.transcriptSource ??= "file";
  const wanted = pickSpread(videos.filter((v) => !v.transcript?.trim()), Math.max(0, opts.sample - have.length));
  const counts = { file: have.length, cache: 0, captions: 0, browser: 0, none: 0, failed: 0 };
  const attach = (v: Video, segments: TranscriptSegment[], source: "cache" | "captions" | "browser") => {
    v.transcriptSegments = segments;
    v.transcript = segmentsToText(segments);
    v.transcriptSource = source;
    counts[source]++;
    if (opts.cache && source !== "cache") cachePut("transcripts", v.id, JSON.stringify({ version: TRANSCRIPT_CACHE_VERSION, readAt: new Date(now).toISOString(), source, segments } satisfies CachedTranscript));
  };
  const reasons = new Map<string, number>();
  const fail = (v: Video, reason: string) => {
    v.transcriptStatus = "could-not-fetch";
    counts.failed++;
    reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
  };
  const forBrowser: Video[] = [];
  let refused = false;
  // When the videos already read all keep their captions for browsers only, asking the rest one by one is wasted time.
  const known = videos.filter((v) => v.captions && v.captions !== "none");
  const direct = opts.direct && (known.length < 3 || known.some((v) => v.captions === "open"));
  for (const v of wanted) {
    const cached = opts.cache ? cachedTranscript(v.id, now) : undefined;
    if (cached) {
      attach(v, cached.segments, "cache");
      continue;
    }
    if (direct && !refused && v.captions !== "locked" && v.captions !== "none") {
      try {
        const page = await fetchWatchPage(pages, v.id);
        v.captions = !page || !page.captionTracks.length ? "none" : page.captionTracks.every((t) => t.needsToken) ? "locked" : "open";
        const segments = page && v.captions === "open" ? await readCaptionTrack(pages, page) : undefined;
        if (usable(segments)) {
          attach(v, segments, "captions");
          continue;
        }
      } catch (err) {
        if (!(err instanceof Refused)) throw err;
        refused = true;
      }
    }
    if (v.captions === "none") {
      v.transcriptStatus = "no-captions";
      counts.none++;
    } else forBrowser.push(v);
  }
  if (forBrowser.length && !opts.browser) for (const v of forBrowser) fail(v, "YouTube serves these captions only to a browser, and the browser route is turned off");
  else if (forBrowser.length) {
    opts.onProgress?.("Opening Chrome (hidden, temporary profile) to read transcripts");
    const reader = await (opts.openBrowser ?? openBrowser)({ show: opts.show });
    if ("reason" in reader) for (const v of forBrowser) fail(v, reader.reason);
    else {
      try {
        let done = 0;
        let misses = 0;
        let next = 0;
        const worker = async () => {
          while (next < forBrowser.length) {
            const v = forBrowser[next++]!;
            // Three misses in a row with no success: stop asking, do not hammer.
            if (misses >= 3 && counts.browser === 0) {
              fail(v, "reading stopped after three failures in a row");
              continue;
            }
            const got = await reader.read(v.id);
            const segments = got.segments;
            if (usable(segments)) {
              attach(v, segments, "browser");
              misses = 0;
            } else if (got.reason === NO_BUTTON && v.captions !== "locked") {
              // A page that offers no transcript is a video without captions, not a failed read.
              v.transcriptStatus = "no-captions";
              counts.none++;
            } else {
              misses++;
              fail(v, got.reason ?? (got.segments?.length ? "the transcript is too short to be a script" : "no transcript came back"));
            }
            opts.onProgress?.(`Read transcript ${++done} of ${forBrowser.length}`);
          }
        };
        await Promise.all(Array.from({ length: Math.min(opts.show ? 1 : 3, forBrowser.length) }, worker));
      } finally {
        await reader.close();
      }
    }
  }
  const parts = [
    counts.file && `${counts.file} from your files`,
    counts.cache && `${counts.cache} from this machine's cache (read within the last ${TRANSCRIPT_CACHE_DAYS} days; run with --no-cache to read them again)`,
    counts.captions && `${counts.captions} from public caption tracks`,
    counts.browser && `${counts.browser} read from the video page in a hidden Chrome window`,
    counts.none && `${counts.none} have no captions`,
    counts.failed && `${counts.failed} could not be read (${[...reasons].map(([r, n]) => `${n}: ${r}`).join("; ")})`,
  ].filter(Boolean);
  const notes = [...(snapshot.notes ?? [])];
  if (parts.length) notes.push(`Transcripts for ${have.length + wanted.length} videos spread over the channel's history: ${parts.join(", ")}.${counts.failed ? " Bring those as files with --transcripts, or run again with --show-browser." : ""}`);
  return { ...snapshot, notes, videos };
}

export type SelectedTranscriptStatus = "no captions" | "could not fetch" | "unreadable" | "no narration";

export type BreakdownTranscriptRead =
  | { kind: "segments"; segments: TranscriptSegment[] }
  | { kind: "text"; text: string }
  | { kind: "status"; status: SelectedTranscriptStatus }
  | { kind: "refused"; message: string };

/** Shared across one breakdown walk: open Chrome once, and do not open it again when it is missing. */
export interface BreakdownBrowserSlot {
  reader?: BrowserReader;
  unavailable?: string;
}

function rememberTranscript(id: string, segments: TranscriptSegment[], source: "captions" | "browser", now: number, cache: boolean): void {
  if (!cache) return;
  cachePut("transcripts", id, JSON.stringify({ version: TRANSCRIPT_CACHE_VERSION, readAt: new Date(now).toISOString(), source, segments } satisfies CachedTranscript));
}

async function readTranscriptPanel(video: Video, opts: { now: number; cache: boolean; browser: BreakdownBrowserSlot; openBrowser?: typeof openBrowser }): Promise<BreakdownTranscriptRead> {
  if (opts.browser.unavailable) return { kind: "status", status: "could not fetch" };
  if (!opts.browser.reader) {
    const opened = await (opts.openBrowser ?? openBrowser)({});
    if ("reason" in opened) {
      opts.browser.unavailable = opened.reason;
      return { kind: "status", status: "could not fetch" };
    }
    opts.browser.reader = opened;
  }
  const got = await opts.browser.reader.read(video.id);
  const panelSegments = got.segments;
  const panelHasLines = !!panelSegments && panelSegments.length > 0;
  if (isUsableSegments(panelSegments)) {
    rememberTranscript(video.id, panelSegments, "browser", opts.now, opts.cache);
    return { kind: "segments", segments: panelSegments };
  }
  if (got.reason === NO_BUTTON) return { kind: "status", status: "no captions" };
  if (panelHasLines) return { kind: "status", status: "no narration" };
  return { kind: "status", status: "unreadable" };
}

/**
 * One selected video, in the reader's source order: a file on the video, the cache, a caption track, then the panel.
 * A watch-page refusal is returned. The caller stops the walk. This function does not sample and does not retry.
 */
export async function readBreakdownTranscript(
  video: Video,
  opts: { fetcher: PageFetcher; now: number; cache: boolean; browser: BreakdownBrowserSlot; openBrowser?: typeof openBrowser },
): Promise<BreakdownTranscriptRead> {
  const filed = usableFileTranscript(video);
  if (filed) return filed;
  if (opts.cache) {
    const cached = cachedTranscript(video.id, opts.now);
    if (cached) return { kind: "segments", segments: cached.segments };
  }
  try {
    if (video.captions === "none") return { kind: "status", status: "no captions" };
    if (video.captions !== "locked") {
      const page = await fetchWatchPage(opts.fetcher, video.id);
      const state = !page || page.captionTracks.length === 0 ? "none" : page.captionTracks.every((track) => track.needsToken) ? "locked" : "open";
      if (state === "none") return { kind: "status", status: "no captions" };
      if (state === "open" && page) {
        const segments = await readCaptionTrack(opts.fetcher, page);
        const captionHasLines = !!segments && segments.length > 0;
        if (isUsableSegments(segments)) {
          rememberTranscript(video.id, segments, "captions", opts.now, opts.cache);
          return { kind: "segments", segments };
        }
        if (captionHasLines) return { kind: "status", status: "no narration" };
      }
    }
    return await readTranscriptPanel(video, opts);
  } catch (err) {
    if (err instanceof Refused) return { kind: "refused", message: err.message };
    throw err;
  }
}
