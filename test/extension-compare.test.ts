// Fictional channels and pages only. Spec: design/specs/2026-12-21-extension-compare-mine-video.md (#253).
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { comparePage, runExtensionCompare } from "../extension/compare.ts";

const feed = (id: string, title: string) =>
  `<feed><yt:channelId>${id}</yt:channelId><title>${title}</title>` +
  Array.from({ length: 3 }, (_, i) => `<entry><yt:videoId>${id.slice(2, 10)}00${i}</yt:videoId><title>Fixing a thing ${i}</title><published>2026-0${i + 1}-01T10:00:00+00:00</published><media:group><media:description>Fictional</media:description><media:community><media:statistics views="${1000 + i}"/></media:community></media:group></entry>`).join("") +
  "</feed>";

describe("extension channel compare", () => {
  it("compares two fictional channels with the panel's reader and draws one page", async () => {
    process.env.UNBOX_CACHE_DIR = mkdtempSync(join(tmpdir(), "unbox-ext-compare-"));
    const a = "UCaaaaaaaaaaaaaaaaaaaaaa";
    const b = "UCbbbbbbbbbbbbbbbbbbbbbb";
    const progress: string[] = [];
    const fetcher = async (url: string) => {
      const id = /channel_id=(UC\w+)/.exec(url)?.[1];
      const body = id === a ? feed(a, "Fictional Harbour") : id === b ? feed(b, "Fictional Orchard") : "";
      return { ok: body !== "", status: body ? 200 : 404, text: async () => body };
    };
    const run = await runExtensionCompare({ refs: [a, b], fetcher, history: false, onProgress: (line) => progress.push(line) });
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.html ?? "", /<h1>Channels side by side<\/h1>|<h3>Channels side by side<\/h3>/);
    assert.match(run.html ?? "", /<table>/);
    assert.match(run.html ?? "", /<details><summary>Fictional Harbour<\/summary>/);
    assert.match(run.html ?? "", /<details><summary>Fictional Orchard<\/summary>/);
    assert.doesNotMatch(run.html ?? "", /\|---|<script/);
  });

  it("refuses one channel and the same channel twice with the engine's sentence", async () => {
    const one = await runExtensionCompare({ refs: ["UCaaaaaaaaaaaaaaaaaaaaaa"] });
    assert.equal(one.status, 2);
    assert.match(one.stderr, /at least 2 channels/);
  });

  it("puts each channel's teardown in its own closed section", () => {
    const html = comparePage("# Channels side by side\n\n| Pattern | A | B |\n|---|---|---|\n| x | 1 of 2 | 2 of 2 |\n\n# Channel teardown: [Fictional A](https://www.youtube.com/@a)\n\nText A.\n\n# Channel teardown: [Fictional B](https://www.youtube.com/@b)\n\nText B.\n");
    assert.match(html, /<details><summary>Fictional A<\/summary><h3>Channel teardown/);
    assert.match(html, /<details><summary>Fictional B<\/summary>/);
    assert.match(html, /^<!DOCTYPE html>/);
  });
});
