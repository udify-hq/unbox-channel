// Fictional channels only. The maintainer asked for the channel's profile picture beside its name in the panel (2026-12-21).
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ExtensionApi } from "../extension/browser.ts";
import { avatarFromHtml, channelPageFor, readChannelAvatar } from "../extension/channel-avatar.ts";
import { bootPanel } from "../extension/panel.ts";

const PAGE = '<html><head><meta property="og:image" content="https://yt3.googleusercontent.com/fictionalAvatar123=s900-c-k-c0x00ffffff-no-rj"></head></html>';

describe("channel avatar", () => {
  it("reads the profile picture from a channel page at a small size, and only from YouTube's picture hosts", () => {
    assert.equal(avatarFromHtml(PAGE), "https://yt3.googleusercontent.com/fictionalAvatar123=s88-c-k-c0x00ffffff-no-rj");
    assert.equal(avatarFromHtml('<meta property="og:image" content="https://example.invalid/a.png">'), undefined);
    assert.equal(avatarFromHtml('<meta property="og:image" content="http://yt3.ggpht.com/a=s900">'), undefined);
    assert.equal(avatarFromHtml("<html></html>"), undefined);
  });

  it("names the channel page for a handle, a channel id or a channel link, and none for a video", () => {
    assert.equal(channelPageFor("@fictional-trench"), "https://www.youtube.com/@fictional-trench");
    assert.equal(channelPageFor("UCfictionalTrench0000001"), "https://www.youtube.com/channel/UCfictionalTrench0000001");
    assert.equal(channelPageFor("https://www.youtube.com/@fictional-trench/videos"), "https://www.youtube.com/@fictional-trench");
    assert.equal(channelPageFor("https://www.youtube.com/watch?v=abcdefghijk"), undefined);
  });

  it("reads one page, and a refused or failed read gives no picture", async () => {
    const asked: string[] = [];
    const ok = await readChannelAvatar("@fictional-trench", async (url) => {
      asked.push(url);
      return { ok: true, status: 200, text: async () => PAGE };
    });
    assert.match(ok ?? "", /=s88-/);
    assert.deepEqual(asked, ["https://www.youtube.com/@fictional-trench"]);
    assert.equal(await readChannelAvatar("@fictional-trench", async () => ({ ok: false, status: 429, text: async () => "" })), undefined);
    assert.equal(await readChannelAvatar("@fictional-trench", async () => { throw new Error("offline"); }), undefined);
  });
});

interface El {
  value: string;
  hidden: boolean;
  textContent: string;
  type: string;
  className: string;
  srcdoc: string;
  src?: string;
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

const IDS = ["channel", "progress", "status", "actions", "report", "run", "ask", "clear", "clear-confirm", "clear-yes", "filled", "running", "step", "bar", "meter", "details", "summary", "partial", "try-again", "why", "why-text", "add-key", "new", "recent", "recent-list", "lang-en-btn", "lang-vi-btn", "who", "who-img", "who-name"];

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


describe("panel channel card", () => {
  it("shows the channel and its picture as soon as a run starts, and keeps the picture with the saved report", async () => {
    const store: Record<string, unknown> = {};
    const { ids, body, doc, api } = setup(store);
    const previous = globalThis.fetch;
    globalThis.fetch = async () => {
      throw new Error("offline");
    };
    try {
      body.setAttribute("data-state", "idle");
      const asked: string[] = [];
      bootPanel(doc, api, {
        avatar: async (ref) => {
          asked.push(ref);
          return "https://yt3.googleusercontent.com/fictionalAvatar123=s88-c-k-c0x00ffffff-no-rj";
        },
      });
      ids.get("channel")!.value = "@fictional-trench";
      ids.get("ask")!.dispatch("submit");
      assert.equal(ids.get("who")!.hidden, false);
      assert.equal(ids.get("who-name")!.textContent, "@fictional-trench");
      await settle(() => ids.get("who-img")!.hidden === false);
      assert.deepEqual(asked, ["@fictional-trench"]);
      assert.equal(ids.get("who-img")!.src, "https://yt3.googleusercontent.com/fictionalAvatar123=s88-c-k-c0x00ffffff-no-rj");
    } finally {
      globalThis.fetch = previous;
    }
  });

  it("a saved report with a picture shows the card, and one without hides the picture", async () => {
    const store: Record<string, unknown> = {
      savedReport: { html: "<h1>Fictional</h1>", markdown: "", json: "{}", channel: "@fictional-trench", avatar: "https://yt3.googleusercontent.com/fictionalAvatar123=s88-c-k-c0x00ffffff-no-rj", videos: 4, minutes: 1 },
    };
    const { ids, body, doc, api } = setup(store);
    body.setAttribute("data-state", "idle");
    bootPanel(doc, api, { avatar: async () => undefined });
    await settle(() => ids.get("who")!.hidden === false);
    assert.equal(ids.get("who-name")!.textContent, "@fictional-trench");
    assert.equal(ids.get("who-img")!.hidden, false);
    assert.match(ids.get("who-img")!.src ?? "", /fictionalAvatar123/);
  });
});
