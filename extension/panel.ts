/**
 * Side panel. One channel, one run. The numbers are the engine's.
 * See full report is the HTML this panel already built. It does not call the CLI.
 */
import { UPLOAD_HISTORY_UNREAD } from "../src/ingest/upload-note.ts";
import { API_KEY_STORAGE_KEY, readApiKey, SAVED_REPORT_KEY } from "./api-key.ts";
import { activeTabUrl, extensionApi, onActiveTabChange, type ExtensionApi } from "./browser.ts";
import { extractChannelRef, panelChannelRefs } from "./channel-ref.ts";
import { panelFetchOptions } from "./check-options.ts";
import { runGuard } from "./run-guard.ts";
import { runExtensionBreakdown } from "./run.ts";
import { cacheWriter, clearExtensionData, fillCacheMap, installMemoryCache } from "./storage-cache.ts";
import { TRANSCRIPT_NOTE } from "./transcript-tab.ts";

export { TRANSCRIPT_NOTE };

interface SavedReport {
  html: string;
  markdown: string;
  json: string;
  channel: string;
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
export function panelStep(line: string): PanelStep | undefined {
  const text = line.trim();
  const transcript = /^Read transcript (\d+) of (\d+)/.exec(text);
  if (transcript) {
    const done = Number(transcript[1]);
    const total = Number(transcript[2]);
    return { id: "captions", label: `Reading captions · ${done} of ${total}`, done, total };
  }
  const frames = /^Read preview frames (\d+) of (\d+)/.exec(text);
  if (frames) {
    const done = Number(frames[1]);
    const total = Number(frames[2]);
    return { id: "frames", label: `Reading preview frames · ${done} of ${total}`, done, total };
  }
  const videos = /^Read video (\d+) of (\d+)/.exec(text);
  if (videos) return { id: "channel", label: "Reading the channel", done: Number(videos[1]), total: Number(videos[2]) };
  if (text.startsWith("Reading the upload history")) return { id: "history", label: "Reading upload history" };
  if (text.startsWith("Reading thumbnails")) return { id: "frames", label: "Reading preview frames" };
  return undefined;
}

/** Network failures become one sentence. A sentence the engine already wrote stays. */
export function plainRunError(raw: string): string {
  const text = raw.trim();
  if (/failed to fetch|fetch failed|econnreset|etimedout|network/i.test(text)) return "YouTube didn't answer. Check your connection and try again.";
  return text.split("\n").find((item) => item.trim())?.trim() ?? "";
}

export const PARTIAL_BANNER = "Only the 15 newest videos could be read. YouTube didn't return the full list.";

/** The report still carries the uploads-list note. The panel uses the same sentence the reader writes. */
export function reportWasPartial(html: string): boolean {
  return html.includes(UPLOAD_HISTORY_UNREAD);
}

function download(filename: string, body: string, type: string): void {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function bootPanel(doc: Document, api: ExtensionApi = extensionApi()): void {
  const input = doc.querySelector<HTMLInputElement>("#channel");
  const progress = doc.querySelector<HTMLElement>("#progress");
  const status = doc.querySelector("#status");
  const actions = doc.querySelector<HTMLElement>("#actions");
  const frame = doc.querySelector<HTMLIFrameElement>("#report");
  const runButton = doc.querySelector<HTMLButtonElement>("#run");
  if (!input || !progress || !status || !actions || !frame || !runButton) return;

  const guard = runGuard();
  const store = new Map<string, string>();
  const writer = cacheWriter(() => api);
  let saved: SavedReport | undefined;
  let lang: "en" | "vi" = "en";
  let active: (() => boolean) | undefined;

  const pressLang = (next: "en" | "vi"): void => {
    doc.querySelector("#lang-en-btn")?.setAttribute("aria-pressed", next === "en" ? "true" : "false");
    doc.querySelector("#lang-vi-btn")?.setAttribute("aria-pressed", next === "vi" ? "true" : "false");
  };
  const show = (report: SavedReport, next: "en" | "vi" = lang): void => {
    saved = report;
    lang = next;
    pressLang(next);
    frame.hidden = false;
    actions.hidden = false;
    frame.srcdoc = htmlWithLang(report.html, lang);
  };

  const fillFromPage = (): void => {
    void activeTabUrl(api).then((url) => {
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
    if (isSaved(all[SAVED_REPORT_KEY])) {
      const report = all[SAVED_REPORT_KEY];
      show(report);
      setState("done");
      const summary = doc.querySelector("#summary");
      if (summary) summary.textContent = `✓ ${report.channel}`;
      showEl("summary", true);
      showEl("partial", reportWasPartial(report.html));
    }
  });
  fillFromPage();
  onActiveTabChange(fillFromPage, api);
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
    showEl("details", state === "running" || state === "done");
    showEl("try-again", state === "error");
    if (state !== "done") showEl("partial", false);
    if (state === "idle" || state === "running") {
      showEl("summary", false);
      showEl("actions", false);
      frame.hidden = true;
    }
  };
  const paintStep = (step: PanelStep | undefined): void => {
    if (!step) return;
    const label = doc.querySelector("#step");
    if (label) label.textContent = step.label;
    const at = STEPS.indexOf(step.id);
    doc.querySelectorAll?.("#steps li").forEach((item) => {
      const id = item.getAttribute("data-step");
      const index = STEPS.indexOf(id as StepId);
      item.setAttribute("data-on", index < at ? "done" : index === at ? "now" : "");
    });
    const meter = doc.querySelector("#meter");
    const bar = doc.querySelector<HTMLElement>("#bar");
    if (step.done !== undefined && step.total) {
      const pct = Math.round((step.done / step.total) * 100);
      if (bar) bar.style.width = `${pct}%`;
      meter?.setAttribute("aria-valuenow", String(pct));
    }
  };
  let detailsOpen = false;
  const setDetails = (open: boolean): void => {
    detailsOpen = open;
    progress.hidden = !open;
    const button = doc.querySelector("#details");
    button?.setAttribute("aria-expanded", open ? "true" : "false");
    if (button) button.textContent = open ? "Hide details" : "Show details";
  };

  doc.querySelector("#lang-en-btn")?.addEventListener("click", () => {
    if (saved) show(saved, "en");
  });
  doc.querySelector("#lang-vi-btn")?.addEventListener("click", () => {
    if (saved) show(saved, "vi");
  });
  doc.querySelector("#open")?.addEventListener("click", () => {
    if (!saved) return;
    const url = URL.createObjectURL(new Blob([htmlWithLang(saved.html, lang)], { type: "text/html" }));
    window.open(url);
  });
  doc.querySelector("#md")?.addEventListener("click", () => {
    if (saved) download("unbox-breakdown.md", saved.markdown, "text/markdown");
  });
  doc.querySelector("#json")?.addEventListener("click", () => {
    if (saved) download("unbox-breakdown.json", saved.json, "application/json");
  });
  const doClear = (): void => {
    guard.invalidate();
    void clearExtensionData(api, store, writer.settled).then(() => {
      installMemoryCache(store, writer.persist);
      saved = undefined;
      frame.hidden = true;
      frame.srcdoc = "";
      actions.hidden = true;
      progress.textContent = "";
      setDetails(false);
      setState("idle");
      setStatus("Cleared on this machine.", "note");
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
  const again = (): void => {
    doc.querySelector("#ask")?.dispatchEvent(new Event("submit", { cancelable: true }));
  };
  doc.querySelector("#try-again")?.addEventListener("click", again);
  doc.querySelector("#retry")?.addEventListener("click", again);
  doc.querySelector("#cancel")?.addEventListener("click", () => {
    guard.invalidate();
    active = undefined;
    runButton.disabled = false;
    setState("idle");
    setStatus("Cancelled.", "note");
  });

  doc.querySelector("#ask")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const channel = input.value.trim();
    if (!channel) {
      setStatus("Type a channel, or open a channel or video page.", "note");
      return;
    }
    const current = guard.start();
    active = current;
    const started = Date.now();
    runButton.disabled = true;
    progress.textContent = "";
    setDetails(false);
    setStatus("", "note");
    setState("running");
    paintStep({ id: "channel", label: "Reading the channel" });
    const lines: string[] = [];
    void api.storage.local.get(null).then(async (all) => {
      fillCacheMap(store, all);
      installMemoryCache(store, writer.persist);
      const result = await runExtensionBreakdown({
        refs: panelChannelRefs(channel),
        ...panelFetchOptions(),
        ...(readApiKey(all) ? { apiKey: readApiKey(all) } : {}),
        lang: "en",
        cache: true,
        isCurrent: current,
        tabs: api,
        onProgress: (line) => {
          lines.push(line);
          progress.textContent = lines.join("");
          paintStep(panelStep(line));
        },
      });
      if (!current()) return;
      if (result.status !== 0 || !result.html || !result.json) {
        const raw = result.stderr || result.stdout;
        progress.textContent = raw;
        setState("error");
        setStatus(plainRunError(raw), "error");
        return;
      }
      const report: SavedReport = { html: result.html, markdown: result.markdown ?? "", json: result.json, channel };
      show(report, "en");
      const videos = report.html.match(/· (\d+) long-form videos/);
      const minutes = Math.max(1, Math.round((Date.now() - started) / 60000));
      const summary = doc.querySelector("#summary");
      setState("done");
      if (summary) summary.textContent = `✓ ${channel}${videos ? ` · ${videos[1]} videos` : ""} · ${minutes} min`;
      showEl("summary", true);
      showEl("partial", reportWasPartial(report.html));
      await api.storage.local.set({ [SAVED_REPORT_KEY]: report });
    }).finally(() => {
      if (current()) runButton.disabled = false;
    });
  });
}

if (typeof document !== "undefined") bootPanel(document);
