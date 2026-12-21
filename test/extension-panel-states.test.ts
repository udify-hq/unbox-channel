import assert from "node:assert/strict";
import { inflateSync } from "node:zlib";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import type { ExtensionApi } from "../extension/browser.ts";
import { advanceProgress, answerReportReady, assignReportFrame, bootPanel, cancelReportPaint, clearReportFrame, openReportTab, reportInFrame, panelStep, PARTIAL_BANNER, plainRunError, reportWasPartial } from "../extension/panel.ts";
import { startReportPage } from "../extension/report-frame-core.ts";
import { UPLOAD_HISTORY_UNREAD } from "../src/ingest/upload-note.ts";
import { API_KEY_STORAGE_KEY } from "../extension/api-key.ts";

describe("panel states", () => {
  it("maps engine lines to one step and rewrites a network failure", () => {
    assert.deepEqual(panelStep("Read transcript 10 of 10. About 0 transcript reads left.\n"), {
      id: "captions",
      label: "Reading captions · 10 of 10",
      done: 10,
      total: 10,
    });
    assert.equal(panelStep("Reading the upload history\n")?.label, "Reading upload history");
    // Video pages are read after the upload history, so they share its slice of the bar and show their count.
    assert.deepEqual(panelStep("Read video 2 of 40\n"), { id: "history", label: "Reading video pages · 2 of 40", done: 2, total: 40 });
    assert.equal(panelStep("Read preview frames 1 of 4\n")?.label, "Reading preview frames · 1 of 4");
    assert.equal(plainRunError("Failed to fetch\n"), "YouTube didn't answer. Check your connection and try again.");
    assert.equal(plainRunError("The breakdown takes one channel. A second channel was given, and nothing was read.\n"), "The breakdown takes one channel. A second channel was given, and nothing was read.");
    assert.equal(reportWasPartial(`<p>${UPLOAD_HISTORY_UNREAD} (HTTP 403) Only the newest videos from the public feed were checked.</p>`), true);
    assert.equal(reportWasPartial("<p>Counts from public data.</p>"), false);
    assert.equal(panelStep("Reading thumbnails\n"), undefined);

    let mark = advanceProgress({ index: -1, pct: 0 }, { id: "channel", label: "Reading the channel" });
    assert.ok(mark);
    mark = advanceProgress(mark, panelStep("Reading the upload history\n")!);
    assert.ok(mark);
    const history = mark.pct;
    const videos = advanceProgress(mark, panelStep("Read video 20 of 40\n")!);
    assert.ok(videos && videos.pct > history);
    mark = videos;
    mark = advanceProgress(mark, panelStep("Read transcript 1 of 10. About 9 transcript reads left.\n")!);
    assert.ok(mark);
    assert.ok(mark.pct >= history);
    const captions = mark.pct;
    mark = advanceProgress(mark, panelStep("Read preview frames 1 of 4\n")!);
    assert.ok(mark);
    assert.ok(mark.pct >= captions);
  });

  it("shows the running card immediately, confirms clear, and banners a partial read", async () => {
    const ids = new Map<string, Fake>();
    const want = ["channel", "progress", "status", "actions", "report", "run", "ask", "clear", "clear-confirm", "clear-yes", "filled", "running", "step", "bar", "meter", "details", "summary", "partial", "try-again", "why", "why-text"];
    for (const id of want) ids.set(id, fake());
    ids.get("actions")!.hidden = true;
    ids.get("report")!.hidden = true;
    ids.get("running")!.hidden = true;
    const doc = {
      body: { setAttribute() {} },
      querySelector(selector: string) {
        return ids.get(selector.slice(1)) ?? null;
      },
      querySelectorAll() {
        return [];
      },
    } as unknown as Document;
    const api = {
      storage: { local: { get: async () => ({}), set: async () => undefined, clear: async () => undefined } },
      tabs: { query: async () => [], create: async () => ({ id: 1 }), update: async () => ({}), get: async () => ({ status: "complete" }), remove: async () => undefined, sendMessage: async () => ({ reason: "no transcript button" }), onActivated: { addListener() {} }, onUpdated: { addListener() {} } },
      runtime: { id: "ext", getURL: (path: string) => path, openOptionsPage() {}, onMessage: { addListener() {} } },
      action: { onClicked: { addListener() {} } },
    } as unknown as ExtensionApi;
    const previous = globalThis.fetch;
    globalThis.fetch = async () => {
      throw new Error("fixture refused the page");
    };
    bootPanel(doc, api);
    ids.get("channel")!.value = "UCaaaaaaaaaaaaaaaaaaaaaa";
    ids.get("ask")!.dispatch("submit");
    assert.equal(ids.get("running")!.hidden, false);
    assert.equal(ids.get("step")!.textContent, "Reading the channel");

    ids.get("clear")!.dispatch("click");
    assert.equal(ids.get("clear-confirm")!.hidden, false);
    assert.equal(ids.get("status")!.textContent, "");
    ids.get("clear-yes")!.dispatch("click");
    const cleared = Date.now();
    while (ids.get("status")!.textContent !== "Cleared on this machine." && Date.now() - cleared < 2000) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    assert.equal(ids.get("status")!.textContent, "Cleared on this machine.");
    assert.equal(ids.get("clear-confirm")!.hidden, true);
    globalThis.fetch = previous;
  });

  it("shows the partial banner again when a saved report is opened", async () => {
    const ids = new Map<string, Fake>();
    for (const id of ["channel", "progress", "status", "actions", "report", "run", "ask", "clear", "clear-confirm", "clear-yes", "filled", "running", "step", "bar", "meter", "details", "summary", "partial", "try-again", "why", "why-text", "add-key"]) ids.set(id, fake());
    ids.get("partial")!.hidden = true;
    let optionsOpened = 0;
    ids.get("details")!.hidden = true;
    const doc = {
      body: { setAttribute() {} },
      querySelector(selector: string) {
        return ids.get(selector.slice(1)) ?? null;
      },
      querySelectorAll() {
        return [];
      },
    } as unknown as Document;
    const api = {
      storage: {
        local: {
          get: async () => ({
            savedReport: {
              html: `<p>${UPLOAD_HISTORY_UNREAD}</p>`,
              markdown: "",
              json: "{}",
              channel: "@fictional",
              summary: "✓ @fictional · 4 videos · 2 min",
              log: "Read transcript 1 of 1.\n",
            },
          }),
          set: async () => undefined,
          clear: async () => undefined,
        },
      },
      tabs: { query: async () => [], create: async () => ({ id: 1 }), update: async () => ({}), get: async () => ({ status: "complete" }), remove: async () => undefined, sendMessage: async () => ({ reason: "no transcript button" }), onActivated: { addListener() {} }, onUpdated: { addListener() {} } },
      runtime: { id: "ext", getURL: (path: string) => path, openOptionsPage() { optionsOpened += 1; }, onMessage: { addListener() {} } },
      action: { onClicked: { addListener() {} } },
    } as unknown as ExtensionApi;
    bootPanel(doc, api);
    const until = Date.now() + 2000;
    while (ids.get("partial")!.hidden && Date.now() < until) await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(ids.get("partial")!.hidden, false);
    assert.equal(ids.get("channel")!.value, "@fictional");
    assert.equal(ids.get("summary")!.textContent, "✓ @fictional · 4 videos · 2 min");
    assert.equal(ids.get("progress")!.textContent, "Read transcript 1 of 1.\n");
    assert.equal(ids.get("details")!.hidden, false);
    assert.equal(ids.get("add-key")!.hidden, false);
    ids.get("add-key")!.dispatch("click");
    assert.equal(optionsOpened, 1);
  });
  it("hides the add-key button when a key is already saved", async () => {
    const ids = new Map<string, Fake>();
    for (const id of ["channel", "progress", "status", "actions", "report", "run", "ask", "clear", "clear-confirm", "clear-yes", "filled", "running", "step", "bar", "meter", "details", "summary", "partial", "try-again", "why", "why-text", "add-key"]) ids.set(id, fake());
    ids.get("partial")!.hidden = true;
    let optionsOpened = 0;
    ids.get("details")!.hidden = true;
    const doc = {
      body: { setAttribute() {} },
      querySelector(selector: string) {
        return ids.get(selector.slice(1)) ?? null;
      },
      querySelectorAll() {
        return [];
      },
    } as unknown as Document;
    const api = {
      storage: {
        local: {
          get: async () => ({
            [API_KEY_STORAGE_KEY]: "AIzaFictionalKey0000000000000000000000",
            savedReport: {
              html: `<p>${UPLOAD_HISTORY_UNREAD}</p>`,
              markdown: "",
              json: "{}",
              channel: "@fictional",
              summary: "✓ @fictional · 4 videos · 2 min",
              log: "Read transcript 1 of 1.\n",
            },
          }),
          set: async () => undefined,
          clear: async () => undefined,
        },
      },
      tabs: { query: async () => [], create: async () => ({ id: 1 }), update: async () => ({}), get: async () => ({ status: "complete" }), remove: async () => undefined, sendMessage: async () => ({ reason: "no transcript button" }), onActivated: { addListener() {} }, onUpdated: { addListener() {} } },
      runtime: { id: "ext", getURL: (path: string) => path, openOptionsPage() { optionsOpened += 1; }, onMessage: { addListener() {} } },
      action: { onClicked: { addListener() {} } },
    } as unknown as ExtensionApi;
    bootPanel(doc, api);
    const until = Date.now() + 2000;
    while (ids.get("partial")!.hidden && Date.now() < until) await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(ids.get("partial")!.hidden, false);
    assert.equal(ids.get("add-key")!.hidden, true);
  });

  it("installs the report after the frame is shown", () => {
    const queue: Array<() => void> = [];
    let hidden = true;
    let src = "";
    const frame = {
      get hidden() {
        return hidden;
      },
      set hidden(value: boolean) {
        hidden = value;
      },
      get src() {
        return src;
      },
      set src(value: string) {
        if (hidden) throw new Error("src while hidden");
        src = value;
      },
      offsetWidth: 360,
      ownerDocument: {
        defaultView: {
          requestAnimationFrame(cb: () => void) {
            queue.push(cb);
            return queue.length;
          },
        },
      },
    } as unknown as HTMLIFrameElement;
    assignReportFrame(frame, "<h1>Fictional harbour</h1>");
    assert.equal(hidden, false);
    assert.equal(src, "");
    queue.shift()?.();
    queue.shift()?.();
    assert.match(src, /^report\.html\?r=\d+$/);
    assert.equal(reportInFrame(frame), "<h1>Fictional harbour</h1>");

    hidden = true;
    src = "";
    assignReportFrame(frame, "<h1>Later</h1>");
    assert.equal(src, "");
    cancelReportPaint();
    hidden = true;
    queue.shift()?.();
    queue.shift()?.();
    assert.equal(src, "");
    assert.equal(hidden, true);
    assert.equal(reportInFrame(frame), "<h1>Fictional harbour</h1>");
  });

  it("sends the report only to its own frame or the tab it opened", () => {
    const posted: Array<{ to: string; message: unknown }> = [];
    const win = (name: string) => ({ postMessage: (message: unknown) => posted.push({ to: name, message }) });
    const inner = win("frame");
    let src = "";
    const frame = {
      hidden: false,
      offsetWidth: 360,
      contentWindow: inner,
      get src() {
        return src;
      },
      set src(value: string) {
        src = value;
      },
    } as unknown as HTMLIFrameElement;
    assignReportFrame(frame, "<h1>Fictional harbour</h1>");
    assert.equal(answerReportReady(frame, win("stranger")), false);
    assert.equal(answerReportReady(frame, inner), true);
    assert.deepEqual(posted, [{ to: "frame", message: { type: "unbox-report-html", html: "<h1>Fictional harbour</h1>" } }]);

    const tab = win("tab");
    openReportTab("<h1>Full report</h1>", (url) => {
      assert.equal(url, "report.html");
      return tab as unknown as Window;
    });
    assert.equal(answerReportReady(frame, tab), true);
    assert.equal(answerReportReady(frame, tab), false);
    assert.deepEqual(posted[1], { to: "tab", message: { type: "unbox-report-html", html: "<h1>Full report</h1>" } });

    clearReportFrame(frame);
    assert.equal(src, "about:blank");
    assert.equal(answerReportReady(frame, inner), false);
  });

  it("writes the report page once, and only from the panel", () => {
    let listener: ((event: { source: unknown; data: unknown }) => void) | undefined;
    const sent: unknown[] = [];
    const host = { postMessage: (message: unknown) => sent.push(message) };
    const written: string[] = [];
    startReportPage({ host, listen: (cb) => (listener = cb), write: (html) => written.push(html) });
    assert.deepEqual(sent, [{ type: "unbox-report-ready" }]);
    listener?.({ source: {}, data: { type: "unbox-report-html", html: "<h1>Not the panel</h1>" } });
    listener?.({ source: host, data: { type: "unbox-report-copy", html: "<h1>Wrong type</h1>" } });
    listener?.({ source: host, data: { type: "unbox-report-html", html: "<h1>Fictional harbour</h1>" } });
    listener?.({ source: host, data: { type: "unbox-report-html", html: "<h1>Second</h1>" } });
    assert.deepEqual(written, ["<h1>Fictional harbour</h1>"]);
  });

  it("keeps the partial banner sentence in the panel", () => {
    const panel = readFileSync("extension/panel.html", "utf8");
    assert.equal(panel.includes(PARTIAL_BANNER), true);
    assert.match(panel, /<button type="button" class="text-btn" id="add-key" data-i18n="addKey">Add a free API key<\/button>/);
    assert.equal(panel.includes("New breakdown"), true);
    assert.equal(panel.includes('id="intro"'), true);
    assert.equal(panel.includes("position: absolute"), true);
    assert.equal(panel.includes("#partial { border-color: var(--err);"), false);
    assert.equal(panel.includes('class="text-btn" id="cancel"'), true);
    const statusAt = panel.indexOf('id="status"');
    const againAt = panel.indexOf('id="try-again"');
    const detailsAt = panel.indexOf('id="details"');
    const progressAt = panel.indexOf('id="progress"');
    assert.ok(statusAt < againAt && againAt < detailsAt && detailsAt < progressAt);
    assert.equal(panel.includes('id="retry"'), true);
    assert.equal(panel.includes("icon-32.png"), true);
    assert.equal(/udify/i.test(panel), false);
  });
});

describe("extension icon", () => {
  it("ships concept B at every manifest size", () => {
    const manifest = JSON.parse(readFileSync("extension/manifest.json", "utf8")) as {
      icons: Record<string, string>;
      action: { default_icon: Record<string, string> };
    };
    assert.deepEqual(manifest.icons, {
      "16": "icon-16.png",
      "32": "icon-32.png",
      "48": "icon-48.png",
      "128": "icon-128.png",
    });
    assert.deepEqual(manifest.action.default_icon, { "16": "icon-16.png", "32": "icon-32.png" });
    const files = new Set([...Object.values(manifest.icons), ...Object.values(manifest.action.default_icon)]);
    for (const file of files) {
      const path = `design/store/${file}`;
      assert.equal(existsSync(path), true, path);
      const png = readPng(readFileSync(path));
      const size = Number(file.match(/\d+/)?.[0]);
      assert.equal(png.width, size, file);
      assert.equal(png.height, size, file);
      assert.equal(png.corners.every((pixel) => pixel[3] === 0), true, `${file} corner`);
      assert.equal(png.breakout, true, `${file} gold bar`);
    }
  });
});

interface Fake {
  value: string;
  hidden: boolean;
  textContent: string;
  style: { width: string };
  dataset: Record<string, string>;
  addEventListener(type: string, cb: (event: { preventDefault(): void }) => void): void;
  dispatch(type: string): void;
  setAttribute(name: string, value: string): void;
  getAttribute(name: string): string | undefined;
}

function fake(): Fake {
  const listeners = new Map<string, Array<(event: { preventDefault(): void }) => void>>();
  const attrs: Record<string, string> = {};
  return {
    value: "",
    hidden: false,
    textContent: "",
    style: { width: "" },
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

function paeth(left: number, up: number, upLeft: number): number {
  const estimate = left + up - upLeft;
  const dl = Math.abs(estimate - left);
  const du = Math.abs(estimate - up);
  const dul = Math.abs(estimate - upLeft);
  if (dl <= du && dl <= dul) return left;
  if (du <= dul) return up;
  return upLeft;
}

function readPng(bytes: Buffer): { width: number; height: number; corners: number[][]; breakout: boolean } {
  let pos = 8;
  let width = 0;
  let height = 0;
  const idat: Buffer[] = [];
  while (pos < bytes.length) {
    const length = bytes.readUInt32BE(pos);
    const type = bytes.toString("ascii", pos + 4, pos + 8);
    const chunk = bytes.subarray(pos + 8, pos + 8 + length);
    pos += 12 + length;
    if (type === "IHDR") {
      width = chunk.readUInt32BE(0);
      height = chunk.readUInt32BE(4);
      assert.equal(chunk[9], 6);
    } else if (type === "IDAT") idat.push(chunk);
  }
  const raw = inflateSync(Buffer.concat(idat));
  const rowBytes = width * 4;
  let source = 0;
  const prev = Buffer.alloc(rowBytes);
  const rows: Buffer[] = [];
  for (let y = 0; y < height; y++) {
    const filter = raw[source]!;
    source += 1;
    const row = Buffer.from(raw.subarray(source, source + rowBytes));
    source += rowBytes;
    for (let x = 0; x < rowBytes; x++) {
      const left = x >= 4 ? row[x - 4]! : 0;
      const up = prev[x]!;
      const upLeft = x >= 4 ? prev[x - 4]! : 0;
      if (filter === 1) row[x] = (row[x]! + left) & 255;
      else if (filter === 2) row[x] = (row[x]! + up) & 255;
      else if (filter === 3) row[x] = (row[x]! + Math.floor((left + up) / 2)) & 255;
      else if (filter === 4) row[x] = (row[x]! + paeth(left, up, upLeft)) & 255;
    }
    prev.set(row);
    rows.push(Buffer.from(row));
  }
  const at = (x: number, y: number) => [...rows[y]!.subarray(x * 4, x * 4 + 4)];
  let breakout = false;
  for (let y = 0; y < height && !breakout; y++) {
    for (let x = 0; x < width; x++) {
      const pixel = at(x, y);
      if (pixel[3]! > 200 && pixel[0]! > 200 && pixel[1]! > 140 && pixel[1]! < 210 && pixel[2]! < 120) breakout = true;
    }
  }
  return { width, height, corners: [at(0, 0), at(width - 1, 0), at(0, height - 1), at(width - 1, height - 1)], breakout };
}
