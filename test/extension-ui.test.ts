import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, it } from "node:test";
import { setCacheBackend } from "../src/ingest/cache.ts";
import { SAVED_REPORT_KEY } from "../extension/api-key.ts";
import type { ExtensionApi } from "../extension/browser.ts";
import { bootPanel, reportInFrame } from "../extension/panel.ts";
import { RELAY_TYPE } from "../extension/page-relay-core.ts";
import { NO_BUTTON } from "../src/ingest/transcripts.ts";

const TRANSCRIPT = "If you are signed in to YouTube, a background tab uses your YouTube session and may add the videos to your watch history.";
const KEY_NOTE = "Sent only to www.googleapis.com, and only when a key is saved. Leave it empty to read public pages.";

function has(html: string, text: string): void {
  assert.equal(html.includes(text), true, text);
}

describe("extension ui markup", () => {
  it("keeps the panel and options controls", () => {
    const panel = readFileSync("extension/panel.html", "utf8");
    const options = readFileSync("extension/options.html", "utf8");
    for (const id of ["channel", "run", "progress", "status", "lang-en-btn", "lang-vi-btn", "open", "md", "json", "pdf", "report", "clear"]) {
      has(panel, `id="${id}"`);
    }
    has(panel, "Break down");
    has(panel, ">EN<");
    has(panel, ">VI<");
    has(panel, "See full report");
    has(panel, ">.md<");
    has(panel, ">.json<");
    has(panel, "Clear data");
    has(panel, TRANSCRIPT);
    for (const id of ["api-key", "saved"]) has(options, `id="${id}"`);
    has(options, "YouTube Data API key (optional)");
    has(options, "Save");
    has(options, KEY_NOTE);
    has(options, TRANSCRIPT);
    // UX review 2026-12-21: the key page says what a key adds and how to get one, in three steps.
    has(options, "A key lets Unbox read the whole upload history and exact upload dates.");
    has(options, 'href="https://console.cloud.google.com/apis/library/youtube.googleapis.com"');
    assert.equal((options.match(/<li>/g) ?? []).length, 3);
    assert.equal(/udify/i.test(panel + options), false);
  });

  it("uses the light and dark tokens and drops the fixed frame height", () => {
    const panel = readFileSync("extension/panel.html", "utf8");
    const options = readFileSync("extension/options.html", "utf8");
    for (const file of [panel, options]) {
      has(file, "color-scheme: light dark");
      for (const token of ["#f6f4ef", "#161411", "#1c2433", "#f4efe8", "#5c6578", "#b7aea4", "#8f1d1d", "#ffb4a8"]) has(file, token);
      has(file, ":focus-visible");
    }
    assert.equal(panel.includes("height: 480px"), false);
  });
});

interface FakeNode {
  value: string;
  disabled: boolean;
  hidden: boolean;
  textContent: string;
  className: string;
  srcdoc: string;
  dataset: Record<string, string>;
  addEventListener(type: string, cb: (event: { preventDefault(): void }) => void): void;
  dispatch(type: string): void;
  setAttribute(name: string, value: string): void;
  getAttribute(name: string): string | undefined;
}

function node(): FakeNode {
  const listeners = new Map<string, Array<(event: { preventDefault(): void }) => void>>();
  const attrs: Record<string, string> = {};
  return {
    value: "",
    disabled: false,
    hidden: false,
    textContent: "",
    className: "",
    srcdoc: "",
    dataset: {},
    addEventListener(type, cb) {
      const list = listeners.get(type) ?? [];
      list.push(cb);
      listeners.set(type, list);
    },
    dispatch(type) {
      for (const cb of listeners.get(type) ?? []) cb({ preventDefault() {} });
    },
    setAttribute(name, value) {
      attrs[name] = value;
    },
    getAttribute(name) {
      return attrs[name];
    },
  };
}

/** The report HTML the panel handed its frame. */
function shownReport(frame: FakeNode): string {
  return reportInFrame(frame as unknown as HTMLIFrameElement) ?? "";
}

function documentWith(ids: Record<string, FakeNode>): Document {
  return {
    querySelector(selector: string) {
      return ids[selector.slice(1)] ?? null;
    },
  } as unknown as Document;
}

function api(): ExtensionApi {
  return {
    storage: {
      local: {
        get: async () => ({}),
        set: async () => undefined,
        clear: async () => undefined,
      },
    },
    tabs: {
      query: async () => [],
      create: async () => ({ id: 1 }),
      update: async () => ({}),
      get: async () => ({ status: "complete", url: "https://www.youtube.com/watch?v=vid00000001" }),
      remove: async () => undefined,
      sendMessage: async () => ({ reason: "no transcript button" }),
      onActivated: { addListener() {} },
      onUpdated: { addListener() {} },
    },
    runtime: { id: "ext", getURL: (path: string) => path, openOptionsPage() {}, onMessage: { addListener() {} } },
    action: { onClicked: { addListener() {} } },
  } as unknown as ExtensionApi;
}

const dirs: string[] = [];
afterEach(() => {
  delete process.env.UNBOX_CACHE_DIR;
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  setCacheBackend(undefined);
});

describe("extension ui states", { concurrency: 1 }, () => {
  it("keeps a note quiet and marks a missing report as an error", async () => {
    const dir = mkdtempSync(join(tmpdir(), "unbox-ui-"));
    dirs.push(dir);
    process.env.UNBOX_CACHE_DIR = dir;
    const ids = {
      channel: node(),
      progress: node(),
      status: node(),
      actions: node(),
      report: node(),
      run: node(),
      ask: node(),
      clear: node(),
      "lang-en-btn": node(),
      "lang-vi-btn": node(),
      open: node(),
      md: node(),
      json: node(),
    };
    ids.actions.hidden = true;
    ids.report.hidden = true;
    const previous = globalThis.fetch;
    globalThis.fetch = async () => {
      throw new Error("fixture refused the page");
    };
    try {
      bootPanel(documentWith(ids), api());
      await new Promise((resolve) => setTimeout(resolve, 0));
      ids.ask.dispatch("submit");
      assert.equal(ids.status.textContent, "Type a channel, or open a channel or video page.");
      assert.equal(ids.status.className.includes("error"), false);

      ids.channel.value = "UCaaaaaaaaaaaaaaaaaaaaaa";
      ids.ask.dispatch("submit");
      const started = Date.now();
      while (!ids.status.className.includes("error") && Date.now() - started < 10000) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      assert.equal(ids.status.className.includes("error"), true);
      assert.match(ids.status.textContent, /fixture refused the page/);
      assert.equal(ids.report.hidden, true);

      ids.clear.dispatch("click");
      const cleared = Date.now();
      while (ids.status.textContent !== "Cleared on this machine." && Date.now() - cleared < 2000) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      assert.equal(ids.status.textContent, "Cleared on this machine.");
      assert.equal(ids.status.className.includes("error"), false);
    } finally {
      globalThis.fetch = previous;
    }
  });

  it("keeps the chosen language after a new run", async () => {
    const dir = mkdtempSync(join(tmpdir(), "unbox-ui-lang-"));
    dirs.push(dir);
    process.env.UNBOX_CACHE_DIR = dir;
    const channel = "UCaaaaaaaaaaaaaaaaaaaaaa";
    const feed = `<feed><yt:channelId>${channel}</yt:channelId><title>Fictional Harbour</title><entry><yt:videoId>vid00000001</yt:videoId><title>Harbour story</title><published>2026-06-01T10:00:00+00:00</published><media:group><media:description>From the feed</media:description></media:group></entry></feed>`;
    const saved = {
      html: '<input id="lang-en" checked><input id="lang-vi">',
      markdown: "fictional",
      json: "{}",
      channel,
    };
    const ids = {
      channel: node(),
      progress: node(),
      status: node(),
      actions: node(),
      report: node(),
      run: node(),
      ask: node(),
      clear: node(),
      "lang-en-btn": node(),
      "lang-vi-btn": node(),
      open: node(),
      md: node(),
      json: node(),
    };
    ids.actions.hidden = true;
    ids.report.hidden = true;
    const store: Record<string, unknown> = { [SAVED_REPORT_KEY]: saved };
    const langApi = api();
    langApi.storage.local.get = async () => store;
    langApi.storage.local.set = async (items) => {
      Object.assign(store, items);
    };
    langApi.tabs.query = async () => [{ id: 7, url: "https://www.youtube.com/watch?v=vid00000001", active: true }];
    langApi.tabs.sendMessage = async (_tabId: number, message: unknown) => {
      const type = message && typeof message === "object" ? (message as { type?: string }).type : undefined;
      if (type === RELAY_TYPE) return { status: 200, text: "{}" };
      return { reason: NO_BUTTON };
    };
    const previous = globalThis.fetch;
    globalThis.fetch = async (input) => {
      const href = String(input);
      const image = href.includes("i.ytimg.com");
      const body = href.includes("feeds/videos.xml") ? feed : "";
      return {
        ok: !image,
        status: image ? 404 : 200,
        text: async () => body,
        arrayBuffer: async () => new ArrayBuffer(0),
      } as Response;
    };
    try {
      bootPanel(documentWith(ids), langApi);
      const shown = Date.now();
      while (ids.actions.hidden && Date.now() - shown < 2000) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      assert.equal(ids.actions.hidden, false);
      assert.equal(ids["lang-en-btn"].getAttribute("aria-pressed"), "true");
      assert.equal(ids["lang-vi-btn"].getAttribute("aria-pressed"), "false");

      ids["lang-vi-btn"].dispatch("click");
      assert.equal(ids["lang-en-btn"].getAttribute("aria-pressed"), "false");
      assert.equal(ids["lang-vi-btn"].getAttribute("aria-pressed"), "true");
      assert.match(shownReport(ids.report), /id="lang-vi" checked/);

      ids.channel.value = channel;
      ids.ask.dispatch("submit");
      const started = Date.now();
      while (!shownReport(ids.report).includes("Fictional Harbour") && !ids.status.className.includes("error") && Date.now() - started < 30000) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      assert.equal(ids.status.className.includes("error"), false, ids.status.textContent);
      assert.match(shownReport(ids.report), /Fictional Harbour/);
      assert.equal(ids["lang-en-btn"].getAttribute("aria-pressed"), "false");
      assert.equal(ids["lang-vi-btn"].getAttribute("aria-pressed"), "true");
      assert.match(shownReport(ids.report), /id="lang-vi" checked/);
      assert.equal(store.panelLang, "vi");
      // The finished run joins the Recent list (design/specs/2026-12-21-panel-recent-reports.md).
      assert.equal((store.recentReports as Array<{ channelId: string }>)[0].channelId, channel);
    } finally {
      globalThis.fetch = previous;
    }
  });
});
