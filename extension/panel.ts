/**
 * Side panel. One channel, one run. The numbers are the engine's.
 * See full report is the HTML this panel already built. It does not call the CLI.
 */
import { UPLOAD_HISTORY_UNREAD } from "../src/ingest/upload-note.ts";
import { API_KEY_STORAGE_KEY, readApiKey, readMyChannel, SAVED_REPORT_KEY } from "./api-key.ts";
import { runExtensionCompare, type ExtensionCompareInput, type ExtensionCompareResult } from "./compare.ts";
import { runExtensionVideo, type ExtensionVideoInput, type ExtensionVideoResult } from "./video.ts";
import { applyPanelText, compareSummary, videoSummary, PANEL_LANG_KEY, panelText, pickPanelLang, type PanelLang } from "./panel-i18n.ts";
import { activeTabUrl, extensionApi, onActiveTabChange, openOptionsPage, type ExtensionApi } from "./browser.ts";
import { extractChannelRef, extractVideoId, panelChannelRefs, panelInputError } from "./channel-ref.ts";
import { panelFetchOptions } from "./check-options.ts";
import { reportFileBase } from "./report-name.ts";
import { reportMarkdown } from "./report-markdown.ts";
import { readChannelAvatar } from "./channel-avatar.ts";
import { withDownloadMenu } from "./full-report.ts";
import { REPORT_HTML, REPORT_PAGE, REPORT_READY } from "./report-frame-core.ts";
import { runGuard } from "./run-guard.ts";
import { runExtensionBreakdown } from "./run.ts";
import { cacheWriter, clearExtensionData, fillCacheMap, installMemoryCache } from "./storage-cache.ts";
import { addRecent, readRecent, RECENT_KEY, removeRecent, reportIdentity, writeRecent, type RecentReport } from "./recent-reports.ts";
import { TRANSCRIPT_NOTE } from "./transcript-tab.ts";

export { TRANSCRIPT_NOTE };

interface SavedReport {
  html: string;
  markdown: string;
  json: string;
  channel: string;
  /** The one-line done summary, including the video count and the minutes. */
  summary?: string;
  /** The progress log. Empty when a saved report has none, so Show details stays hidden. */
  log?: string;
  /** Long-form videos and minutes, so the done line can be written in either language. */
  videos?: number;
  minutes?: number;
  /** Set on a channel compare: how many channels the page puts side by side. */
  compared?: number;
  /** Set on a video teardown: the video id. */
  video?: string;
  /** The channel's profile picture address, read from its public channel page. */
  avatar?: string;
}

/** What the panel calls to compare channels. Tests pass a stand-in. */
export interface PanelDeps {
  compare?: (input: ExtensionCompareInput) => Promise<ExtensionCompareResult>;
  video?: (input: ExtensionVideoInput) => Promise<ExtensionVideoResult>;
  /** The channel's profile picture for the channel card. Tests pass a stand-in. */
  avatar?: (ref: string) => Promise<string | undefined>;
}

/** The one-line done summary in the panel language. */
export function doneSummary(lang: PanelLang, channel: string, videos: number | undefined, minutes: number): string {
  const count = videos === undefined ? "" : ` · ${videos} ${lang === "vi" ? "video" : "videos"}`;
  return `✓ ${channel}${count} · ${minutes} ${lang === "vi" ? "phút" : "min"}`;
}

/**
 * The .md file: the report as shown, in the panel's language. A video report's Markdown is already written
 * in that language. A report saved before this version has no language parts and keeps its Markdown.
 */
export function markdownOf(report: { html: string; markdown: string; video?: string; compared?: number }, lang: "en" | "vi"): string {
  if (report.video !== undefined) return report.markdown;
  const single = report.compared !== undefined;
  if (!single && !report.html.includes(`<div class="${lang}" lang="${lang}">`)) return report.markdown;
  return reportMarkdown(report.html, lang);
}

/** In the side panel the panel's own EN / VI buttons choose the language, so the report's switch is hidden. */
export function inPanel(html: string): string {
  const style = "<style>.lang-switch{visibility:hidden !important}</style>";
  return html.includes("</head>") ? html.replace("</head>", `${style}</head>`) : html;
}

/** Swap the report's own language control. Does not read YouTube again. */
export function htmlWithLang(html: string, lang: "en" | "vi"): string {
  const cleared = html.replace('id="lang-en" checked', 'id="lang-en"').replace('id="lang-vi" checked', 'id="lang-vi"');
  const id = lang === "en" ? "lang-en" : "lang-vi";
  return cleared.replace(`id="${id}"`, `id="${id}" checked`);
}

function isSaved(value: unknown): value is SavedReport {
  if (!value || typeof value !== "object") return false;
  const row = value as SavedReport;
  return typeof row.html === "string" && typeof row.markdown === "string" && typeof row.json === "string";
}

const STEPS = ["channel", "history", "captions", "frames"] as const;
type StepId = (typeof STEPS)[number];

export interface PanelStep {
  id: StepId;
  label: string;
  done?: number;
  total?: number;
}

/** The calm step name for one engine progress line. Unknown lines stay in the details log. */
export function panelStep(line: string, lang: PanelLang = "en"): PanelStep | undefined {
  const text = line.trim();
  const transcript = /^Read transcript (\d+) of (\d+)/.exec(text);
  if (transcript) {
    const done = Number(transcript[1]);
    const total = Number(transcript[2]);
    return { id: "captions", label: `${panelText(lang, "readingCaptions")} · ${done} ${panelText(lang, "of")} ${total}`, done, total };
  }
  const frames = /^Read preview frames (\d+) of (\d+)/.exec(text);
  if (frames) {
    const done = Number(frames[1]);
    const total = Number(frames[2]);
    return { id: "frames", label: `${panelText(lang, "readingFrames")} · ${done} ${panelText(lang, "of")} ${total}`, done, total };
  }
  // A compare reads one channel after another. It takes the bar's wide middle slice, so each new channel moves the label and the bar on.
  const channel = /^Reading channel (\d+) of (\d+): (.+)$/.exec(text);
  if (channel) {
    const at = Number(channel[1]);
    const total = Number(channel[2]);
    return { id: "captions", label: `${panelText(lang, "readingChannel")} ${channel[3]} · ${at} ${panelText(lang, "of")} ${total}`, done: at - 1, total };
  }
  const videos = /^Read video (\d+) of (\d+)/.exec(text);
  if (videos) {
    // Video pages are read after the upload history, so they share its slice of the bar.
    const done = Number(videos[1]);
    const total = Number(videos[2]);
    return { id: "history", label: `${panelText(lang, "readingVideos")} · ${done} ${panelText(lang, "of")} ${total}`, done, total };
  }
  if (text.startsWith("Reading the upload history")) return { id: "history", label: panelText(lang, "readingHistory") };
  const mine = /^Also reading your channel (.+)\.$/.exec(text);
  if (mine) return { id: "history", label: `${panelText(lang, "readingMine")} · ${mine[1]}` };
  return undefined;
}

const STEP_INDEX: Record<StepId, number> = { channel: 0, history: 1, captions: 2, frames: 3 };
/** Each step owns a slice of one bar, so a later step cannot start the bar over. */
const STEP_SPAN: Record<StepId, [number, number]> = {
  channel: [8, 24],
  history: [24, 40],
  captions: [40, 88],
  frames: [88, 100],
};

export interface ProgressMark {
  index: number;
  pct: number;
}

/** Move the bar forward. A step that has already passed does not pull the label or the bar back. */
export function advanceProgress(current: ProgressMark, step: PanelStep): ProgressMark | undefined {
  const index = STEP_INDEX[step.id];
  if (index < current.index) return undefined;
  const [start, end] = STEP_SPAN[step.id];
  let pct = start;
  if (step.done !== undefined && step.total && step.total > 0) {
    const frac = Math.min(1, step.done / step.total);
    pct = Math.round(start + (end - start) * frac);
  }
  return { index, pct: Math.max(current.pct, Math.min(100, pct)) };
}

/**
 * Put the report in the frame after the frame is on screen.
 * Chrome keeps the document in the DOM and paints nothing when the frame loads while it is display:none.
 * The frame loads report.html, the sandbox page that may run the report's script, and the panel
 * sends it the HTML when that page says it is ready.
 */
let reportPaint = 0;
const frameReports = new WeakMap<object, string>();
const tabReports = new WeakMap<object, string>();

export function cancelReportPaint(): void {
  reportPaint += 1;
}

/** The report HTML the frame shows, or is about to receive. */
export function reportInFrame(frame: HTMLIFrameElement): string | undefined {
  return frameReports.get(frame);
}

export function assignReportFrame(frame: HTMLIFrameElement, html: string): void {
  const ticket = ++reportPaint;
  const wasHidden = frame.hidden;
  frame.hidden = false;
  const write = (): void => {
    if (ticket !== reportPaint) return;
    frame.hidden = false;
    void frame.offsetWidth;
    frameReports.set(frame, html);
    // A new query string reloads the page, so a second report replaces the first.
    frame.src = `${REPORT_PAGE}?r=${ticket}`;
  };
  const view = frame.ownerDocument?.defaultView;
  if (wasHidden && view?.requestAnimationFrame) view.requestAnimationFrame(() => view.requestAnimationFrame(write));
  else write();
}

export function clearReportFrame(frame: HTMLIFrameElement): void {
  frameReports.delete(frame);
  frame.src = "about:blank";
}

/** Open the report in its own tab, on the same sandbox page, so its buttons work there too. */
export function openReportTab(html: string, open: (url: string) => Window | null = (url) => window.open(url)): void {
  const win = open(REPORT_PAGE);
  if (win) tabReports.set(win, html);
}

/** Answer report.html's ready message from the panel's frame or from a full-report tab. */
export function answerReportReady(frame: HTMLIFrameElement, source: unknown): boolean {
  if (!source || typeof source !== "object") return false;
  let html: string | undefined;
  if (source === frame.contentWindow) html = frameReports.get(frame);
  else {
    html = tabReports.get(source);
    tabReports.delete(source);
  }
  if (html === undefined) return false;
  (source as Window).postMessage({ type: REPORT_HTML, html }, "*");
  return true;
}

export const VERIFICATION_RUN = "YouTube asked for a quick verification. Open YouTube in a tab and try again.";
export const CONNECTION_RUN = "YouTube didn't answer. Check your connection and try again.";

/** Verification and network failures become one sentence. A sentence the engine already wrote stays. */
export function plainRunError(raw: string, lang: PanelLang = "en"): string {
  const text = raw.trim();
  if (/consent or verification|asked for a (quick )?verification/i.test(text)) return lang === "en" ? VERIFICATION_RUN : panelText(lang, "verification");
  if (/failed to fetch|fetch failed|econnreset|etimedout|network/i.test(text)) return lang === "en" ? CONNECTION_RUN : panelText(lang, "connection");
  return text.split("\n").find((item) => item.trim())?.trim() ?? "";
}

export const PARTIAL_BANNER = "Only the 15 newest videos could be read. YouTube didn't return the full list.";

/** The report still carries the uploads-list note. The panel uses the same sentence the reader writes. */
export function reportWasPartial(html: string): boolean {
  return html.includes(UPLOAD_HISTORY_UNREAD);
}

/** Open the full report in a tab and print it. The side panel is too narrow for a PDF page. */
export function printReport(html: string): void {
  const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  const win = window.open(url);
  if (!win) {
    URL.revokeObjectURL(url);
    return;
  }
  let started = false;
  const start = (): void => {
    if (started) return;
    started = true;
    try {
      win.focus();
      win.print();
    } catch {
      // The tab still shows the printable report if the browser blocks print from the opener.
    }
    URL.revokeObjectURL(url);
  };
  win.addEventListener("load", start);
  window.setTimeout(start, 400);
}

function download(filename: string, body: string, type: string): void {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function bootPanel(doc: Document, api: ExtensionApi = extensionApi(), deps: PanelDeps = {}): void {
  const compare = deps.compare ?? runExtensionCompare;
  const video = deps.video ?? runExtensionVideo;
  const avatar = deps.avatar ?? ((ref: string) => readChannelAvatar(ref, panelFetchOptions().fetcher));
  let pageVideo: string | null = null;
  const input = doc.querySelector<HTMLInputElement>("#channel");
  const progress = doc.querySelector<HTMLElement>("#progress");
  const status = doc.querySelector("#status");
  const actions = doc.querySelector<HTMLElement>("#actions");
  const frame = doc.querySelector<HTMLIFrameElement>("#report");
  const runButton = doc.querySelector<HTMLButtonElement>("#run");
  if (!input || !progress || !status || !actions || !frame || !runButton) return;

  // The report runs in a sandboxed frame, which cannot always write the clipboard.
  // The panel copies the text and answers the frame.
  doc.defaultView?.addEventListener("message", (event: MessageEvent) => {
    const data = event.data as { type?: unknown; id?: unknown; text?: unknown } | null;
    if (data && data.type === REPORT_READY) {
      answerReportReady(frame, event.source);
      return;
    }
    if (!data || data.type !== "unbox-report-copy" || typeof data.id !== "string" || typeof data.text !== "string") return;
    if (event.source !== frame.contentWindow) return;
    const reply = (ok: boolean): void => {
      frame.contentWindow?.postMessage({ type: "unbox-report-copy-result", id: data.id, ok }, "*");
    };
    const text = data.text;
    const fallback = (): boolean => {
      const area = doc.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.left = "-9999px";
      doc.body.appendChild(area);
      area.focus();
      area.select();
      let ok = false;
      try {
        ok = doc.execCommand("copy");
      } catch {
        ok = false;
      }
      area.remove();
      return ok;
    };
    const clipboard = doc.defaultView?.navigator.clipboard;
    if (clipboard?.writeText) {
      void clipboard.writeText(text).then(
        () => reply(true),
        () => reply(fallback()),
      );
      return;
    }
    reply(fallback());
  });

  const guard = runGuard();
  const store = new Map<string, string>();
  const writer = cacheWriter(() => api);
  let saved: SavedReport | undefined;
  let recent: RecentReport[] = [];
  let hasKey = false;
  // The panel follows a saved choice, then the browser language. The report opens in the same language.
  let lang: PanelLang = pickPanelLang(undefined, typeof navigator === "undefined" ? undefined : navigator.language);
  applyPanelText(doc, lang);
  let active: (() => boolean) | undefined;

  const pressLang = (next: "en" | "vi"): void => {
    doc.querySelector("#lang-en-btn")?.setAttribute("aria-pressed", next === "en" ? "true" : "false");
    doc.querySelector("#lang-vi-btn")?.setAttribute("aria-pressed", next === "vi" ? "true" : "false");
  };
  pressLang(lang);
  const setLang = (next: PanelLang, remember: boolean): void => {
    lang = next;
    pressLang(next);
    applyPanelText(doc, next);
    const button = doc.querySelector("#details");
    if (button) button.textContent = panelText(next, button.getAttribute("aria-expanded") === "true" ? "hideDetails" : "showDetails");
    if (remember) void api.storage.local.set({ [PANEL_LANG_KEY]: next });
    if (saved) assignReportFrame(frame, inPanel(htmlWithLang(saved.html, next)));
    const summary = doc.querySelector("#summary");
    if (summary && saved && doc.body?.getAttribute?.("data-state") === "done") summary.textContent = summaryOf(saved);
    // A run in progress keeps its step, in the new language.
    const step = doc.querySelector("#step");
    if (step && doc.body?.getAttribute?.("data-state") === "running") step.textContent = panelStep(lastLine, next)?.label ?? panelText(next, "readingChannel");
    renderRecent();
  };
  const summaryOf = (report: SavedReport): string =>
    report.compared !== undefined
      ? compareSummary(lang, report.compared)
      : report.video !== undefined
        ? videoSummary(lang, report.video)
        : report.minutes === undefined ? (report.summary ?? `✓ ${report.channel}`) : doneSummary(lang, report.channel, report.videos, report.minutes);
  let lastLine = "";
  /** The channel card: name, and the profile picture once it is known. The name is set as text: it is typed or saved text. */
  const setCard = (name: string | undefined, picture?: string): void => {
    const card = doc.querySelector<HTMLElement>("#who");
    const img = doc.querySelector<HTMLImageElement>("#who-img");
    const label = doc.querySelector<HTMLElement>("#who-name");
    if (!card || !img || !label) return;
    card.hidden = !name;
    label.textContent = name ?? "";
    img.hidden = !picture;
    if (picture) img.src = picture;
    else img.removeAttribute?.("src");
  };
  const show = (report: SavedReport, next: PanelLang = lang): void => {
    saved = report;
    setCard(report.compared === undefined && report.video === undefined ? report.channel : undefined, report.avatar);
    lang = next;
    pressLang(next);
    actions.hidden = false;
    // A compare page has no JSON to download. A breakdown and a video report have one.
    const json = doc.querySelector<HTMLElement>("#json");
    if (json) json.hidden = report.json === "";
    assignReportFrame(frame, inPanel(htmlWithLang(report.html, lang)));
  };

  const fillFromPage = (): void => {
    void activeTabUrl(api).then((url) => {
      // On a watch page the panel also offers that one video.
      pageVideo = url ? extractVideoId(url) : null;
      const videoButton = doc.querySelector<HTMLElement>("#video-run");
      if (videoButton) videoButton.hidden = pageVideo === null;
      if (input.value.trim() && input.dataset.filled !== "page") return;
      const ref = url ? extractChannelRef(url) : null;
      if (!ref) return;
      input.value = ref;
      input.dataset.filled = "page";
      const filled = doc.querySelector<HTMLElement>("#filled");
      if (filled) filled.hidden = false;
    });
  };

  void api.storage.local.get(null).then((all) => {
    fillCacheMap(store, all);
    installMemoryCache(store, writer.persist);
    if (all[PANEL_LANG_KEY] === "en" || all[PANEL_LANG_KEY] === "vi") setLang(all[PANEL_LANG_KEY], false);
    hasKey = Boolean(readApiKey(all));
    recent = readRecent(all);
    // A report saved by an older version joins the list once, so it is not lost on update.
    if (recent.length > 0 && !Array.isArray(all[RECENT_KEY])) void writeRecent(api, recent).then((kept) => (recent = kept));
    renderRecent();
    // The last report opens again only while it is still in the list: a removed report stays removed.
    const last = all[SAVED_REPORT_KEY];
    if (isSaved(last) && recent.some((row) => row.channelId === reportIdentity(last.json, last.channel).channelId)) openSaved(last);
  });
  fillFromPage();
  onActiveTabChange(fillFromPage, api);

  /** Show a finished report in the done state. Reads nothing from YouTube. */
  const openSaved = (report: SavedReport): void => {
    input.value = report.channel;
    progress.textContent = report.log ?? "";
    setState("done");
    const summary = doc.querySelector("#summary");
    if (summary) summary.textContent = summaryOf(report);
    showEl("done-line", true);
    showEl("details", Boolean(report.log?.trim()));
    showEl("partial", reportWasPartial(report.html));
    // A saved key already reads the whole history, so the banner does not send the creator back to Options.
    showEl("add-key", !hasKey);
    show(report);
  };

  /** The Recent list, shown in the idle state only. Built with textContent: titles are other people's text. */
  const renderRecent = (): void => {
    const list = doc.querySelector<HTMLElement>("#recent-list");
    showEl("recent", recent.length > 0 && doc.body?.getAttribute?.("data-state") === "idle");
    if (!list || typeof doc.createElement !== "function") return;
    list.replaceChildren();
    for (const row of recent) {
      const item = doc.createElement("li");
      const open = doc.createElement("button");
      open.type = "button";
      open.className = "lk recent-open";
      const date = row.savedAt > 0 ? new Date(row.savedAt).toLocaleDateString(lang === "vi" ? "vi-VN" : "en-US") : "";
      open.textContent = date ? `${row.title} · ${date}` : row.title;
      open.addEventListener("click", () => openSaved(row));
      const remove = doc.createElement("button");
      remove.type = "button";
      remove.className = "text-btn recent-remove";
      remove.textContent = panelText(lang, "removeRecent");
      remove.setAttribute("aria-label", `${panelText(lang, "removeRecent")} ${row.title}`);
      remove.addEventListener("click", () => {
        recent = removeRecent(recent, row.channelId);
        renderRecent();
        void writeRecent(api, recent);
      });
      item.append(open, remove);
      list.append(item);
    }
  };
  input.addEventListener("input", () => {
    delete input.dataset.filled;
    const filled = doc.querySelector<HTMLElement>("#filled");
    if (filled) filled.hidden = true;
  });
  doc.querySelector("#why")?.addEventListener("click", () => {
    const text = doc.querySelector<HTMLElement>("#why-text");
    if (text) text.hidden = !text.hidden;
  });

  const setStatus = (message: string, kind: "error" | "note"): void => {
    status.className = kind === "error" ? "error" : "";
    status.textContent = message;
  };
  const showEl = (id: string, on: boolean): void => {
    const el = doc.querySelector<HTMLElement>(`#${id}`);
    if (el) el.hidden = !on;
  };
  const setState = (state: "idle" | "running" | "done" | "error"): void => {
    doc.body?.setAttribute("data-state", state);
    showEl("running", state === "running");
    showEl("cancel", state === "running");
    const log = (progress.textContent ?? "").trim();
    showEl("details", state === "running" || ((state === "done" || state === "error") && log.length > 0));
    showEl("try-again", state === "error");
    showEl("done-line", state === "done");
    showEl("recent", state === "idle" && recent.length > 0);
    if (state !== "done") showEl("partial", false);
    if (state === "idle") setCard(undefined);
    if (state === "idle" || state === "running") {
      showEl("actions", false);
      frame.hidden = true;
    }
  };
  let mark: ProgressMark = { index: -1, pct: 0 };
  const paintStep = (step: PanelStep | undefined): void => {
    if (!step) return;
    const next = advanceProgress(mark, step);
    if (!next) return;
    mark = next;
    const label = doc.querySelector("#step");
    if (label) label.textContent = step.label;
    doc.querySelectorAll?.("#steps li").forEach((item) => {
      const id = item.getAttribute("data-step");
      const index = STEPS.indexOf(id as StepId);
      item.setAttribute("data-on", index < next.index ? "done" : index === next.index ? "now" : "");
    });
    const meter = doc.querySelector("#meter");
    const bar = doc.querySelector<HTMLElement>("#bar");
    if (bar) bar.style.width = `${next.pct}%`;
    meter?.setAttribute("aria-valuenow", String(next.pct));
  };
  let detailsOpen = false;
  const setDetails = (open: boolean): void => {
    if (open && !(progress.textContent ?? "").trim()) open = false;
    detailsOpen = open;
    progress.hidden = !open;
    const button = doc.querySelector("#details");
    button?.setAttribute("aria-expanded", open ? "true" : "false");
    if (button) button.textContent = panelText(lang, open ? "hideDetails" : "showDetails");
  };

  doc.querySelector("#lang-en-btn")?.addEventListener("click", () => setLang("en", true));
  doc.querySelector("#lang-vi-btn")?.addEventListener("click", () => setLang("vi", true));
  doc.querySelector("#open")?.addEventListener("click", () => {
    if (!saved) return;
    openReportTab(withDownloadMenu({ html: htmlWithLang(saved.html, lang), markdown: markdownOf(saved, lang), json: saved.json, name: reportFileBase(saved) }));
  });
  doc.querySelector("#md")?.addEventListener("click", () => {
    if (saved) download(`${reportFileBase(saved)}.md`, markdownOf(saved, lang), "text/markdown");
  });
  doc.querySelector("#json")?.addEventListener("click", () => {
    if (saved) download(`${reportFileBase(saved)}.json`, saved.json, "application/json");
  });
  doc.querySelector("#pdf")?.addEventListener("click", () => {
    if (!saved) return;
    printReport(htmlWithLang(saved.html, lang));
  });
  doc.querySelector("#html")?.addEventListener("click", () => {
    if (saved) download(`${reportFileBase(saved)}.html`, htmlWithLang(saved.html, lang), "text/html");
  });
  const doClear = (): void => {
    cancelReportPaint();
    guard.invalidate();
    void clearExtensionData(api, store, writer.settled).then(() => {
      installMemoryCache(store, writer.persist);
      saved = undefined;
      recent = [];
      renderRecent();
      frame.hidden = true;
      clearReportFrame(frame);
      actions.hidden = true;
      progress.textContent = "";
      setDetails(false);
      setState("idle");
      setStatus(panelText(lang, "cleared"), "note");
      if (!active?.()) runButton.disabled = false;
    });
  };
  doc.querySelector("#clear")?.addEventListener("click", () => {
    const ask = doc.querySelector<HTMLElement>("#clear-confirm");
    if (ask) ask.hidden = false;
    else doClear();
  });
  doc.querySelector("#clear-yes")?.addEventListener("click", () => {
    const ask = doc.querySelector<HTMLElement>("#clear-confirm");
    if (ask) ask.hidden = true;
    doClear();
  });
  doc.querySelector("#clear-no")?.addEventListener("click", () => {
    const ask = doc.querySelector<HTMLElement>("#clear-confirm");
    if (ask) ask.hidden = true;
  });
  doc.querySelector("#details")?.addEventListener("click", () => setDetails(!detailsOpen));
  let lastRun: "breakdown" | "compare" | "video" = "breakdown";
  const again = (): void => {
    if (lastRun === "video") {
      doc.querySelector("#video-run")?.dispatchEvent(new Event("click"));
      return;
    }
    doc.querySelector(lastRun === "compare" ? "#compare-form" : "#ask")?.dispatchEvent(new Event("submit", { cancelable: true }));
  };
  doc.querySelector("#try-again")?.addEventListener("click", again);
  doc.querySelector("#retry")?.addEventListener("click", again);
  // A saved API key reads the whole upload history, so the partial banner links to the key page.
  doc.querySelector("#add-key")?.addEventListener("click", () => {
    void openOptionsPage(api);
  });
  doc.querySelector("#new")?.addEventListener("click", () => {
    cancelReportPaint();
    guard.invalidate();
    active = undefined;
    runButton.disabled = false;
    clearReportFrame(frame);
    setDetails(false);
    setState("idle");
    setStatus("", "note");
  });
  doc.querySelector("#cancel")?.addEventListener("click", () => {
    cancelReportPaint();
    guard.invalidate();
    active = undefined;
    runButton.disabled = false;
    setState("idle");
    setStatus(panelText(lang, "cancelled"), "note");
  });

  doc.querySelector("#ask")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const channel = input.value.trim();
    if (!channel) {
      setStatus(panelText(lang, "needChannel"), "note");
      return;
    }
    const named = panelInputError(channel);
    if (named) {
      setStatus(named, "error");
      return;
    }
    lastRun = "breakdown";
    const current = guard.start();
    active = current;
    const started = Date.now();
    runButton.disabled = true;
    progress.textContent = "";
    mark = { index: -1, pct: 0 };
    setDetails(false);
    setStatus("", "note");
    setState("running");
    paintStep({ id: "channel", label: panelText(lang, "readingChannel") });
    // The picture is read beside the run and never holds it up.
    setCard(channel);
    let picture: string | undefined;
    void avatar(channel).then((url) => {
      if (!current() || !url) return;
      picture = url;
      setCard(channel, url);
    });
    const lines: string[] = [];
    void api.storage.local.get(null).then(async (all) => {
      fillCacheMap(store, all);
      installMemoryCache(store, writer.persist);
      const result = await runExtensionBreakdown({
        refs: panelChannelRefs(channel),
        ...panelFetchOptions(),
        ...(readApiKey(all) ? { apiKey: readApiKey(all) } : {}),
        ...(readMyChannel(all) ? { mine: readMyChannel(all) } : {}),
        lang: "en",
        cache: true,
        isCurrent: current,
        tabs: api,
        onProgress: (line) => {
          lines.push(line);
          progress.textContent = lines.join("");
          if (panelStep(line)) lastLine = line;
          paintStep(panelStep(line, lang));
        },
      });
      if (!current()) return;
      if (result.status !== 0 || !result.html || !result.json) {
        const raw = result.stderr || result.stdout;
        progress.textContent = raw;
        setState("error");
        setStatus(plainRunError(raw, lang), "error");
        return;
      }
      const videos = result.html.match(/· (\d+) long-form videos/);
      const minutes = Math.max(1, Math.round((Date.now() - started) / 60000));
      const videoCount = videos ? Number(videos[1]) : undefined;
      const summaryText = doneSummary("en", channel, videoCount, minutes);
      const report: SavedReport = {
        html: result.html,
        markdown: result.markdown ?? "",
        json: result.json,
        channel,
        summary: summaryText,
        ...(videoCount === undefined ? {} : { videos: videoCount }),
        minutes,
        log: lines.join(""),
        ...(picture ? { avatar: picture } : {}),
      };
      progress.textContent = report.log ?? "";
      const summary = doc.querySelector("#summary");
      setState("done");
      if (summary) summary.textContent = doneSummary(lang, channel, videoCount, minutes);
      showEl("partial", reportWasPartial(report.html));
      // A saved key already reads the whole history, so the banner does not send the creator back to Options.
      showEl("add-key", !readApiKey(all));
      show(report);
      await api.storage.local.set({ [SAVED_REPORT_KEY]: report });
      const listed = addRecent(recent, { ...report, ...reportIdentity(report.json, channel), savedAt: Date.now() });
      // When storage refuses even one entry, the list is kept in memory and the report stays on screen.
      recent = await writeRecent(api, listed).catch(() => listed);
      renderRecent();
    }).finally(() => {
      if (current()) runButton.disabled = false;
    });
  });

  doc.querySelector("#compare-open")?.addEventListener("click", () => showEl("compare-form", true));
  // Compare: the open report's channel and one to four more, read by the engine's channel command.
  doc.querySelector("#compare-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const base = saved && saved.compared === undefined ? saved.channel : input.value.trim();
    const typed = doc.querySelector<HTMLInputElement>("#compare-with")?.value ?? "";
    const others = typed.split(/[\s,]+/).map((ref) => ref.trim()).filter(Boolean);
    if (!base || others.length === 0 || others.length > 4) {
      setStatus(panelText(lang, "compareNeed"), "note");
      return;
    }
    const refs = [base, ...others];
    lastRun = "compare";
    runPage(panelText(lang, "comparing"), (current, onProgress, key) =>
      compare({ refs, lang, fetcher: panelFetchOptions().fetcher, history: true, cache: true, ...(key ? { apiKey: key } : {}), isCurrent: current, onProgress }),
      (result, log) => ({ html: result.html, markdown: result.markdown ?? "", json: "", channel: refs.join(", "), compared: refs.length, log }),
    );
  });

  doc.querySelector("#video-run")?.addEventListener("click", () => {
    const id = pageVideo;
    if (!id) return;
    lastRun = "video";
    runPage(panelText(lang, "readingVideo"), (current) =>
      video({ ref: id, lang, fetcher: panelFetchOptions().fetcher, imageFetcher: panelFetchOptions().imageFetcher, tabs: api, cache: true, isCurrent: current }),
      (result, log) => ({ html: result.html, markdown: result.markdown ?? "", json: result.json ?? "", channel: input.value.trim(), video: id, log }),
    );
  });

  /** A compare or a video run: the same running, error and done states as a breakdown. Not added to Recent. */
  const runPage = (
    label: string,
    start: (current: () => boolean, onProgress: (line: string) => void, key: string | undefined) => Promise<{ status: 0 | 2; stderr: string; html?: string; markdown?: string; json?: string }>,
    toReport: (result: { html: string; markdown?: string; json?: string }, log: string) => SavedReport,
  ): void => {
    const current = guard.start();
    active = current;
    runButton.disabled = true;
    progress.textContent = "";
    mark = { index: -1, pct: 0 };
    setDetails(false);
    setStatus("", "note");
    setState("running");
    paintStep({ id: "channel", label });
    const lines: string[] = [];
    void api.storage.local.get(null).then(async (all) => {
      fillCacheMap(store, all);
      installMemoryCache(store, writer.persist);
      const result = await start(current, (line) => {
        lines.push(line.endsWith("\n") ? line : `${line}\n`);
        progress.textContent = lines.join("");
      }, readApiKey(all));
      if (!current()) return;
      if (result.status !== 0 || !result.html) {
        progress.textContent = result.stderr;
        setState("error");
        setStatus(plainRunError(result.stderr, lang), "error");
        return;
      }
      const report = toReport({ html: result.html, ...(result.markdown !== undefined ? { markdown: result.markdown } : {}), ...(result.json !== undefined ? { json: result.json } : {}) }, lines.join("") || result.stderr);
      progress.textContent = report.log ?? "";
      setState("done");
      const summary = doc.querySelector("#summary");
      if (summary) summary.textContent = summaryOf(report);
      showEl("partial", false);
      showEl("compare-form", false);
      show(report);
    }).catch((error: unknown) => {
      // A thrown read is an error state too, never a panel stuck on "running".
      if (!current()) return;
      const raw = error instanceof Error ? error.message : String(error);
      progress.textContent = raw;
      setState("error");
      setStatus(plainRunError(raw, lang), "error");
    }).finally(() => {
      if (current()) runButton.disabled = false;
    });
  };
}

if (typeof document !== "undefined") bootPanel(document);
