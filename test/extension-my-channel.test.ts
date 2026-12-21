// Fictional channels only. Spec: design/specs/2026-12-21-extension-compare-mine-video.md (My channel).
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { MY_CHANNEL_KEY, readMyChannel } from "../extension/api-key.ts";
import { bootOptions, myChannelValue } from "../extension/options.ts";
import { panelStep } from "../extension/panel.ts";
import { runExtensionBreakdown } from "../extension/run.ts";
import type { ChannelSnapshot } from "../src/types.ts";

class FakeEl {
  textContent = "";
  value = "";
  placeholder = "";
  private handlers: Record<string, ((event: { preventDefault(): void }) => void)[]> = {};
  addEventListener(type: string, fn: (event: { preventDefault(): void }) => void): void {
    (this.handlers[type] ??= []).push(fn);
  }
  fire(type: string): void {
    for (const fn of this.handlers[type] ?? []) fn({ preventDefault() {} });
  }
}

function fakeOptions(stored: Record<string, unknown> = {}) {
  const els = new Map<string, FakeEl>();
  const doc = { querySelector: (sel: string) => (els.has(sel) ? els.get(sel) : (els.set(sel, new FakeEl()), els.get(sel))) } as unknown as Document;
  const store: Record<string, unknown> = { ...stored };
  const api = {
    storage: {
      local: {
        get: async (key: string | null) => (key === null ? { ...store } : { [key]: store[key] }),
        set: async (items: Record<string, unknown>) => {
          Object.assign(store, items);
        },
      },
    },
  } as never;
  return { doc, el: (sel: string) => els.get(sel) ?? new FakeEl(), store, api };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

test("My channel takes one handle, id or link, and an empty field clears it", () => {
  assert.deepEqual(myChannelValue("  @fictional-mine-bench "), { value: "@fictional-mine-bench" });
  assert.deepEqual(myChannelValue("https://www.youtube.com/@fictional-mine-bench"), { value: "https://www.youtube.com/@fictional-mine-bench" });
  assert.deepEqual(myChannelValue(""), {});
  assert.deepEqual(myChannelValue("Fictional Mine Bench"), { error: true });
  assert.deepEqual(myChannelValue("@one @two"), { error: true });
  assert.equal(readMyChannel({ [MY_CHANNEL_KEY]: " @a " }), "@a");
  assert.equal(readMyChannel({ [MY_CHANNEL_KEY]: "" }), undefined);
});

test("Options saves My channel on this machine, in the panel's language", async () => {
  const page = fakeOptions({ panelLang: "vi" });
  bootOptions(page.doc, page.api, "en-US");
  await settle();
  assert.equal(page.el("#mine-label").textContent, "Kênh của tôi (không bắt buộc)");
  page.el("#my-channel").value = "@fictional-mine-bench";
  page.el("#mine").fire("submit");
  await settle();
  assert.equal(page.store[MY_CHANNEL_KEY], "@fictional-mine-bench");
  assert.match(page.el("#mine-saved").textContent, /Đã lưu trên máy này/);
  page.el("#my-channel").value = "Fictional Mine Bench";
  page.el("#mine").fire("submit");
  await settle();
  assert.equal(page.store[MY_CHANNEL_KEY], "@fictional-mine-bench");
  page.el("#my-channel").value = "";
  page.el("#mine").fire("submit");
  await settle();
  assert.equal(page.store[MY_CHANNEL_KEY], "");

  const english = fakeOptions();
  bootOptions(english.doc, english.api, "en-GB");
  await settle();
  assert.equal(english.el("#mine-label").textContent, "My channel (optional)");
});

test("the panel step names the extra read, in both languages", () => {
  assert.deepEqual(panelStep("Also reading your channel @fictional-mine-bench.\n", "en"), { id: "history", label: "Also reading your channel · @fictional-mine-bench" });
  assert.equal(panelStep("Also reading your channel @fictional-mine-bench.\n", "vi")?.label, "Đọc thêm kênh của bạn · @fictional-mine-bench");
});

test("a run with My channel set says the extra read; with it empty there is no extra read", async () => {
  const previous = process.env.UNBOX_CACHE_DIR;
  process.env.UNBOX_CACHE_DIR = mkdtempSync(join(tmpdir(), "unbox-my-channel-"));
  try {
    const snapshot = JSON.parse(readFileSync("examples/channels/outliers-channel.json", "utf8")) as ChannelSnapshot;
    const asked: string[] = [];
    const fetcher = async (url: string) => {
      asked.push(url);
      return { ok: false, status: 404, text: async () => "" };
    };
    const base = { snapshot, cache: false, imageFetcher: null, fetcher, now: Date.parse(snapshot.fetchedAt ?? "2026-11-30T00:00:00Z") } as const;
    const withMine = await runExtensionBreakdown({ ...base, mine: "@fictional-mine-bench" });
    assert.equal(withMine.status, 0, withMine.stderr);
    assert.match(withMine.stderr, /Also reading your channel @fictional-mine-bench\./);
    assert.ok(asked.some((url) => url.includes("fictional-mine-bench")));
    asked.length = 0;
    const without = await runExtensionBreakdown({ ...base, mine: "  " });
    assert.doesNotMatch(without.stderr, /Also reading your channel/);
    assert.equal(asked.some((url) => url.includes("fictional-mine-bench")), false);
  } finally {
    if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
    else process.env.UNBOX_CACHE_DIR = previous;
  }
});
