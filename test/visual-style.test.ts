// Frames, sheets and video ids are invented. No real storyboard and no real video is used.
// Spec: design/specs/2026-12-09-visual-style.md at 7a489a7. Issue #29. Decisions 1A–10A.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import jpeg from "jpeg-js";
import { VISUAL_STYLE } from "../src/config.ts";
import { EXPLAIN } from "../src/explain.ts";
import { cachePut } from "../src/ingest/cache.ts";
import { frameCacheGet, frameCachePut, pruneFrameCache } from "../src/ingest/frame-cache.ts";
import { Refused, type PageFetcher } from "../src/ingest/pages.ts";
import { pickFullLevel, readVisualStoryboards } from "../src/ingest/visual-frames.ts";
import { parseStoryboardSpec } from "../src/ingest/storyboard.ts";
import { runBreakdownCommand } from "../src/breakdown-run.ts";
import { runVideoCommand } from "../src/video-run.ts";
import {
  FEW_VIDEOS,
  NO_CHANNEL,
  NO_LABELS_FOOTAGE,
  NO_LABELS_FRAMING,
  NO_LABELS_TEXT,
  NO_STORYBOARD,
  SPACING,
  STOPPED,
  buildVisualLines,
  buildVisualStyle,
  renderVisualMarkdown,
  visualStyleFromRead,
  type VisualLineVideo,
  type VisualStyle,
  type VisualStyleInput,
} from "../src/signals/visual-style.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const BANNED = /\b(clone|viral score|viral|safe|guaranteed|secret|formula|what works)\b|makes a video|penalis|penaliz|breaks a rule/i;
const CHANNEL = "UCfictional0000000000000";
const ALT = Array.from({ length: 12 }, (_, index) => (index % 2 === 0 ? "hash-a" : "hash-b"));
const BEATS = [{ name: "body", startSeconds: 30 }, { name: "ending", startSeconds: null as number | null }];
const PACE = "picture changes per minute, estimated from preview frames, a lower bound";

const idOf = (n: number) => `fict${String(n).padStart(7, "0")}`;

function illustrated(over: Partial<VisualStyleInput> = {}): VisualStyle {
  return buildVisualStyle({
    videoId: "fict0000001",
    title: "Fictional tape",
    channelId: CHANNEL,
    durationSeconds: 60,
    intervalSeconds: 5,
    hashes: ALT,
    beats: BEATS,
    ...over,
  });
}

function section(style: VisualStyle, name: "hook" | "body" | "ending") {
  const found = style.sections.find((item) => item.name === name);
  assert.ok(found, name);
  return found;
}

function videoLine(n: number, label?: { footage?: string; framing?: string; textRole?: string }, hue?: string): VisualLineVideo {
  const id = idOf(n);
  return {
    videoId: id,
    title: `Fictional tape ${n}`,
    style: buildVisualStyle({
      videoId: id,
      title: `Fictional tape ${n}`,
      channelId: CHANNEL,
      durationSeconds: 60,
      intervalSeconds: 5,
      hashes: ALT,
      beats: BEATS,
      ...(hue !== undefined ? { frames: [{ index: 0, hues: [{ name: hue, share: 1 }] }] } : {}),
      ...(label !== undefined ? { labels: [{ index: 0, ...label }] } : {}),
    }),
  };
}

function unmeasured(n: number): VisualLineVideo {
  const id = idOf(n);
  return { videoId: id, title: `Fictional tape ${n}`, style: buildVisualStyle({ videoId: id, title: `Fictional tape ${n}` }) };
}

function specFor(id: string, intervalMs: number, count: number, cols: number, rows: number, width = 64, height = 36): string {
  return `https://i.ytimg.com/sb/${id}/storyboard3_L$L/$N.jpg?sqp=q|${width}#${height}#${count}#${cols}#${rows}#${intervalMs}#M$M#ok`;
}

function watchHtml(id: string, spec: string): string {
  return `var ytInitialPlayerResponse = ${JSON.stringify({
    videoDetails: { videoId: id, title: "Fictional tape", lengthSeconds: "60" },
    storyboards: { playerStoryboardSpecRenderer: { spec } },
  })};`;
}

function sheet(seed: number): Uint8Array {
  const [w, h] = [128, 72];
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const cell = (y >= 36 ? 2 : 0) + (x >= 64 ? 1 : 0);
      const p = (y * w + x) * 4;
      data[p] = data[p + 1] = data[p + 2] = Math.round(128 + 110 * Math.sin((x * (cell + 2 + seed)) / 17) * Math.cos((y * (seed + 3)) / (5 + cell)));
      data[p + 3] = 255;
    }
  }
  return jpeg.encode({ data, width: w, height: h }, 90).data;
}

function imageHit(bytes: Buffer): string | undefined {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "jpeg";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "png";
  if (bytes.length >= 12 && bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP") return "webp";
  const text = bytes.toString("utf8");
  if (text.includes("data:image")) return "data:image";
  if (text.includes("i.ytimg.com")) return "i.ytimg.com";
  if (/[A-Za-z0-9+/]{201,}={0,2}/.test(text)) return "base64";
  return undefined;
}

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, name.name);
    if (name.isDirectory()) out.push(...walk(path));
    else out.push(path);
  }
  return out;
}

test("explain prints the 10-second gate, the floor of 6 and the 7-day cache", () => {
  const text = EXPLAIN["visual-style"];
  assert.match(text, new RegExp(String(VISUAL_STYLE.maxIntervalSeconds)));
  assert.match(text, /not a calibrated threshold/);
  assert.match(text, /no provisional mark/);
  assert.match(text, new RegExp(String(VISUAL_STYLE.minMeasured)));
  assert.match(text, new RegExp(String(VISUAL_STYLE.cacheDays)));
  assert.match(text, /estimated from preview frames/);
  assert.match(text, /lower bound/);
  assert.match(text, /does not decode/);
  assert.match(text, /of the frames labelled/);
  assert.doesNotMatch(text, BANNED);
});

test("quiet: identical frames, no labels, no visual keep or change line", () => {
  const style = illustrated({ hashes: Array.from({ length: 12 }, () => "same") });
  const hook = section(style, "hook");
  assert.equal(hook.pace?.perMinute, 0);
  assert.equal(hook.pace?.changes, 0);
  assert.equal(hook.pace?.kind, "measured");
  const markdown = renderVisualMarkdown(style);
  assert.match(markdown, /estimated from preview frames/);
  assert.match(markdown, /lower bound/);
  assert.ok(style.notMeasured.includes(NO_LABELS_FOOTAGE));
  assert.ok(style.notMeasured.includes(NO_LABELS_FRAMING));
  assert.ok(style.notMeasured.includes(NO_LABELS_TEXT));
  assert.match(markdown, /Not measured: footage type\. No frames were labelled\./);
  assert.match(markdown, /Not measured: framing\. No frames were labelled\./);
  assert.match(markdown, /Not measured: what the text does\. No frames were labelled\./);
  const lines = buildVisualLines({ videos: [1].map((n) => ({ videoId: idOf(n), title: "Fictional tape", style })) });
  assert.equal(lines.keep.length, 0);
  assert.equal(lines.change.length, 0);
  assert.equal(JSON.stringify(lines).includes("recurrence"), false);
  assert.doesNotMatch(markdown, BANNED);
  assert.doesNotMatch(markdown, /Unbox estimate/);
});

test("no storyboard, and a short list never meets the floor of 6", () => {
  const none = buildVisualStyle({ videoId: "fict0000001", title: "Fictional tape" });
  assert.equal(none.measured, false);
  assert.deepEqual(none.notMeasured, [NO_STORYBOARD]);
  assert.equal(none.sections.length, 0);
  assert.equal(JSON.stringify(none).includes("per minute"), false);
  const markdown = renderVisualMarkdown(none);
  assert.match(markdown, new RegExp(NO_STORYBOARD.replace(/[.]/g, "\\.")));
  assert.equal(markdown.includes(PACE), false);

  const ten = buildVisualLines({ videos: [...[1, 2, 3, 4, 5].map((n) => videoLine(n)), ...[6, 7, 8, 9, 10].map(unmeasured)] });
  assert.equal(ten.notMeasured[0], "Not measured: visual style. Storyboards for 5 of 10 selected videos. 6 needed.");
  assert.ok(ten.notMeasured.includes("fict0000001: measured"));
  assert.ok(ten.notMeasured.includes(`fict0000006: ${NO_STORYBOARD}`));
  assert.equal(ten.keep.length, 0);
  assert.equal(ten.change.length, 0);

  const four = buildVisualLines({ videos: [1, 2, 3, 4].map((n) => videoLine(n, { footage: "text cards" })) });
  assert.equal(four.keep.length, 0);
  assert.equal(four.notMeasured[0], "Not measured: visual style. Storyboards for 4 of 4 selected videos. 6 needed.");

  const twenty = buildVisualLines({ videos: [...[1, 2, 3, 4, 5, 6].map((n) => videoLine(n, { footage: "text cards" })), ...Array.from({ length: 14 }, (_, index) => unmeasured(index + 7))] });
  assert.equal(twenty.measured, 6);
  assert.equal(twenty.keep[0]?.text, "Videos mostly use text cards, seen in 6 of 6 videos · recurrence high (provisional)");
});

test("frames more than 10 seconds apart are not measured, and 10 seconds still is", () => {
  const wide = illustrated({ intervalSeconds: 11 });
  assert.equal(wide.measured, false);
  assert.deepEqual(wide.notMeasured, [SPACING]);
  assert.equal(JSON.stringify(wide).includes("per minute"), false);

  const edge = illustrated({ intervalSeconds: 10, hashes: ["a", "b", "a", "b"] });
  assert.equal(edge.measured, true);
  assert.equal(section(edge, "hook").pace?.frames, 3);
  assert.equal(edge.notMeasured.includes(SPACING), false);

  const hole = illustrated({ hashes: ["a", "b", "c"], indexes: [0, 1, 4] });
  assert.equal(hole.measured, false);
  assert.deepEqual(hole.notMeasured, [SPACING]);

  const flat = buildVisualStyle({ intervalSeconds: 5, hashes: ["", "zz"], durationSeconds: 60 });
  assert.equal(section(flat, "hook").pace?.changes, 1);
});

test("lower bound: hook and body are 12 per minute, and the body does not count the crossing pair", () => {
  const style = illustrated();
  const hook = section(style, "hook");
  const body = section(style, "body");
  const ending = section(style, "ending");
  assert.equal(hook.pace?.changes, 5);
  assert.equal(hook.pace?.frames, 6);
  assert.equal(hook.pace?.perMinute, 12);
  assert.equal(body.pace?.changes, 5);
  assert.equal(body.pace?.frames, 6);
  assert.equal(body.pace?.perMinute, 12);
  assert.notEqual(body.pace?.perMinute, 14.4);
  assert.equal(ending.pace, undefined);
  assert.equal(ending.paceNote, "Not measured: editing pace for ending. The section has no read time.");
  assert.equal(ending.colourNote, undefined);
  const markdown = renderVisualMarkdown(style);
  assert.match(markdown, new RegExp(`12 ${PACE}`));
  assert.equal(style.numbers["pictureChangesPerMinute:hook"], 12);
  assert.equal(style.numbers["pictureChangesPerMinute:body"], 12);
  assert.equal(style.numbers["pictureChangesPerMinute:ending"], undefined);
});

test("judgment is counted from labelled frames, and a look is not a production claim", () => {
  const nine = buildVisualLines({ videos: [...[1, 2, 3, 4, 5, 6, 7].map((n) => videoLine(n, { footage: "text cards" })), videoLine(8), videoLine(9)] });
  const kept = nine.keep.find((line) => line.id === "visual-keep-footage-text-cards");
  assert.equal(kept?.text, "Videos mostly use text cards, seen in 7 of 9 videos · recurrence medium (provisional)");
  assert.equal(kept?.kind, "judgment");
  assert.equal(kept?.recurrence, "medium");
  assert.equal(kept?.provisional, true);
  assert.deepEqual(kept?.quotes, []);
  assert.equal(nine.change.length, 0);

  const high = buildVisualLines({ videos: [...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => videoLine(n, { footage: "text cards" })), videoLine(9), videoLine(10)] });
  assert.equal(high.keep.find((line) => line.id === "visual-keep-footage-text-cards")?.recurrence, "high");

  const quiet = buildVisualLines({ videos: [...[1, 2, 3, 4].map((n) => videoLine(n, { footage: "text cards" })), ...[5, 6, 7, 8, 9].map((n) => videoLine(n))] });
  assert.equal(quiet.keep.some((line) => line.id === "visual-keep-footage-text-cards"), false);

  const framed = buildVisualLines({ videos: [...[1, 2, 3, 4, 5].map((n) => videoLine(n, { framing: "split screen" })), ...[6, 7, 8, 9].map((n) => videoLine(n))] });
  const keepFrame = framed.keep.find((line) => line.id === "visual-keep-framing-split-screen");
  const changeFrame = framed.change.find((line) => line.id === "visual-change-framing-split-screen");
  assert.equal(keepFrame?.kind, "judgment");
  assert.equal(changeFrame?.kind, "judgment");
  assert.equal(changeFrame?.recurrence, undefined);
  assert.match(changeFrame?.text ?? "", /Split-screen framing, seen in 5 of 9 videos\. If your channel copies this, it will look like split-screen framing\./);
  assert.equal(framed.change.some((line) => line.id.startsWith("visual-change-footage")), false);

  const hue = buildVisualLines({ videos: [...[1, 2, 3, 4, 5].map((n) => videoLine(n, undefined, "blue")), ...[6, 7, 8, 9].map((n) => videoLine(n))] });
  const colour = hue.change.find((line) => line.id === "visual-change-hue-blue");
  assert.equal(colour?.kind, "measured");
  assert.match(colour?.text ?? "", /Most frames look blue, seen in 5 of 9 videos/);
  assert.equal(hue.keep.some((line) => line.text.toLowerCase().includes("blue")), false);
  const oneHue = buildVisualLines({ videos: [videoLine(1, undefined, "blue"), videoLine(2), videoLine(3), videoLine(4), videoLine(5), videoLine(6)] });
  assert.equal(oneHue.change.length, 0);

  const look = buildVisualStyle({
    videoId: "fict0000001",
    title: "Fictional tape",
    channelId: CHANNEL,
    durationSeconds: 60,
    intervalSeconds: 5,
    hashes: ALT,
    beats: BEATS,
    labels: [{ index: 0, footage: "ai-generated look" }],
  });
  const lookText = renderVisualMarkdown(look);
  assert.match(lookText, /AI-generated look, a look, 1 of 1 of the frames labelled \(judgment\)/);
  assert.doesNotMatch(lookText, /produced by|generated by a model|made by a model/i);
  const lookLines = buildVisualLines({ videos: [1, 2, 3, 4, 5, 6].map((n) => videoLine(n, { footage: "ai-generated look" })) });
  assert.match(lookLines.keep[0]?.text ?? "", /Videos mostly have an AI-generated look, a look/);
  assert.doesNotMatch(lookLines.keep[0]?.text ?? "", /produced by|generated by a model/i);

  const counted = illustrated({
    labels: [
      { index: 0, footage: "text cards" },
      { index: 0, footage: "animation" },
      { index: 1, footage: "text cards" },
      { index: 2, footage: "mascot" },
      { index: 3, framing: "close-up" },
      { index: 99, footage: "maps" },
    ],
  });
  assert.equal(counted.footage[0]?.label, "text cards");
  assert.equal(counted.footage[0]?.count, 2);
  assert.equal(counted.footage[0]?.of, 3);
  assert.equal(counted.footage.some((item) => item.label === "animation"), false);
  assert.equal(counted.framing[0]?.label, "close-up");
  assert.match(renderVisualMarkdown(counted), /2 of 3 of the frames labelled/);
  const bare = illustrated();
  assert.equal(bare.numbers["pictureChangesPerMinute:hook"], counted.numbers["pictureChangesPerMinute:hook"]);
  assert.ok(bare.notMeasured.includes(NO_LABELS_FOOTAGE));
});

test("colour and large text use the numbers passed in, and a section with none says so", () => {
  const frames = [0, 1, 2, 3, 4, 5].map((index) => ({
    index,
    brightness: index === 0 ? 10 : 30,
    contrast: 4,
    textShare: index === 0 ? 0.2 : 0.1,
    nearBlack: index === 0,
    hues: [{ name: "blue", share: 0.6 }, { name: "red", share: 0.2 }],
  }));
  const style = illustrated({ frames });
  const hook = section(style, "hook");
  assert.equal(hook.largeText?.count, 1);
  assert.equal(hook.largeText?.of, 6);
  assert.equal(hook.brightness, 160 / 6);
  assert.equal(hook.contrast, 4);
  assert.deepEqual(hook.hues, ["blue", "red"]);
  assert.equal(hook.nearBlack?.count, 1);
  const body = section(style, "body");
  assert.equal(body.largeText, undefined);
  assert.match(body.largeTextNote ?? "", /Not measured: large text for body\. No frame measurement\./);
  assert.match(body.colourNote ?? "", /Not measured: colour and brightness for body\. No frame measurement\./);
  const markdown = renderVisualMarkdown(style);
  assert.match(markdown, /large text \(estimated\), measured/);
  assert.match(markdown, /measured/);
  assert.doesNotMatch(markdown, /thumbnail/);
});

test("the function never sees a picture", () => {
  const source = readFileSync(new URL("../src/signals/visual-style.ts", import.meta.url), "utf8");
  assert.equal(/from ["'][^"']*ingest/.test(source), false);
  assert.equal(source.includes("node:fs"), false);
  assert.equal(source.includes("writeFile"), false);
  assert.equal(source.includes("Uint8Array"), false);
  const sneaky = illustrated({ frames: [{ index: 0, brightness: 1 }] });
  const body = JSON.stringify(sneaky);
  assert.equal(body.includes("data:image"), false);
  assert.equal(body.includes("i.ytimg.com"), false);
  assert.equal(body.includes("bytes"), false);
  const extraInput: VisualStyleInput = { intervalSeconds: 5, hashes: ["a", "b"] };
  const extra = buildVisualStyle({ ...extraInput, bytes: new Uint8Array([9, 9, 9]) });
  assert.equal(JSON.stringify(extra).includes("\"9\""), false);
});

test("the same input gives the same JSON", () => {
  const input: VisualStyleInput = {
    videoId: "fict0000001",
    title: "Fictional tape",
    channelId: CHANNEL,
    durationSeconds: 60,
    intervalSeconds: 5,
    hashes: ALT,
    beats: BEATS,
    frames: [{ index: 0, brightness: 3, contrast: 1, textShare: 0.2, nearBlack: false, hues: [{ name: "blue", share: 0.4 }] }],
    labels: [{ index: 1, footage: "maps", framing: "wide shot", textRole: "caption" }],
    priors: [{ videoId: "fict0000002", numbers: { "pictureChangesPerMinute:hook": 4 } }],
  };
  assert.equal(JSON.stringify(buildVisualStyle(input)), JSON.stringify(buildVisualStyle(input)));
});

test("the median uses other videos only, and four other videos leave it off", () => {
  const others = [2, 3, 4, 5, 6].map((n) => ({ videoId: idOf(n), numbers: { "pictureChangesPerMinute:hook": 2 } }));
  const four = illustrated({ priors: others.slice(0, 4) });
  assert.equal(four.medians, undefined);
  assert.equal(four.numbers["pictureChangesPerMinute:hook"], 12);
  assert.ok(four.notMeasured.includes(FEW_VIDEOS));
  assert.match(renderVisualMarkdown(four), new RegExp(`12 ${PACE}`));

  const five = illustrated({ priors: [...others, { videoId: "fict0000001", numbers: { "pictureChangesPerMinute:hook": 1000 } }] });
  assert.equal(five.medians?.["pictureChangesPerMinute:hook"], 2);
  assert.equal(five.numbers["pictureChangesPerMinute:hook"], 12);
  assert.equal(JSON.stringify(five.priors ?? []), "[]");
  const markdown = renderVisualMarkdown(five);
  assert.match(markdown, /median 2/);
  assert.equal(markdown.includes("1000"), false);
  assert.doesNotMatch(markdown, /Unbox estimate/);

  const noChannel = illustrated({ channelId: undefined });
  assert.ok(noChannel.notMeasured.includes(NO_CHANNEL));
  assert.equal(noChannel.medians, undefined);
});

test("a generated sheet older than 7 days is deleted, and a newer one is kept", () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-frames-"));
  const previous = process.env.UNBOX_CACHE_DIR;
  process.env.UNBOX_CACHE_DIR = dir;
  try {
    const now = Date.now();
    frameCachePut("fict0000001", 0, 0, new Uint8Array([1, 2, 3]), now);
    frameCachePut("fict0000002", 0, 0, new Uint8Array([4, 5, 6]), now);
    const root = join(dir, "frames", "sheets");
    const videos = readdirSync(root);
    assert.equal(videos.length, 2);
    const oldPath = join(root, videos.find((name) => name.includes("0000001")) ?? "", readdirSync(join(root, videos.find((name) => name.includes("0000001")) ?? ""))[0] ?? "");
    const newPath = join(root, videos.find((name) => name.includes("0000002")) ?? "", readdirSync(join(root, videos.find((name) => name.includes("0000002")) ?? ""))[0] ?? "");
    const eightDaysAgo = now - (VISUAL_STYLE.cacheDays + 1) * 24 * 60 * 60 * 1000;
    const twoDaysAgo = now - 2 * 24 * 60 * 60 * 1000;
    utimesSync(oldPath, new Date(eightDaysAgo), new Date(eightDaysAgo));
    utimesSync(newPath, new Date(twoDaysAgo), new Date(twoDaysAgo));
    const hashNote = join(dir, "frames", "keep.txt");
    writeFileSync(hashNote, "{\"hashes\":[\"not-a-picture\"]}");
    utimesSync(hashNote, new Date(eightDaysAgo), new Date(eightDaysAgo));
    pruneFrameCache(now);
    assert.equal(existsSync(oldPath), false);
    assert.equal(existsSync(newPath), true);
    assert.deepEqual(frameCacheGet("fict0000002", 0, 0, now), new Uint8Array([4, 5, 6]));
    assert.equal(frameCacheGet("fict0000001", 0, 0, now), undefined);
    assert.equal(existsSync(hashNote), true);
  } finally {
    if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
    else process.env.UNBOX_CACHE_DIR = previous;
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a level wider than 10 seconds is not sampled, and a fitting level is read in full", async () => {
  const tooWide = `${specFor("fict0000001", 5000, 13, 1, 1, 80, 45)}|40#22#13#13#1#20000#M$M#coarse`;
  const levels = parseStoryboardSpec(tooWide);
  assert.equal(pickFullLevel(levels), undefined);
  const urls: string[] = [];
  const skipped = await readVisualStoryboards({
    videos: [{ id: "fict0000001", storyboardSpec: tooWide }],
    images: async (url) => {
      urls.push(url);
      return sheet(1);
    },
    now: Date.now(),
    cache: false,
  });
  assert.equal(urls.length, 0);
  assert.equal(skipped.results[0]?.blocked, "spacing");
  assert.equal(visualStyleFromRead(skipped.results[0], { videoId: "fict0000001" }).notMeasured[0], SPACING);

  const fit = specFor("fict0000004", 10000, 4, 2, 2);
  const read = await readVisualStoryboards({
    videos: [{ id: "fict0000004", storyboardSpec: fit }],
    images: async (url) => {
      urls.push(url);
      return sheet(2);
    },
    now: Date.now(),
    cache: false,
  });
  assert.equal(urls.length, 1);
  assert.equal(read.results[0]?.intervalSeconds, 10);
  assert.equal(read.results[0]?.hashes?.length, 4);
  const style = visualStyleFromRead(read.results[0], { videoId: "fict0000004", durationSeconds: 60 });
  assert.equal(style.measured, true);
  assert.equal(style.notMeasured.includes(SPACING), false);
});

test("a refusal stops the read and does not fetch the third sheet", async () => {
  const seen: string[] = [];
  const read = await readVisualStoryboards({
    videos: [1, 2, 3].map((n) => ({ id: idOf(n), storyboardSpec: specFor(idOf(n), 5000, 4, 2, 2) })),
    images: async (url) => {
      seen.push(url);
      if (url.includes(idOf(2))) throw new Refused("YouTube answered HTTP 429.");
      return sheet(3);
    },
    now: Date.now(),
    cache: false,
  });
  assert.equal(read.refused, true);
  assert.equal(seen.some((url) => url.includes(idOf(1))), true);
  assert.equal(seen.some((url) => url.includes(idOf(3))), false);
  assert.equal(read.results[1]?.blocked, "refused");
  assert.equal(read.results[2]?.blocked, "refused");
  assert.equal(visualStyleFromRead(read.results[2], { videoId: idOf(3) }).notMeasured[0], STOPPED);
});

test("no report output contains image data, and sheet bytes stay in the frame cache", async () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-visual-"));
  const previous = process.env.UNBOX_CACHE_DIR;
  process.env.UNBOX_CACHE_DIR = dir;
  try {
    const id = idOf(1);
    const spec = specFor(id, 5000, 4, 2, 2);
    const pages: PageFetcher = async (url) => ({ ok: true, status: 200, text: async () => watchHtml(url.includes(id) ? id : "other", spec) });
    const images = async (url: string) => (url.includes(id) ? sheet(4) : null);
    const snapshot: ChannelSnapshot = {
      channel: { id: CHANNEL, title: "Fictional Bench" },
      source: "file",
      fetchedAt: "2026-06-01T00:00:00.000Z",
      videos: [{ id, title: "Fictional tape", durationSeconds: 600, views: 10, publishedAt: "2026-05-01T00:00:00.000Z", transcript: Array.from({ length: 20 }, (_, index) => `word${index}`).join(" ") }],
    };
    const video = await runVideoCommand({
      ref: id,
      confirm: false,
      json: true,
      snapshot,
      now: Date.parse("2026-06-01T00:00:00.000Z"),
      fetcher: pages,
      imageFetcher: images,
      cache: true,
    });
    assert.equal(video.status, 0, video.stderr);
    assert.match(video.stderr, /Read preview frames 1 of 1/);
    const markdown = await runVideoCommand({
      ref: id,
      confirm: false,
      snapshot,
      now: Date.parse("2026-06-01T00:00:00.000Z"),
      fetcher: pages,
      imageFetcher: images,
      cache: true,
    });
    assert.equal(markdown.status, 0, markdown.stderr);
    assert.match(markdown.stdout, /## Visual style/);
    assert.match(markdown.stdout, /estimated from preview frames/);

    const second = idOf(2);
    const third = idOf(3);
    const breakdownVideos: Video[] = [1, 2, 3].map((n) => ({
      id: idOf(n),
      title: `Fictional tape ${n}`,
      durationSeconds: 600,
      views: 4000 - n,
      publishedAt: "2026-05-01T00:00:00.000Z",
    }));
    const called: string[] = [];
    const breakdown = await runBreakdownCommand({
      files: [],
      refs: [],
      drop: [],
      add: [],
      confirm: false,
      json: true,
      snapshot: { ...snapshot, videos: breakdownVideos },
      now: Date.parse("2026-06-01T00:00:00.000Z"),
      fetchTranscript: async () => ({ kind: "segments", segments: [{ startSeconds: 1, text: "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty" }] }),
      fetcher: async (url) => {
        called.push(url);
        const match = url.match(/v=(fict\d+)/);
        const videoId = match?.[1] ?? id;
        return { ok: true, status: 200, text: async () => watchHtml(videoId, specFor(videoId, 5000, 4, 2, 2)) };
      },
      imageFetcher: async (url) => {
        called.push(url);
        if (url.includes(second)) throw new Refused("YouTube answered HTTP 429.");
        return sheet(5);
      },
    });
    assert.equal(breakdown.status, 0, breakdown.stderr);
    assert.equal(called.some((url) => url.includes(third)), false);
    assert.match(breakdown.stdout, /YouTube stopped answering/);

    const outputs = [video.stdout, markdown.stdout, breakdown.stdout];
    for (const text of outputs) {
      assert.equal(text.includes("data:image"), false, text.slice(0, 80));
      assert.equal(text.includes("i.ytimg.com"), false);
      assert.equal(/[A-Za-z0-9+/]{201,}={0,2}/.test(text), false);
    }
    const sheets = walk(join(dir, "frames", "sheets"));
    assert.ok(sheets.length > 0);
    assert.equal(imageHit(readFileSync(sheets[0]!)), "jpeg");
    for (const path of walk(dir)) {
      if (path.includes(`${join("frames", "sheets")}`)) continue;
      const hit = imageHit(readFileSync(path));
      assert.equal(hit, undefined, path);
    }
  } finally {
    if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
    else process.env.UNBOX_CACHE_DIR = previous;
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a breakdown reuses the watch page the transcript walk already read", async () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-visual-pages-"));
  const previous = process.env.UNBOX_CACHE_DIR;
  process.env.UNBOX_CACHE_DIR = dir;
  try {
    const pages: string[] = [];
    const sheets: string[] = [];
    const videos: Video[] = [1, 2].map((n) => ({
      id: idOf(n),
      title: `Fictional tape ${n}`,
      durationSeconds: 600,
      views: 4000 - n,
      publishedAt: "2026-05-01T00:00:00.000Z",
    }));
    const snapshot: ChannelSnapshot = {
      channel: { id: CHANNEL, title: "Fictional Bench" },
      source: "file",
      fetchedAt: "2026-06-01T00:00:00.000Z",
      videos,
    };
    const result = await runBreakdownCommand({
      files: [],
      refs: [],
      drop: [],
      add: [],
      confirm: false,
      snapshot,
      now: Date.parse("2026-06-01T00:00:00.000Z"),
      fetcher: async (url) => {
        pages.push(url);
        const found = /[?&]v=([^&]+)/.exec(url)?.[1];
        const videoId = found ? decodeURIComponent(found) : idOf(1);
        return { ok: true, status: 200, text: async () => watchHtml(videoId, specFor(videoId, 5000, 4, 2, 2)) };
      },
      imageFetcher: async (url) => {
        sheets.push(url);
        return sheet(6);
      },
    });
    assert.equal(result.status, 0, result.stderr);
    const watches = pages.filter((url) => url.includes("/watch?"));
    assert.equal(watches.length, 2);
    assert.equal(new Set(watches).size, 2);
    assert.equal(sheets.length, 2);
    assert.match(result.stderr, /Read preview frames 2 of 2/);
  } finally {
    if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
    else process.env.UNBOX_CACHE_DIR = previous;
    rmSync(dir, { recursive: true, force: true });
  }
});

const SPOKEN = Array.from({ length: 20 }, (_, index) => `word${index}`).join(" ");

function datedVideo(n: number, transcript: string | undefined): Video {
  return {
    id: idOf(n),
    title: `Fictional tape ${n}`,
    durationSeconds: 600,
    views: 4000 - n,
    publishedAt: "2026-05-01T00:00:00.000Z",
    ...(transcript !== undefined ? { transcript } : {}),
  };
}

test("a video with a local transcript still reads its storyboard", async () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-visual-local-"));
  const previous = process.env.UNBOX_CACHE_DIR;
  process.env.UNBOX_CACHE_DIR = dir;
  try {
    const id = idOf(1);
    const pages: string[] = [];
    const sheets: string[] = [];
    const result = await runVideoCommand({
      ref: id,
      confirm: false,
      snapshot: {
        channel: { id: CHANNEL, title: "Fictional Bench" },
        source: "file",
        fetchedAt: "2026-06-01T00:00:00.000Z",
        videos: [datedVideo(1, SPOKEN)],
      },
      now: Date.parse("2026-06-01T00:00:00.000Z"),
      fetcher: async (url) => {
        pages.push(url);
        return { ok: true, status: 200, text: async () => watchHtml(id, specFor(id, 5000, 4, 2, 2)) };
      },
      imageFetcher: async (url) => {
        sheets.push(url);
        return sheet(7);
      },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(pages, [`https://www.youtube.com/watch?v=${id}`]);
    assert.equal(sheets.length, 1);
    assert.match(result.stderr, /Source: a transcript already on the snapshot/);
    assert.match(result.stderr, /Read preview frames 1 of 1/);
    assert.match(result.stdout, /estimated from preview frames/);
    assert.equal(result.stdout.includes(NO_STORYBOARD), false);
  } finally {
    if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
    else process.env.UNBOX_CACHE_DIR = previous;
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a video whose transcript comes from the cache still reads its storyboard", async () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-visual-cache-"));
  const previous = process.env.UNBOX_CACHE_DIR;
  process.env.UNBOX_CACHE_DIR = dir;
  try {
    const id = idOf(4);
    const now = Date.parse("2026-06-01T00:00:00.000Z");
    cachePut("transcripts", id, JSON.stringify({
      version: 1,
      readAt: "2026-06-01T00:00:00.000Z",
      source: "captions",
      segments: [{ startSeconds: 0, text: SPOKEN }],
    }));
    const pages: string[] = [];
    const sheets: string[] = [];
    const result = await runVideoCommand({
      ref: id,
      confirm: false,
      json: true,
      now,
      cache: true,
      snapshot: {
        channel: { id: CHANNEL, title: "Fictional Bench" },
        source: "file",
        fetchedAt: "2026-06-01T00:00:00.000Z",
        videos: [datedVideo(4, undefined)],
      },
      openBrowser: async () => {
        throw new Error("the cache should answer before the panel");
      },
      fetcher: async (url) => {
        pages.push(url);
        return { ok: true, status: 200, text: async () => watchHtml(id, specFor(id, 5000, 4, 2, 2)) };
      },
      imageFetcher: async (url) => {
        sheets.push(url);
        return sheet(8);
      },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(pages, [`https://www.youtube.com/watch?v=${id}`]);
    assert.equal(pages.some((url) => url.includes("timedtext")), false);
    assert.equal(sheets.length, 1);
    assert.match(result.stderr, /Read preview frames 1 of 1/);
    const body = JSON.parse(result.stdout) as { hook?: { words?: number } };
    assert.equal(body.hook?.words, 20);
  } finally {
    if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
    else process.env.UNBOX_CACHE_DIR = previous;
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a breakdown with local transcripts still reads each storyboard once", async () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-visual-local-bd-"));
  const previous = process.env.UNBOX_CACHE_DIR;
  process.env.UNBOX_CACHE_DIR = dir;
  try {
    const pages: string[] = [];
    const sheets: string[] = [];
    const videos = [1, 2].map((n) => datedVideo(n, SPOKEN));
    const snapshot: ChannelSnapshot = {
      channel: { id: CHANNEL, title: "Fictional Bench" },
      source: "file",
      fetchedAt: "2026-06-01T00:00:00.000Z",
      videos,
    };
    const result = await runBreakdownCommand({
      files: [],
      refs: [],
      drop: [],
      add: [],
      confirm: false,
      snapshot,
      now: Date.parse("2026-06-01T00:00:00.000Z"),
      fetcher: async (url) => {
        pages.push(url);
        const found = /[?&]v=([^&]+)/.exec(url)?.[1];
        const videoId = found ? decodeURIComponent(found) : idOf(1);
        return { ok: true, status: 200, text: async () => watchHtml(videoId, specFor(videoId, 5000, 4, 2, 2)) };
      },
      imageFetcher: async (url) => {
        sheets.push(url);
        return sheet(9);
      },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(pages, videos.map((video) => `https://www.youtube.com/watch?v=${video.id}`));
    assert.equal(sheets.length, 2);
    assert.match(result.stderr, /Read preview frames 2 of 2/);

    const skipped: string[] = [];
    const off = await runBreakdownCommand({
      files: [],
      refs: [],
      drop: [],
      add: [],
      confirm: false,
      snapshot,
      now: Date.parse("2026-06-01T00:00:00.000Z"),
      fetcher: async (url) => {
        skipped.push(url);
        throw new Error("imageFetcher null skips the frame read");
      },
      imageFetcher: null,
    });
    assert.equal(off.status, 0, off.stderr);
    assert.deepEqual(skipped, []);
  } finally {
    if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
    else process.env.UNBOX_CACHE_DIR = previous;
    rmSync(dir, { recursive: true, force: true });
  }
});

test("confirm does not read frames, and a refusal does not start the frame read", async () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-visual-stop-"));
  const previous = process.env.UNBOX_CACHE_DIR;
  process.env.UNBOX_CACHE_DIR = dir;
  try {
    const id = idOf(1);
    const pages: string[] = [];
    const sheets: string[] = [];
    const confirmed = await runVideoCommand({
      ref: id,
      confirm: true,
      snapshot: {
        channel: { id: CHANNEL, title: "Fictional Bench" },
        source: "file",
        fetchedAt: "2026-06-01T00:00:00.000Z",
        videos: [datedVideo(1, SPOKEN)],
      },
      fetcher: async (url) => {
        pages.push(url);
        return { ok: true, status: 200, text: async () => watchHtml(id, specFor(id, 5000, 4, 2, 2)) };
      },
      imageFetcher: async (url) => {
        sheets.push(url);
        return sheet(3);
      },
    });
    assert.equal(confirmed.status, 0, confirmed.stderr);
    assert.deepEqual(pages, []);
    assert.deepEqual(sheets, []);

    const videos = [1, 2].map((n) => datedVideo(n, SPOKEN));
    const snapshot: ChannelSnapshot = {
      channel: { id: CHANNEL, title: "Fictional Bench" },
      source: "file",
      fetchedAt: "2026-06-01T00:00:00.000Z",
      videos,
    };
    const pausedPages: string[] = [];
    const paused = await runBreakdownCommand({
      files: [],
      refs: [],
      drop: [],
      add: [],
      confirm: true,
      snapshot,
      now: Date.parse("2026-06-01T00:00:00.000Z"),
      fetcher: async (url) => {
        pausedPages.push(url);
        return { ok: true, status: 200, text: async () => "" };
      },
      imageFetcher: async () => sheet(3),
    });
    assert.equal(paused.status, 0, paused.stderr);
    assert.deepEqual(pausedPages, []);
    assert.doesNotMatch(paused.stderr, /Read preview frames/);

    const refusedSheets: string[] = [];
    const refused = await runVideoCommand({
      ref: id,
      confirm: false,
      readTranscript: async () => ({ kind: "refused", message: "YouTube answered HTTP 429." }),
      fetcher: async () => {
        throw new Error("a refusal does not fetch the watch page");
      },
      imageFetcher: async (url) => {
        refusedSheets.push(url);
        return sheet(3);
      },
    });
    assert.equal(refused.status, 0, refused.stderr);
    assert.deepEqual(refusedSheets, []);
    assert.match(refused.stderr, /YouTube stopped answering/);

    const breakdownSheets: string[] = [];
    const stopped = await runBreakdownCommand({
      files: [],
      refs: [],
      drop: [],
      add: [],
      confirm: false,
      snapshot: {
        ...snapshot,
        videos: [1, 2].map((n) => datedVideo(n, undefined)),
      },
      now: Date.parse("2026-06-01T00:00:00.000Z"),
      fetchTranscript: async (video) => {
        if (video.id === idOf(2)) return { kind: "refused", message: "YouTube answered HTTP 429." };
        return { kind: "text", text: SPOKEN };
      },
      fetcher: async () => {
        throw new Error("a refusal does not start the frame read");
      },
      imageFetcher: async (url) => {
        breakdownSheets.push(url);
        return sheet(3);
      },
    });
    assert.equal(stopped.status, 0, stopped.stderr);
    assert.deepEqual(breakdownSheets, []);
    assert.doesNotMatch(stopped.stderr, /Read preview frames/);
    assert.match(stopped.stdout, /YouTube stopped answering/);
  } finally {
    if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
    else process.env.UNBOX_CACHE_DIR = previous;
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a video with no captions still reads its storyboard once", async () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-visual-nocaptions-"));
  const previous = process.env.UNBOX_CACHE_DIR;
  process.env.UNBOX_CACHE_DIR = dir;
  try {
    const id = idOf(8);
    const pages: string[] = [];
    const sheets: string[] = [];
    const result = await runVideoCommand({
      ref: id,
      confirm: false,
      snapshot: {
        channel: { id: CHANNEL, title: "Fictional Bench" },
        source: "file",
        fetchedAt: "2026-06-01T00:00:00.000Z",
        videos: [datedVideo(8, undefined)],
      },
      now: Date.parse("2026-06-01T00:00:00.000Z"),
      fetcher: async (url) => {
        pages.push(url);
        return { ok: true, status: 200, text: async () => watchHtml(id, specFor(id, 5000, 4, 2, 2)) };
      },
      imageFetcher: async (url) => {
        sheets.push(url);
        return sheet(8);
      },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(pages, [`https://www.youtube.com/watch?v=${id}`]);
    assert.equal(sheets.length, 1);
    assert.match(result.stdout, /^Not measured: no captions\./);
    assert.match(result.stdout, /## Visual style/);
    assert.match(result.stderr, /Read preview frames 1 of 1/);
  } finally {
    if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
    else process.env.UNBOX_CACHE_DIR = previous;
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a video with no narration still reads its storyboard once", async () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-visual-nonarration-"));
  const previous = process.env.UNBOX_CACHE_DIR;
  process.env.UNBOX_CACHE_DIR = dir;
  try {
    const id = idOf(9);
    const pages: string[] = [];
    const sheets: string[] = [];
    const result = await runVideoCommand({
      ref: id,
      confirm: false,
      readTranscript: async () => ({ kind: "segments", segments: [{ startSeconds: 0, text: "too short to count" }] }),
      fetcher: async (url) => {
        pages.push(url);
        return { ok: true, status: 200, text: async () => watchHtml(id, specFor(id, 5000, 4, 2, 2)) };
      },
      imageFetcher: async (url) => {
        sheets.push(url);
        return sheet(9);
      },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(pages, [`https://www.youtube.com/watch?v=${id}`]);
    assert.equal(sheets.length, 1);
    assert.match(result.stdout, /^Not measured: no narration\./);
    assert.equal(result.stdout.includes("too short"), false);
    assert.match(result.stdout, /## Visual style/);
    assert.match(result.stderr, /Read preview frames 1 of 1/);
  } finally {
    if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
    else process.env.UNBOX_CACHE_DIR = previous;
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a refusal still does not start the frame read", async () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-visual-refuse-"));
  const previous = process.env.UNBOX_CACHE_DIR;
  process.env.UNBOX_CACHE_DIR = dir;
  try {
    const id = idOf(10);
    const pages: string[] = [];
    const sheets: string[] = [];
    const result = await runVideoCommand({
      ref: id,
      confirm: false,
      readTranscript: async () => ({ kind: "refused", message: "YouTube answered HTTP 429." }),
      fetcher: async (url) => {
        pages.push(url);
        return { ok: true, status: 200, text: async () => watchHtml(id, specFor(id, 5000, 4, 2, 2)) };
      },
      imageFetcher: async (url) => {
        sheets.push(url);
        return sheet(10);
      },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(pages, []);
    assert.deepEqual(sheets, []);
    assert.match(result.stdout, /Not measured: could not fetch\./);
    assert.equal(result.stdout.includes("## Visual style"), false);
    assert.doesNotMatch(result.stderr, /Read preview frames/);
  } finally {
    if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
    else process.env.UNBOX_CACHE_DIR = previous;
    rmSync(dir, { recursive: true, force: true });
  }
});
