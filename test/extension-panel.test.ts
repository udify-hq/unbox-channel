import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { setCacheBackend } from "../src/ingest/cache.ts";
import type { ExtensionApi } from "../extension/browser.ts";
import { bootPanel } from "../extension/panel.ts";

interface FakeNode {
  value: string;
  disabled: boolean;
  hidden: boolean;
  textContent: string;
  srcdoc: string;
  dataset: Record<string, string>;
  addEventListener(type: string, cb: (event: { preventDefault(): void }) => void): void;
  dispatch(type: string): void;
  setAttribute(name: string, value: string): void;
  getAttribute(name: string): string | null;
}

function node(): FakeNode {
  const listeners = new Map<string, Array<(event: { preventDefault(): void }) => void>>();
  const attrs = new Map<string, string>();
  return {
    setAttribute(name, value) {
      attrs.set(name, value);
    },
    getAttribute(name) {
      return attrs.get(name) ?? null;
    },
    value: "",
    disabled: false,
    hidden: false,
    textContent: "",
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
  };
}

function documentWith(ids: Record<string, FakeNode>): Document {
  return {
    querySelector(selector: string) {
      return ids[selector.slice(1)] ?? null;
    },
  } as unknown as Document;
}

describe("panel", () => {
  it("enables Run again after Clear data during a run", async () => {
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
    let gets = 0;
    let release: (value: Record<string, unknown>) => void = () => {};
    const api = {
      storage: {
        local: {
          get() {
            gets += 1;
            if (gets === 1) return Promise.resolve({});
            return new Promise<Record<string, unknown>>((resolve) => {
              release = resolve;
            });
          },
          set() {
            return Promise.resolve();
          },
          clear() {
            return Promise.resolve();
          },
        },
      },
      tabs: {
        query: async () => [],
        onActivated: { addListener() {} },
        onUpdated: { addListener() {} },
      },
      runtime: { id: "ext", getURL: (path: string) => path, openOptionsPage() {}, onMessage: { addListener() {} } },
      action: { onClicked: { addListener() {} } },
    } as unknown as ExtensionApi;
    const previousFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      throw new Error("stopped");
    };
    try {
      bootPanel(documentWith(ids), api);
      await new Promise((resolve) => setTimeout(resolve, 0));
      ids.channel.value = "@abc";
      ids.ask.dispatch("submit");
      assert.equal(ids.run.disabled, true);
      ids.clear.dispatch("click");
      await new Promise((resolve) => setTimeout(resolve, 0));
      assert.equal(ids.run.disabled, false);
      release({});
      await new Promise((resolve) => setTimeout(resolve, 50));
      assert.equal(ids.run.disabled, false);
    } finally {
      globalThis.fetch = previousFetch;
      setCacheBackend(undefined);
    }
  });
});
