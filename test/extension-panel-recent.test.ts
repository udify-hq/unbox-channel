// Fictional channels only. Spec: design/specs/2026-12-21-panel-recent-reports.md (#252).
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ExtensionApi } from "../extension/browser.ts";
import { bootPanel } from "../extension/panel.ts";
import { RECENT_KEY, type RecentReport } from "../extension/recent-reports.ts";

interface El {
  value: string;
  hidden: boolean;
  textContent: string;
  type: string;
  className: string;
  srcdoc: string;
  style: { width: string };
  dataset: Record<string, string>;
  children: El[];
  addEventListener(type: string, cb: (event: { preventDefault(): void }) => void): void;
  dispatch(type: string): void;
  setAttribute(name: string, value: string): void;
  getAttribute(name: string): string | null;
  append(...nodes: El[]): void;
  replaceChildren(): void;
}

function el(): El {
  const listeners = new Map<string, Array<(event: { preventDefault(): void }) => void>>();
  const attrs = new Map<string, string>();
  const node: El = {
    value: "",
    hidden: false,
    textContent: "",
    type: "",
    className: "",
    srcdoc: "",
    style: { width: "" },
    dataset: {},
    children: [],
    addEventListener(type, cb) {
      listeners.set(type, [...(listeners.get(type) ?? []), cb]);
    },
    dispatch(type) {
      for (const cb of listeners.get(type) ?? []) cb({ preventDefault() {} });
    },
    setAttribute(name, value) {
      attrs.set(name, value);
    },
    getAttribute(name) {
      return attrs.get(name) ?? null;
    },
    append(...nodes) {
      node.children.push(...nodes);
    },
    replaceChildren() {
      node.children = [];
    },
  };
  return node;
}

const entry = (id: string, savedAt: number): RecentReport & { videos: number; minutes: number } => ({
  videos: 4,
  minutes: 1,
  html: `<h1>Fictional ${id}</h1>`,
  markdown: "",
  json: JSON.stringify({ channelId: id, channelTitle: `Fictional ${id}` }),
  channel: `@fictional-${id}`,
  summary: `✓ @fictional-${id} · 4 videos · 1 min`,
  channelId: id,
  title: `Fictional ${id}`,
  savedAt,
});

const IDS = ["channel", "progress", "status", "actions", "report", "run", "ask", "clear", "clear-confirm", "clear-yes", "filled", "running", "step", "bar", "meter", "details", "summary", "partial", "try-again", "why", "why-text", "add-key", "new", "recent", "recent-list", "lang-en-btn", "lang-vi-btn"];

function setup(store: Record<string, unknown>) {
  const ids = new Map<string, El>(IDS.map((id) => [id, el()]));
  const body = el();
  const doc = {
    body,
    documentElement: { lang: "en" },
    querySelector: (selector: string) => ids.get(selector.slice(1)) ?? null,
    querySelectorAll: () => [],
    createElement: () => el(),
  } as unknown as Document;
  const api = {
    storage: {
      local: {
        get: async () => store,
        set: async (items: Record<string, unknown>) => {
          Object.assign(store, items);
        },
        clear: async () => {
          for (const key of Object.keys(store)) delete store[key];
        },
      },
    },
    tabs: { query: async () => [], create: async () => ({ id: 1 }), update: async () => ({}), get: async () => ({ status: "complete" }), remove: async () => undefined, sendMessage: async () => ({}), onActivated: { addListener() {} }, onUpdated: { addListener() {} } },
    runtime: { id: "ext", getURL: (path: string) => path, openOptionsPage() {}, onMessage: { addListener() {} } },
    action: { onClicked: { addListener() {} } },
  } as unknown as ExtensionApi;
  return { ids, body, doc, api };
}

const settle = async (check: () => boolean): Promise<void> => {
  const until = Date.now() + 2000;
  while (!check() && Date.now() < until) await new Promise((resolve) => setTimeout(resolve, 20));
};

describe("panel recent reports", () => {
  it("lists saved reports in the idle state, opens one without reading YouTube, and removes one", async () => {
    const store: Record<string, unknown> = { [RECENT_KEY]: [entry("UCb", 2), entry("UCa", 1)] };
    const { ids, body, doc, api } = setup(store);
    const previous = globalThis.fetch;
    let fetches = 0;
    globalThis.fetch = async () => {
      fetches += 1;
      throw new Error("no fetch expected");
    };
    try {
      body.setAttribute("data-state", "idle");
      bootPanel(doc, api);
      const list = ids.get("recent-list")!;
      await settle(() => list.children.length === 2);
      assert.equal(ids.get("recent")!.hidden, false);
      assert.match(list.children[0].children[0].textContent, /^Fictional UCb/);

      list.children[1].children[0].dispatch("click");
      assert.equal(ids.get("summary")!.textContent, "✓ @fictional-UCa · 4 videos · 1 min");
      assert.equal(ids.get("channel")!.value, "@fictional-UCa");
      assert.equal(ids.get("recent")!.hidden, true);
      assert.equal(fetches, 0);
      ids.get("lang-vi-btn")!.dispatch("click");
      assert.equal(ids.get("summary")!.textContent, "✓ @fictional-UCa · 4 video · 1 phút");
      ids.get("lang-en-btn")!.dispatch("click");

      ids.get("new")!.dispatch("click");
      assert.equal(ids.get("recent")!.hidden, false);
      list.children[0].children[1].dispatch("click");
      assert.equal(list.children.length, 1);
      await settle(() => (store[RECENT_KEY] as RecentReport[]).length === 1);
      assert.deepEqual((store[RECENT_KEY] as RecentReport[]).map((row) => row.channelId), ["UCa"]);
    } finally {
      globalThis.fetch = previous;
    }
  });

  it("moves a report saved by an older version into the list", async () => {
    const store: Record<string, unknown> = {
      savedReport: { html: "<h1>Fictional old</h1>", markdown: "", json: JSON.stringify({ channelId: "UCold", channelTitle: "Fictional Old" }), channel: "@fictional-old" },
    };
    const { doc, api } = setup(store);
    bootPanel(doc, api);
    await settle(() => Array.isArray(store[RECENT_KEY]));
    assert.deepEqual((store[RECENT_KEY] as RecentReport[]).map((row) => row.channelId), ["UCold"]);
  });

  it("keeps a removed report removed when the panel opens again", async () => {
    const old = { html: "<h1>Fictional old</h1>", markdown: "", json: JSON.stringify({ channelId: "UCold", channelTitle: "Fictional Old" }), channel: "@fictional-old" };
    const store: Record<string, unknown> = { savedReport: old, [RECENT_KEY]: [] };
    const { ids, body, doc, api } = setup(store);
    body.setAttribute("data-state", "idle");
    bootPanel(doc, api);
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(ids.get("recent-list")!.children.length, 0);
    assert.equal(body.getAttribute("data-state"), "idle");
  });

  it("empties the list on Clear data", async () => {
    const store: Record<string, unknown> = { [RECENT_KEY]: [entry("UCa", 1)] };
    const { ids, body, doc, api } = setup(store);
    body.setAttribute("data-state", "idle");
    bootPanel(doc, api);
    const list = ids.get("recent-list")!;
    await settle(() => list.children.length === 1);
    ids.get("clear-yes")!.dispatch("click");
    await settle(() => list.children.length === 0);
    assert.equal(list.children.length, 0);
    assert.equal(store[RECENT_KEY], undefined);
    assert.equal(ids.get("recent")!.hidden, true);
  });
});
