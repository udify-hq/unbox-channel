// Fictional names only. No real channel is named, and nothing here contacts YouTube.
// Issue #189. A channel display name with spaces is not a second channel.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ExtensionApi } from "../extension/browser.ts";
import { panelChannelRefs, panelInputError } from "../extension/channel-ref.ts";
import { bootPanel } from "../extension/panel.ts";
import { runExtensionBreakdown } from "../extension/run.ts";

const ID_A = "UCaaaaaaaaaaaaaaaaaaaaaa";
const ID_B = "UCbbbbbbbbbbbbbbbbbbbbbb";
const SECOND = "The breakdown takes one channel. A second channel was given, and nothing was read.";
const HINT = /Paste a YouTube channel link or an @handle/;

interface FakeNode {
  value: string;
  disabled: boolean;
  hidden: boolean;
  textContent: string;
  className: string;
  srcdoc: string;
  addEventListener(type: string, cb: (event: { preventDefault(): void }) => void): void;
  dispatch(type: string): void;
}

function node(): FakeNode {
  const listeners = new Map<string, Array<(event: { preventDefault(): void }) => void>>();
  return {
    value: "",
    disabled: false,
    hidden: false,
    textContent: "",
    className: "",
    srcdoc: "",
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
    body: { setAttribute() {} },
    querySelector(selector: string) {
      return ids[selector.slice(1)] ?? null;
    },
    querySelectorAll() {
      return [];
    },
  } as unknown as Document;
}

function api(): ExtensionApi {
  return {
    storage: { local: { get: async () => ({}), set: async () => undefined, clear: async () => undefined } },
    tabs: { query: async () => [], onActivated: { addListener() {} }, onUpdated: { addListener() {} } },
    runtime: { id: "ext", getURL: (path: string) => path, openOptionsPage() {}, onMessage: { addListener() {} } },
    action: { onClicked: { addListener() {} } },
  } as unknown as ExtensionApi;
}

describe("panel channel names", () => {
  it("keeps a spaced display name as one piece, and keeps one handle or URL as one ref", () => {
    assert.deepEqual(panelChannelRefs("Fictional Harbour"), ["Fictional Harbour"]);
    assert.deepEqual(panelChannelRefs("Amber Lantern Bench"), ["Amber Lantern Bench"]);
    assert.deepEqual(panelChannelRefs("  Fictional Harbour  "), ["Fictional Harbour"]);
    assert.deepEqual(panelChannelRefs("@FictionalHarbour"), ["@FictionalHarbour"]);
    assert.deepEqual(panelChannelRefs("https://www.youtube.com/@FictionalHarbour"), ["https://www.youtube.com/@FictionalHarbour"]);
    assert.deepEqual(panelChannelRefs("youtube.com/@FictionalHarbour"), ["youtube.com/@FictionalHarbour"]);
    assert.deepEqual(panelChannelRefs(ID_A), [ID_A]);
    assert.deepEqual(panelChannelRefs("https://www.youtube.com/watch?v=abcdefghijk"), ["https://www.youtube.com/watch?v=abcdefghijk"]);
  });

  it("splits only when every piece is a channel URL, @handle, or channel id", () => {
    assert.deepEqual(panelChannelRefs(`${ID_A} ${ID_B}`), [ID_A, ID_B]);
    assert.deepEqual(panelChannelRefs(`${ID_A}\n${ID_B}`), [ID_A, ID_B]);
    assert.deepEqual(panelChannelRefs("@FictionalHarbour @AmberLantern"), ["@FictionalHarbour", "@AmberLantern"]);
    assert.deepEqual(panelChannelRefs("https://www.youtube.com/@FictionalHarbour https://www.youtube.com/@AmberLantern"), [
      "https://www.youtube.com/@FictionalHarbour",
      "https://www.youtube.com/@AmberLantern",
    ]);
    assert.deepEqual(panelChannelRefs(`${ID_A},${ID_B}`), [`${ID_A},${ID_B}`]);
  });

  it("asks for a link or @handle when the typed text is a spaced name", () => {
    const hint = panelInputError("Fictional Harbour");
    assert.equal(typeof hint, "string");
    assert.match(hint ?? "", HINT);
    assert.match(hint ?? "", /@/);
    assert.match(hint ?? "", /youtube\.com\/@/);
    assert.equal((hint ?? "").includes("second channel"), false);
    assert.equal((hint ?? "").includes("Udify"), false);
    assert.equal(panelInputError("Amber Lantern Bench")?.includes("second channel"), false);
    assert.equal(panelInputError("@FictionalHarbour"), undefined);
    assert.equal(panelInputError("https://www.youtube.com/@FictionalHarbour"), undefined);
    assert.equal(panelInputError(ID_A), undefined);
    assert.equal(panelInputError(`${ID_A} ${ID_B}`), undefined);
    assert.equal(panelInputError("@FictionalHarbour @AmberLantern"), undefined);
  });

  it("keeps the one-channel sentence for two real refs, and does not use it for a spaced name", async () => {
    let called = false;
    const two = await runExtensionBreakdown({
      refs: panelChannelRefs(`${ID_A} ${ID_B}`),
      fetcher: async () => {
        called = true;
        throw new Error("read");
      },
    });
    assert.equal(two.status, 2);
    assert.equal(two.stderr, `${SECOND}\n`);
    assert.equal(called, false);

    const named = await runExtensionBreakdown({
      refs: panelChannelRefs("Fictional Harbour"),
      fetcher: async () => {
        called = true;
        throw new Error("read");
      },
    });
    assert.equal(named.stderr.includes("second channel"), false);
    assert.equal(called, false);
  });

  it("shows the link hint on the panel for a spaced name, and the one-channel sentence for two handles", async () => {
    const ids = {
      channel: node(),
      progress: node(),
      status: node(),
      actions: node(),
      report: node(),
      run: node(),
      ask: node(),
      clear: node(),
    };
    const previous = globalThis.fetch;
    globalThis.fetch = async () => {
      throw new Error("fixture refused the page");
    };
    try {
      bootPanel(documentWith(ids), api());
      await new Promise((resolve) => setTimeout(resolve, 0));

      ids.channel.value = "Fictional Harbour";
      ids.ask.dispatch("submit");
      assert.match(ids.status.textContent, HINT);
      assert.equal(ids.status.textContent.includes("second channel"), false);
      assert.equal(ids.status.textContent.includes("Udify"), false);
      assert.equal(ids.run.disabled, false);

      ids.channel.value = "@FictionalHarbour @AmberLantern";
      ids.ask.dispatch("submit");
      const started = Date.now();
      while (!ids.status.textContent.includes("second channel") && Date.now() - started < 2000) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      assert.equal(ids.status.textContent, SECOND);
      assert.equal(ids.status.textContent.includes("Udify"), false);
    } finally {
      globalThis.fetch = previous;
    }
  });
});
