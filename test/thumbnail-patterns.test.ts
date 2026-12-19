// Channels and videos are invented. No real channel, video or thumbnail is used: thumbnail measures are numbers
// written by the test, and the one picture is drawn in code.
// Spec: design/specs/2026-12-07-thumbnail-patterns.md (tests 1-8), design/specs/2026-12-07-html-report.md
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import jpeg from "jpeg-js";
import { attachThumbnailHashes } from "../src/ingest/thumbnails.ts";
import { buildReport } from "../src/report/build.ts";
import { buildCard, cardText, renderCardSvg } from "../src/report/card.ts";
import { renderHtml } from "../src/report/html.ts";
import { thumbnailPart } from "../src/signals/thumbnails.ts";
import { renderMarkdown, teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-01T00:00:00Z");
const wob = (j: number) => 1 + (((j * 37) % 11) - 5) / 100;
type Thumb = NonNullable<Video["thumbnail"]>;

/** A 64-bit hash, as 16 hex, from a fixed seed: unrelated seeds are about 32 bits apart. */
function hashOf(seed: number): string {
  let s = (seed * 2654435761) >>> 0;
  let out = "";
  for (let i = 0; i < 16; i++) {
    s = (s * 1103515245 + 12345) >>> 0;
    out += ((s >>> 16) & 15).toString(16);
  }
  return out;
}
/** The base hash with `bits` low bits flipped: a member of the same family. */
const near = (base: string, bits: number) => (BigInt(`0x${base}`) ^ ((1n << BigInt(bits)) - 1n)).toString(16).padStart(16, "0");

const thumb = (over: Partial<Thumb> = {}): Thumb => ({ hash: hashOf(1), brightness: 0.5, contrast: 0.4, hues: [{ name: "blue", share: 0.4 }], textShare: 0.02, largestShare: 0.1, ...over });

/** n long-form videos, newest first; j = 0 is the oldest. */
const channel = (n: number, views: (j: number) => number, t: (j: number) => Thumb | undefined): ChannelSnapshot => ({
  channel: { id: "UCfictional0000000000000", title: "Fictional Workshop" },
  source: "youtube-data-api",
  fetchedAt: new Date(NOW).toISOString(),
  videos: Array.from({ length: n }, (_, i): Video => {
    const j = n - 1 - i;
    const th = t(j);
    return { id: `vid${String(j).padStart(8, "0")}`, title: `Fictional video ${j}`, durationSeconds: 700, views: views(j), publishedAt: new Date(NOW - (40 + 7 * i) * DAY).toISOString(), ...(th ? { thumbnail: th, thumbnailHash: th.hash } : {}) };
  }),
});

const TOP = new Set([10, 17, 24, 31, 38, 45]);
const topViews = (j: number) => Math.round((TOP.has(j) ? 50_000 : 10_000) * wob(j));
// Every thumbnail its own layout; top videos and 4 others use large text.
const textChannel = channel(60, topViews, (j) => thumb({ hash: hashOf(100 + j), textShare: TOP.has(j) || j % 15 === 3 ? 0.4 : 0.02, brightness: 0.4 + (j % 5) * 0.05 }));

test("test 2: one layout on a flat channel gives a Change line and no top-vs-rest trait", () => {
  const base = hashOf(7);
  const flat = channel(40, (j) => Math.round(5_000 * wob(j)), (j) => thumb({ hash: near(base, j % 4) }));
  const t = teardownChannel(flat, { now: NOW });
  assert.equal(t.thumbnails.families.length, 1);
  assert.equal(t.thumbnails.families[0]!.videos.length, 40);
  assert.equal(t.topVsRest.traits.filter((x) => x.reported).length, 0);
  const r = buildReport(t);
  const line = r.change.find((l) => l.id === "thumb-family");
  assert.ok(line);
  assert.equal(line.text, "Thumbnail family (same layout by perceptual hash)");
  assert.deepEqual(line.count, [40, 40]);
  assert.equal(line.evidence.length, 10);
  assert.equal(line.more, 30);
  assert.match(cardText(buildCard(r)), /Thumbnail family \(same layout by perceptual hash\) · 40 of 40/);
});

test("a family under half of the thumbnails is not a Change line", () => {
  const base = hashOf(7);
  const mixed = channel(40, (j) => Math.round(5_000 * wob(j)), (j) => thumb({ hash: j < 15 ? near(base, j % 4) : hashOf(300 + j) }));
  const t = teardownChannel(mixed, { now: NOW });
  assert.equal(t.thumbnails.families[0]!.videos.length, 15);
  assert.equal(buildReport(t).change.some((l) => l.id === "thumb-family"), false);
});

test("test 3: below the minimum, Not measured with the count", () => {
  const few = channel(30, (j) => Math.round(5_000 * wob(j)), (j) => (j < 7 ? thumb({ hash: hashOf(j) }) : undefined));
  const t = teardownChannel(few, { now: NOW });
  assert.equal(t.thumbnails.measured, false);
  assert.match(renderMarkdown(t), /## Thumbnails\n\nNot measured: 7 thumbnails could be read, 10 needed\./);
  const nm = buildReport(t).notMeasured.find((x) => x.code === "few-thumbnails");
  assert.ok(nm);
  assert.equal(nm.reason, "7 thumbnails could be read, 10 needed");
  assert.equal(t.topVsRest.traits.some((x) => x.id.startsWith("thumb-")), false);
});

test("test 4: large text more common among top videos is reported and reaches Keep", () => {
  const t = teardownChannel(textChannel, { now: NOW });
  const x = t.topVsRest.traits.find((y) => y.id === "thumb-text");
  assert.ok(x?.reported, "thumb-text reported");
  assert.deepEqual(x.top, [6, 6]);
  const keep = buildReport(t).keep.find((l) => l.id === "trait:thumb-text");
  assert.ok(keep);
  assert.equal(keep.text, "Large text on the thumbnail (estimated)");
  assert.match(renderMarkdown(t), /Thumbnails measured: 60 of 60\. Largest family: none\. Large text \(estimated\): 10 of 60\./);
});

test("test 5: brightness is relative to the channel: all-dark thumbnails do not make top videos 'darker'", () => {
  const dark = channel(60, topViews, (j) => thumb({ hash: hashOf(100 + j), brightness: TOP.has(j) ? 0.08 : 0.12 }));
  const t = teardownChannel(dark, { now: NOW });
  assert.equal(t.topVsRest.traits.find((y) => y.id === "thumb-dark")?.reported ?? false, false);
});

test("test 6: videos without a thumbnail are left out of each trait's counts", () => {
  const holes = channel(60, topViews, (j) => (j === 10 || [1, 2, 4, 5, 6].includes(j) ? undefined : thumb({ hash: hashOf(100 + j), textShare: TOP.has(j) ? 0.4 : 0.02 })));
  const t = teardownChannel(holes, { now: NOW });
  const x = t.topVsRest.traits.find((y) => y.id === "thumb-text")!;
  assert.equal(x.top[1], t.topVsRest.top - 1);
  assert.equal(x.rest[1], t.topVsRest.rest - [1, 2, 4, 5, 6].filter((j) => t.usualLevel.videos.some((v) => v.id === `vid${String(j).padStart(8, "0")}`)).length);
  assert.equal(t.thumbnails.read, 54);
});

test("test 7: agent labels are marked judgment; without labels a Not measured line asks for an agent", () => {
  const labels = Object.fromEntries([...Array(60).keys()].map((j) => [`vid${String(j).padStart(8, "0")}`, TOP.has(j) ? ["face" as const] : ["map" as const]]));
  const t = teardownChannel(textChannel, { now: NOW, thumbnailLabels: labels });
  const face = t.topVsRest.traits.find((y) => y.id === "thumb-label:face");
  assert.ok(face);
  assert.equal(face.judgment, true);
  assert.ok(face.reported);
  const keep = buildReport(t).keep.find((l) => l.id === "trait:thumb-label:face");
  assert.equal(keep?.kind, "judgment");
  assert.match(renderMarkdown(t), /- Thumbnail shows: face: .*· judgment/);
  assert.equal(buildReport(t).notMeasured.some((x) => x.code === "needs-agent"), false);

  const plain = teardownChannel(textChannel, { now: NOW });
  assert.match(renderMarkdown(plain), /What the thumbnails show was not labelled\./);
  assert.ok(buildReport(plain).notMeasured.some((x) => x.code === "needs-agent"));
});

test("test 8: same measures, same families and traits", () => {
  const base = hashOf(9);
  const s = channel(40, topViews, (j) => thumb({ hash: j % 2 ? near(base, j % 5) : hashOf(500 + j) }));
  assert.deepEqual(thumbnailPart(s).part, thumbnailPart(s).part);
  assert.deepEqual(thumbnailPart(s).traits.map((t) => t.id), thumbnailPart(s).traits.map((t) => t.id));
});

test("test 1: no image in any output", () => {
  const t = teardownChannel(textChannel, { now: NOW });
  const md = renderMarkdown(t);
  const r = buildReport(t);
  const outs = [md, JSON.stringify(t), JSON.stringify(r), renderHtml(r, { markdown: md }), renderCardSvg(buildCard(r)), cardText(buildCard(r))];
  for (const o of outs) {
    assert.doesNotMatch(o, /data:image/);
    assert.doesNotMatch(o, /i\.ytimg\.com/);
    assert.doesNotMatch(o, /\xff\xd8\xff|RIFF....WEBP/);
    assert.doesNotMatch(o, /[A-Za-z0-9+/=]{200,}/);
    assert.doesNotMatch(o, /<image/);
  }
});

test("ingest: the picture is cached for 7 days and measured from the cache on the next run", async () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-thumbs-"));
  const prev = process.env.UNBOX_CACHE_DIR;
  process.env.UNBOX_CACHE_DIR = dir;
  try {
    const px = new Uint8Array(320 * 180 * 4);
    for (let i = 0; i < 320 * 180; i++) px.set(i % 320 < 160 ? [20, 40, 200, 255] : [240, 240, 240, 255], i * 4);
    const bytes = new Uint8Array(jpeg.encode({ data: px, width: 320, height: 180 }, 90).data);
    const snap: ChannelSnapshot = { channel: { id: "UCfictional0000000000000", title: "Fictional" }, source: "rss", videos: [{ id: "abcdefghijk", title: "One" }] };
    let asked = 0;
    const first = await attachThumbnailHashes(snap, async () => (asked++, bytes), { cache: true, now: NOW });
    assert.equal(asked, 1);
    const m = first.videos[0]!.thumbnail!;
    assert.ok(m && m.hash === first.videos[0]!.thumbnailHash);
    assert.ok(m.brightness > 0 && m.brightness < 1);
    assert.ok(existsSync(join(dir, "thumbnails", "abcdefghijk.jpg")));
    const second = await attachThumbnailHashes(snap, async () => (asked++, null), { cache: true, now: NOW });
    assert.equal(asked, 1, "read from the cache, not from YouTube");
    assert.deepEqual(second.videos[0]!.thumbnail, m);
    // Without the cache flag nothing is written.
    const other = mkdtempSync(join(tmpdir(), "unbox-thumbs-"));
    process.env.UNBOX_CACHE_DIR = other;
    await attachThumbnailHashes(snap, async () => bytes);
    assert.equal(existsSync(join(other, "thumbnails")) && readdirSync(join(other, "thumbnails")).length > 0, false);
  } finally {
    if (prev === undefined) delete process.env.UNBOX_CACHE_DIR;
    else process.env.UNBOX_CACHE_DIR = prev;
  }
});

test("a malformed measurement in a snapshot file counts as not measured", () => {
  const s = channel(30, (j) => Math.round(5_000 * wob(j)), (j) => thumb({ hash: hashOf(100 + j) }));
  (s.videos[0] as { thumbnail: unknown }).thumbnail = { hash: "nope", brightness: "x" };
  const t = teardownChannel(s, { now: NOW });
  assert.equal(t.thumbnails.read, 29);
  assert.equal(t.topVsRest.traits.find((x) => x.id === "thumb-text")?.top[1] ?? 0, 0);
});

test("a corrupt cached picture is read again once", async () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-thumbs-"));
  const prev = process.env.UNBOX_CACHE_DIR;
  process.env.UNBOX_CACHE_DIR = dir;
  try {
    mkdirSync(join(dir, "thumbnails"), { recursive: true });
    writeFileSync(join(dir, "thumbnails", "abcdefghijk.jpg"), new Uint8Array(64).fill(7));
    const px = new Uint8Array(320 * 180 * 4).fill(200);
    const bytes = new Uint8Array(jpeg.encode({ data: px, width: 320, height: 180 }, 90).data);
    let asked = 0;
    const snap: ChannelSnapshot = { channel: { id: "UCfictional0000000000000", title: "Fictional" }, source: "rss", videos: [{ id: "abcdefghijk", title: "One" }] };
    const out = await attachThumbnailHashes(snap, async () => (asked++, bytes), { cache: true, now: NOW });
    assert.equal(asked, 1);
    assert.ok(out.videos[0]!.thumbnail);
  } finally {
    if (prev === undefined) delete process.env.UNBOX_CACHE_DIR;
    else process.env.UNBOX_CACHE_DIR = prev;
  }
});

test("an empty labels file still asks for an agent", () => {
  const t = teardownChannel(textChannel, { now: NOW, thumbnailLabels: {} });
  assert.ok(buildReport(t).notMeasured.some((x) => x.code === "needs-agent"));
});

test("the CLI refuses a labels file with a label outside the list", () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-labels-"));
  const file = join(dir, "labels.json");
  writeFileSync(file, JSON.stringify({ vid00000001: ["sunset"] }));
  const r = spawnSync(process.execPath, ["src/cli.ts", "channel", "--from", "examples/channels/outliers-channel.json", "--thumbnail-labels", file], { encoding: "utf8", env: { ...process.env, UNBOX_CACHE_DIR: dir } });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /is not a thumbnail labels file/);
});
