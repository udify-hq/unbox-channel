// Fictional pages only. No real channel is named, and nothing here contacts YouTube.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import jpeg from "jpeg-js";
import { runBreakdownCommand } from "../src/breakdown-run.ts";
import { parseWatchPage } from "../src/ingest/watch.ts";
import { readVisualStoryboards } from "../src/ingest/visual-frames.ts";
import { renderHtml } from "../src/report/html.ts";
import { buildReport } from "../src/report/build.ts";
import { teardownChannel } from "../src/teardown.ts";
import {
  AGE_GATE,
  BOT_CHECK,
  NO_STORYBOARD,
  SHEET_UNREAD,
  SIGN_IN,
  UNREADABLE_SPEC,
  buildVisualLines,
  buildVisualStyle,
  visualStyleFromRead,
} from "../src/signals/visual-style.ts";
import type { ChannelSnapshot } from "../src/types.ts";

const NOW = Date.parse("2026-12-20T00:00:00Z");
const idOf = (n: number) => `fictsb${String(n).padStart(5, "0")}`;

const SPEC = "https://i.ytimg.com/sb/x/storyboard3_L$L/$N.jpg?sqp=q|48#27#100#10#10#0#default#rs$A|64#36#4#2#2#2000#M$M#rs$B";

function page(player: unknown, data: unknown = { contents: [] }): string {
  return `<html><script>var ytInitialPlayerResponse = ${JSON.stringify(player)};</script><script>var ytInitialData = ${JSON.stringify(data)};</script></html>`;
}

function sheet(): Uint8Array {
  const width = 128;
  const height = 72;
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * 4;
      data[p] = data[p + 1] = data[p + 2] = 40 + ((x * 3 + y * 5) % 180);
      data[p + 3] = 255;
    }
  }
  return jpeg.encode({ data, width, height }, 90).data;
}

function channel(): ChannelSnapshot {
  return {
    channel: { id: "UCfictionalStoryboard0001", title: "Fictional Storyboard Bench" },
    source: "rss",
    fetchedAt: "2026-12-20T00:00:00.000Z",
    videos: Array.from({ length: 8 }, (_, index) => ({
      id: idOf(index + 1),
      title: `Fictional tape ${index + 1}`,
      publishedAt: "2026-06-01T00:00:00.000Z",
      durationSeconds: 400,
      views: 1000 + index,
    })),
  };
}

test("a nested storyboard spec is read, and a bot-check page keeps its playability", () => {
  const nested = parseWatchPage(idOf(1), page({
    playabilityStatus: { status: "OK" },
    videoDetails: { videoId: idOf(1), title: "Fictional tape 1", lengthSeconds: "60" },
    player: { nested: { playerStoryboardSpecRenderer: { spec: SPEC } } },
  }));
  assert.equal(nested?.storyboardSpec, SPEC);
  assert.equal(nested?.playability, "OK");

  const bot = parseWatchPage(idOf(2), page({
    playabilityStatus: { status: "LOGIN_REQUIRED", reason: "Sign in to confirm you're not a bot" },
  }));
  assert.ok(bot);
  assert.equal(bot.storyboardSpec, undefined);
  assert.equal(bot.playability, "LOGIN_REQUIRED");
  assert.equal(bot.playabilityReason, "Sign in to confirm you're not a bot");

  const wrapped = parseWatchPage(idOf(9), page({
    playabilityStatus: { status: "LOGIN_REQUIRED", reason: { simpleText: "Sign in to confirm you’re not a bot" } },
  }));
  assert.equal(wrapped?.playabilityReason, "Sign in to confirm you’re not a bot");

  const age = parseWatchPage(idOf(3), page({
    playabilityStatus: { status: "LOGIN_REQUIRED", reason: "Sign in to confirm your age" },
  }));
  assert.equal(age?.playabilityReason, "Sign in to confirm your age");
});

test("a bot-check page is not reported as a video with no storyboard", async () => {
  const html = page({ playabilityStatus: { status: "LOGIN_REQUIRED", reason: "Sign in to confirm you’re not a bot" } });
  const read = await readVisualStoryboards({
    videos: [{ id: idOf(1) }],
    pages: async () => ({ ok: true, status: 200, text: async () => html }),
    images: async () => sheet(),
    now: NOW,
    cache: false,
  });
  assert.equal(read.results[0]?.blocked, "bot-check");
  assert.equal(visualStyleFromRead(read.results[0], { videoId: idOf(1) }).notMeasured[0], BOT_CHECK);
  assert.notEqual(visualStyleFromRead(read.results[0], { videoId: idOf(1) }).notMeasured[0], NO_STORYBOARD);
});

test("an age-check page and another sign-in page keep their own reasons", async () => {
  const ageHtml = page({ playabilityStatus: { status: "LOGIN_REQUIRED", reason: "Sign in to confirm your age" } });
  const age = await readVisualStoryboards({
    videos: [{ id: idOf(2), pageRead: true, playability: "LOGIN_REQUIRED", playabilityReason: "Sign in to confirm your age" }],
    images: async () => sheet(),
    now: NOW,
    cache: false,
  });
  assert.equal(age.results[0]?.blocked, "age-gate");
  assert.equal(visualStyleFromRead(age.results[0], { videoId: idOf(2) }).notMeasured[0], AGE_GATE);

  const signIn = await readVisualStoryboards({
    videos: [{ id: idOf(3) }],
    pages: async () => ({ ok: true, status: 200, text: async () => page({ playabilityStatus: { status: "LOGIN_REQUIRED", reason: "Sign in to continue" } }) }),
    images: async () => sheet(),
    now: NOW,
    cache: false,
  });
  assert.equal(signIn.results[0]?.blocked, "sign-in");
  assert.equal(visualStyleFromRead(signIn.results[0], { videoId: idOf(3) }).notMeasured[0], SIGN_IN);
  assert.equal(ageHtml.includes("storyboards"), false);
});

test("a page already read keeps the bot-check reason and is not fetched again", async () => {
  let fetches = 0;
  const read = await readVisualStoryboards({
    videos: [{ id: idOf(8), pageRead: true, playability: "LOGIN_REQUIRED", playabilityReason: "Sign in to confirm you're not a bot" }],
    pages: async () => {
      fetches++;
      return { ok: true, status: 200, text: async () => "" };
    },
    images: async () => sheet(),
    now: NOW,
    cache: false,
  });
  assert.equal(fetches, 0);
  assert.equal(read.results[0]?.blocked, "bot-check");
});

test("quiet: playability OK with no spec stays no storyboard, and a readable spec still measures", async () => {
  const quiet = await readVisualStoryboards({
    videos: [{ id: idOf(4) }],
    pages: async () => ({
      ok: true,
      status: 200,
      text: async () => page({ playabilityStatus: { status: "OK" }, videoDetails: { videoId: idOf(4), title: "Fictional tape 4" } }),
    }),
    images: async () => sheet(),
    now: NOW,
    cache: false,
  });
  assert.equal(quiet.results[0]?.blocked, "no-storyboard");
  assert.equal(visualStyleFromRead(quiet.results[0], { videoId: idOf(4) }).notMeasured[0], NO_STORYBOARD);

  const measured = await readVisualStoryboards({
    videos: [{ id: idOf(5), storyboardSpec: SPEC }],
    images: async () => sheet(),
    now: NOW,
    cache: false,
  });
  assert.equal(measured.results[0]?.blocked, undefined);
  assert.equal(visualStyleFromRead(measured.results[0], { videoId: idOf(5), durationSeconds: 60 }).measured, true);
});

test("an unreadable spec and a failed sheet are not called a missing storyboard", async () => {
  const unread = await readVisualStoryboards({
    videos: [{ id: idOf(6), storyboardSpec: "https://example.invalid/not-a-storyboard" }],
    images: async () => sheet(),
    now: NOW,
    cache: false,
  });
  assert.equal(unread.results[0]?.blocked, "unreadable-spec");
  assert.equal(visualStyleFromRead(unread.results[0], { videoId: idOf(6) }).notMeasured[0], UNREADABLE_SPEC);

  const failed = await readVisualStoryboards({
    videos: [{ id: idOf(7), storyboardSpec: SPEC }],
    images: async () => null,
    now: NOW,
    cache: false,
  });
  assert.equal(failed.results[0]?.blocked, "sheet-unread");
  assert.equal(visualStyleFromRead(failed.results[0], { videoId: idOf(7) }).notMeasured[0], SHEET_UNREAD);
});

test("a breakdown counts bot-check pages apart from missing preview images", () => {
  const bot = visualStyleFromRead({ blocked: "bot-check" }, { videoId: idOf(1), title: "Fictional tape 1" });
  const lines = buildVisualLines({
    videos: Array.from({ length: 10 }, (_, index) => ({
      videoId: idOf(index + 1),
      title: `Fictional tape ${index + 1}`,
      style: bot,
    })),
  });
  assert.equal(lines.notMeasured[0], "Not measured: visual style. Storyboards for 0 of 10 selected videos. 6 needed.");
  assert.ok(lines.notMeasured.includes(`${BOT_CHECK} 10 of 10 videos.`));
  assert.equal(lines.notMeasured.some((sentence) => sentence.startsWith("Preview images were not available")), false);

  const mixed = buildVisualLines({
    videos: [
      { videoId: idOf(1), title: "Fictional tape 1", style: buildVisualStyle({ videoId: idOf(1), title: "Fictional tape 1" }) },
      { videoId: idOf(2), title: "Fictional tape 2", style: visualStyleFromRead({ blocked: "sheet-unread" }, { videoId: idOf(2), title: "Fictional tape 2" }) },
    ],
  });
  assert.ok(mixed.notMeasured.includes("Preview images were not available for 1 of 2 videos."));
  assert.ok(mixed.notMeasured.includes(`${SHEET_UNREAD} 1 of 2 videos.`));
});

test("the Vietnamese report names a bot-check page and a failed preview image", () => {
  const lines = buildVisualLines({
    videos: Array.from({ length: 10 }, (_, index) => ({
      videoId: idOf(index + 1),
      title: `Fictional tape ${index + 1}`,
      style: visualStyleFromRead({ blocked: "bot-check" }, { videoId: idOf(index + 1), title: `Fictional tape ${index + 1}` }),
    })),
  });
  const html = renderHtml(buildReport(teardownChannel(channel(), { now: NOW })), {
    lang: "vi",
    markdown: lines.notMeasured.join("\n"),
  });
  assert.match(html, /YouTube yêu cầu xác nhận người đọc không phải bot cho 10 trên 10 video\./);
  assert.equal(html.includes("Preview images were not available"), false);

  const failed = buildVisualLines({
    videos: [
      { videoId: idOf(1), title: "Fictional tape 1", style: visualStyleFromRead({ blocked: "sheet-unread" }, { videoId: idOf(1) }) },
      { videoId: idOf(2), title: "Fictional tape 2", style: visualStyleFromRead({ blocked: "sheet-unread" }, { videoId: idOf(2) }) },
    ],
  });
  const failedHtml = renderHtml(buildReport(teardownChannel(channel(), { now: NOW })), {
    lang: "vi",
    markdown: failed.notMeasured.join("\n"),
  });
  assert.match(failedHtml, /Không đọc được ảnh xem trước cho 2 trên 2 video\./);
});

test("the HTML report prints a bot-check reason from the breakdown, in English and Vietnamese", async () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-storyboard-html-"));
  const previous = process.env.UNBOX_CACHE_DIR;
  process.env.UNBOX_CACHE_DIR = dir;
  try {
    const snapshot = channel();
    const result = await runBreakdownCommand({
      files: [],
      refs: [],
      drop: [],
      add: [],
      confirm: false,
      snapshot,
      now: NOW,
      fetchTranscript: async () => ({ kind: "text", text: "one two three four five six seven eight nine ten" }),
      fetcher: async () => ({
        ok: true,
        status: 200,
        text: async () => page({ playabilityStatus: { status: "LOGIN_REQUIRED", reason: "Sign in to confirm you’re not a bot" } }),
      }),
      imageFetcher: async () => {
        throw new Error("a bot-check page does not fetch a storyboard sheet");
      },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /YouTube asked to confirm the reader is not a bot\./);
    assert.doesNotMatch(result.stdout, /Preview images were not available/);
    const reportPath = /Report: (.+\.html)/.exec(result.stderr)?.[1];
    assert.ok(reportPath);
    const html = readFileSync(reportPath, "utf8");
    assert.match(html, /YouTube asked to confirm the reader is not a bot\./);
    assert.match(html, /YouTube yêu cầu xác nhận người đọc không phải bot/);
    assert.equal(html.includes("Preview images were not available"), false);
    assert.equal(html.includes("i.ytimg.com"), false);
  } finally {
    if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
    else process.env.UNBOX_CACHE_DIR = previous;
    rmSync(dir, { recursive: true, force: true });
  }
});
