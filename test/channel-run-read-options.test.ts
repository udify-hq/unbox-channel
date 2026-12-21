// Fictional channels and pages only. Spec: design/specs/2026-12-21-extension-compare-mine-video.md (#253).
// The extension compares channels with its own page reader and key, not the CLI's environment.
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { runChannelCommand } from "../src/channel-run.ts";

const feed = (id: string, title: string) =>
  `<feed><yt:channelId>${id}</yt:channelId><title>${title}</title>` +
  Array.from({ length: 3 }, (_, i) => `<entry><yt:videoId>${id.slice(2, 10)}00${i}</yt:videoId><title>${title} story ${i}</title><published>2026-0${i + 1}-01T10:00:00+00:00</published><media:group><media:description>Fictional</media:description><media:community><media:statistics views="${1000 + i}"/></media:community></media:group></entry>`).join("") +
  "</feed>";

test("channel compare reads with the caller's page reader and reports progress to the caller", async () => {
  process.env.UNBOX_CACHE_DIR = mkdtempSync(join(tmpdir(), "unbox-compare-read-"));
  const a = "UCaaaaaaaaaaaaaaaaaaaaaa";
  const b = "UCbbbbbbbbbbbbbbbbbbbbbb";
  const asked: string[] = [];
  const progress: string[] = [];
  const fetcher = async (url: string) => {
    asked.push(url);
    const id = /channel_id=(UC\w+)/.exec(url)?.[1];
    const body = id === a ? feed(a, "Fictional Harbour") : id === b ? feed(b, "Fictional Orchard") : "";
    return { ok: body !== "", status: body ? 200 : 404, text: async () => body };
  };
  const run = await runChannelCommand({
    files: [],
    refs: [a, b],
    top: undefined,
    lang: "vi",
    thumbnailLabelsPath: undefined,
    json: false,
    fetcher,
    read: { fetcher, history: false, frames: false, comments: false, onProgress: (line) => progress.push(line) },
  });
  assert.equal(run.status, 0, run.status === 2 ? run.stderr : "");
  if (run.status !== 0) return;
  assert.deepEqual(run.items.map((item) => item.teardown.channel.title), ["Fictional Harbour", "Fictional Orchard"]);
  assert.ok(asked.some((url) => url.includes(`channel_id=${a}`)));
  assert.ok(asked.some((url) => url.includes(`channel_id=${b}`)));
  assert.match(run.stdout, /seen in/);
});
