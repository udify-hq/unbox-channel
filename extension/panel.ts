/**
 * Side panel. One channel, one run. The numbers are the engine's.
 * Open full report is the HTML this panel already built. It does not call the CLI.
 */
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
  const progress = doc.querySelector("#progress");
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

  const show = (report: SavedReport, next: "en" | "vi" = lang): void => {
    saved = report;
    lang = next;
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
    });
  };

  void api.storage.local.get(null).then((all) => {
    fillCacheMap(store, all);
    installMemoryCache(store, writer.persist);
    if (isSaved(all[SAVED_REPORT_KEY])) show(all[SAVED_REPORT_KEY]);
  });
  fillFromPage();
  onActiveTabChange(fillFromPage, api);
  input.addEventListener("input", () => {
    delete input.dataset.filled;
  });

  const pressLang = (next: "en" | "vi"): void => {
    doc.querySelector("#lang-en-btn")?.setAttribute("aria-pressed", next === "en" ? "true" : "false");
    doc.querySelector("#lang-vi-btn")?.setAttribute("aria-pressed", next === "vi" ? "true" : "false");
  };
  const setStatus = (message: string, kind: "error" | "note"): void => {
    status.className = kind === "error" ? "error" : "";
    status.textContent = message;
  };

  doc.querySelector("#lang-en-btn")?.addEventListener("click", () => {
    if (!saved) return;
    pressLang("en");
    show(saved, "en");
  });
  doc.querySelector("#lang-vi-btn")?.addEventListener("click", () => {
    if (!saved) return;
    pressLang("vi");
    show(saved, "vi");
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
  doc.querySelector("#clear")?.addEventListener("click", () => {
    guard.invalidate();
    void clearExtensionData(api, store, writer.settled).then(() => {
      installMemoryCache(store, writer.persist);
      saved = undefined;
      frame.hidden = true;
      frame.srcdoc = "";
      actions.hidden = true;
      progress.textContent = "";
      setStatus("Cleared on this machine.", "note");
      if (!active?.()) runButton.disabled = false;
    });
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
    runButton.disabled = true;
    progress.textContent = "";
    setStatus("", "note");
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
        },
      });
      if (!current()) return;
      if (result.status !== 0 || !result.html || !result.json) {
        setStatus(result.stderr || result.stdout, "error");
        return;
      }
      const report: SavedReport = { html: result.html, markdown: result.markdown ?? "", json: result.json, channel };
      show(report, "en");
      await api.storage.local.set({ [SAVED_REPORT_KEY]: report });
    }).finally(() => {
      if (current()) runButton.disabled = false;
    });
  });
}

if (typeof document !== "undefined") bootPanel(document);
