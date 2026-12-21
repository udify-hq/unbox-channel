// Fictional channels only. Spec: design/specs/2026-12-21-extension-compare-mine-video.md (#253).
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ExtensionApi } from "../extension/browser.ts";
import { withDownloadMenu } from "../extension/full-report.ts";
import { bootPanel } from "../extension/panel.ts";
import type { ExtensionCompareInput } from "../extension/compare.ts";
import type { ExtensionVideoInput } from "../extension/video.ts";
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

const IDS = ["channel", "progress", "status", "actions", "report", "run", "ask", "clear", "clear-confirm", "clear-yes", "filled", "running", "step", "bar", "meter", "details", "summary", "partial", "try-again", "why", "why-text", "add-key", "new", "recent", "recent-list", "lang-en-btn", "lang-vi-btn", "compare-open", "compare-form", "compare-with", "json", "video-run"];

function setup(store: Record<string, unknown>, tabUrl?: string) {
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
    tabs: { query: async () => (tabUrl ? [{ id: 7, url: tabUrl, active: true }] : []), create: async () => ({ id: 1 }), update: async () => ({}), get: async () => ({ status: "complete" }), remove: async () => undefined, sendMessage: async () => ({}), onActivated: { addListener() {} }, onUpdated: { addListener() {} } },
    runtime: { id: "ext", getURL: (path: string) => path, openOptionsPage() {}, onMessage: { addListener() {} } },
    action: { onClicked: { addListener() {} } },
  } as unknown as ExtensionApi;
  return { ids, body, doc, api };
}

const settle = async (check: () => boolean): Promise<void> => {
  const until = Date.now() + 2000;
  while (!check() && Date.now() < until) await new Promise((resolve) => setTimeout(resolve, 20));
};

describe("panel channel compare", () => {
  it("compares the open report's channel with the channels typed, and shows the engine's page", async () => {
    const store: Record<string, unknown> = { [RECENT_KEY]: [entry("UCa", 1)] };
    const { ids, body, doc, api } = setup(store);
    const asked: ExtensionCompareInput[] = [];
    const compare = async (input: ExtensionCompareInput) => {
      asked.push(input);
      input.onProgress?.("Reading the channel page.\n");
      return { status: 0 as const, stderr: "", markdown: "# Channels side by side\n", html: "<!DOCTYPE html><h1>Channels side by side</h1>" };
    };
    body.setAttribute("data-state", "idle");
    bootPanel(doc, api, { compare });
    const list = ids.get("recent-list")!;
    await settle(() => list.children.length === 1);
    list.children[0].children[0].dispatch("click");
    assert.equal(body.getAttribute("data-state"), "done");

    ids.get("compare-open")!.dispatch("click");
    assert.equal(ids.get("compare-form")!.hidden, false);
    ids.get("compare-with")!.value = "@fictional-b, @fictional-c";
    ids.get("compare-form")!.dispatch("submit");
    await settle(() => body.getAttribute("data-state") === "done" && asked.length === 1 && ids.get("summary")!.textContent.includes("3"));
    assert.deepEqual(asked[0]!.refs, ["@fictional-UCa", "@fictional-b", "@fictional-c"]);
    assert.equal(ids.get("summary")!.textContent, "✓ Compared 3 channels");
    assert.equal(ids.get("json")!.hidden, true);
    // A compare is not a channel report, so Recent keeps one entry.
    assert.equal((store[RECENT_KEY] as RecentReport[]).length, 1);
  });

  it("asks for another channel when the field is empty", async () => {
    const store: Record<string, unknown> = { [RECENT_KEY]: [entry("UCa", 1)] };
    const { ids, body, doc, api } = setup(store);
    let calls = 0;
    body.setAttribute("data-state", "idle");
    bootPanel(doc, api, { compare: async () => ((calls += 1), { status: 2 as const, stderr: "" }) });
    const list = ids.get("recent-list")!;
    await settle(() => list.children.length === 1);
    list.children[0].children[0].dispatch("click");
    ids.get("compare-open")!.dispatch("click");
    ids.get("compare-form")!.dispatch("submit");
    assert.equal(calls, 0);
    assert.equal(ids.get("status")!.textContent, "Type one to four more channels to compare.");
  });

  it("offers no .json in the full report of a compare", () => {
    assert.doesNotMatch(withDownloadMenu({ html: "<body></body>", markdown: "# x", json: "" }), /data-unbox-file="json"/);
    assert.match(withDownloadMenu({ html: "<body></body>", markdown: "# x", json: "{}" }), /data-unbox-file="json"/);
  });

  it("offers the open video on a watch page and shows its teardown", async () => {
    const store: Record<string, unknown> = {};
    const { ids, body, doc, api } = setup(store, "https://www.youtube.com/watch?v=fict0000001");
    const asked: ExtensionVideoInput[] = [];
    ids.get("video-run")!.hidden = true;
    body.setAttribute("data-state", "idle");
    bootPanel(doc, api, {
      video: async (input) => {
        asked.push(input);
        return { status: 0 as const, stderr: "", markdown: "# Video teardown\n", html: "<!DOCTYPE html><h1>Video teardown</h1>" };
      },
    });
    await settle(() => ids.get("video-run")!.hidden === false);
    ids.get("video-run")!.dispatch("click");
    await settle(() => body.getAttribute("data-state") === "done");
    assert.equal(asked[0]!.ref, "fict0000001");
    assert.equal(ids.get("summary")!.textContent, "✓ Video teardown · fict0000001");
    assert.equal(store[RECENT_KEY], undefined);
  });

  it("offers no video button on a channel page", async () => {
    const { ids, doc, api } = setup({}, "https://www.youtube.com/@fictional-volt");
    bootPanel(doc, api, {});
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(ids.get("video-run")!.hidden, true);
  });

  it("shows an error when the compare throws instead of answering", async () => {
    const store: Record<string, unknown> = { [RECENT_KEY]: [entry("UCa", 1)] };
    const { ids, body, doc, api } = setup(store);
    body.setAttribute("data-state", "idle");
    bootPanel(doc, api, { compare: async () => Promise.reject(new Error("YouTube didn't answer.")) });
    const list = ids.get("recent-list")!;
    await settle(() => list.children.length === 1);
    list.children[0].children[0].dispatch("click");
    ids.get("compare-open")!.dispatch("click");
    ids.get("compare-with")!.value = "@fictional-b";
    ids.get("compare-form")!.dispatch("submit");
    await settle(() => body.getAttribute("data-state") === "error");
    assert.equal(body.getAttribute("data-state"), "error");
    assert.notEqual(ids.get("status")!.textContent, "");
  });
});
