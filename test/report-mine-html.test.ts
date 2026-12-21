// Fictional channels only. Spec: design/specs/2026-12-21-extension-compare-mine-video.md (My channel, amended 2026-12-21). PRD R9.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { runBreakdownCommand } from "../src/breakdown-run.ts";
import { snapshotBreakdownInput } from "../extension/run.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const reference = JSON.parse(readFileSync(new URL("../examples/channels/outliers-channel.json", import.meta.url), "utf8")) as ChannelSnapshot;
const DAY = 86_400_000;
const NOW = Date.parse(reference.fetchedAt ?? "2026-11-30T00:00:00Z");

function mineChannel(n: number): ChannelSnapshot {
  return {
    channel: { id: "UCfictionalMineBench00001", title: "Fictional Mine Bench", handle: "fictional-mine-bench" },
    source: "file",
    fetchedAt: new Date(NOW).toISOString(),
    videos: Array.from({ length: n }, (_, i): Video => ({
      id: `mine${String(i).padStart(7, "0")}`,
      title: `Fixing a lamp base ${i}`,
      durationSeconds: 540 + (i % 4) * 60,
      views: 900 + i * 10,
      publishedAt: new Date(NOW - (40 + 10 * i) * DAY).toISOString(),
    })),
  };
}

const sheet = (html: string, lang: "en" | "vi"): string => (lang === "en" ? html.slice(html.indexOf('<div class="en"'), html.indexOf('<div class="vi"')) : html.slice(html.indexOf('<div class="vi"'), html.indexOf("<script>")));
const section = (html: string, lang: "en" | "vi"): string => {
  const part = sheet(html, lang);
  const at = part.indexOf(`id="mine-${lang}"`);
  return at < 0 ? "" : part.slice(at, part.indexOf("</details>", at));
};

let previous: string | undefined;
before(() => {
  previous = process.env.UNBOX_CACHE_DIR;
  process.env.UNBOX_CACHE_DIR = mkdtempSync(join(tmpdir(), "unbox-mine-html-"));
});
after(() => {
  if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
  else process.env.UNBOX_CACHE_DIR = previous;
});

async function report(extra: Partial<Parameters<typeof runBreakdownCommand>[0]>): Promise<{ html: string; stderr: string }> {
  const run = await runBreakdownCommand({ ...snapshotBreakdownInput(reference), ...extra });
  assert.equal(run.status, 0, run.stderr);
  assert.ok(run.reportPath);
  return { html: readFileSync(run.reportPath, "utf8"), stderr: run.stderr };
}

describe("Your channel in the HTML report", () => {
  it("shows the measured rows next to this channel's range, in English and Vietnamese", async () => {
    const { html } = await report({ mineSnapshot: mineChannel(12) });
    const en = section(html, "en");
    const vi = section(html, "vi");
    assert.match(en, /<h2>Your channel<\/h2>/);
    assert.match(en, /Fictional Mine Bench \(@fictional-mine-bench\)/);
    assert.match(en, /<th>This channel<\/th><th>Your channel<\/th>/);
    assert.match(en, /Median gap/);
    assert.match(en, /10 days · (differs|inside the reference range)/);
    assert.match(en, /This is not a score and it does not predict views\./);
    assert.match(vi, /<h2>Kênh của bạn<\/h2>/);
    assert.match(vi, /Khoảng cách giữa hai lần đăng \(trung vị\)/);
    assert.match(vi, /10 ngày · (khác|nằm trong khoảng của kênh tham chiếu)/);
    assert.match(vi, /Chưa đo ở đây: [^<]*Cách mở đầu/);
    assert.doesNotMatch(vi, /differs|inside the reference range|seen in|Median gap|Not measured/);
    assert.doesNotMatch(en + vi, /Policy:|should|copy/i);
  });

  it("says the not-measured sentence below 5 long-form videos", async () => {
    const { html } = await report({ mineSnapshot: mineChannel(3) });
    assert.match(section(html, "en"), /Not measured: 3 long-form videos, 5 needed\./);
    assert.match(section(html, "vi"), /Chưa đo: kênh của bạn có 3 video dài, cần 5\./);
    assert.doesNotMatch(section(html, "en"), /<table>/);
  });

  it("draws no section when no channel of yours was given", async () => {
    const { html } = await report({});
    assert.equal(section(html, "en"), "");
    assert.equal(html.includes("Kênh của bạn</h2>"), false);
  });

  it("says the read of your channel first, and a failed read leaves the section out and still writes the report", async () => {
    const lines: string[] = [];
    const { html, stderr } = await report({
      mineRef: "@fictional-mine-bench",
      fetcher: async () => ({ ok: false, status: 404, text: async () => "" }),
      onProgress: (line) => lines.push(line),
    });
    assert.ok(lines.includes("Also reading your channel @fictional-mine-bench.\n"));
    assert.match(stderr, /Your channel could not be read \([^)]*\)\. The report leaves it out\./);
    assert.equal(section(html, "en"), "");
  });
});
