// Fictional video only. Spec: design/specs/2026-12-21-extension-compare-mine-video.md (#253).
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { extractVideoId } from "../extension/channel-ref.ts";
import { runExtensionVideo } from "../extension/video.ts";
import { runVideoCommand } from "../src/video-run.ts";

const VIDEO = "fict0000001";
const SEGMENTS = [
  { startSeconds: 0, text: "Blue kettle whistles at noon today." },
  { startSeconds: 12, text: "Why does the kettle whistle when the shop is shut?" },
  { startSeconds: 40, text: "The body of the tape walks the long street past the clock and the door while the quiet narrator keeps talking about nothing in particular here today now indeed until the bell stops ringing." },
  { startSeconds: 90, text: "Then the ending puts the kettle back on the shelf." },
];
const fetcher = async () => ({ ok: false, status: 404, text: async () => "" });

describe("extension video teardown", () => {
  it("finds the video id on a watch page and a short link, and nothing on a channel page", () => {
    assert.equal(extractVideoId(`https://www.youtube.com/watch?v=${VIDEO}&t=10`), VIDEO);
    assert.equal(extractVideoId(`https://youtu.be/${VIDEO}`), VIDEO);
    assert.equal(extractVideoId("https://www.youtube.com/@fictional-volt"), null);
    assert.equal(extractVideoId("https://example.com/watch?v=fict0000001"), null);
  });

  it("gives the same teardown as the video command for the same transcript, drawn as one page", async () => {
    process.env.UNBOX_CACHE_DIR = mkdtempSync(join(tmpdir(), "unbox-ext-video-"));
    const readTranscript = async () => ({ kind: "segments" as const, segments: SEGMENTS });
    const cli = await runVideoCommand({ ref: VIDEO, confirm: false, json: false, fetcher, readTranscript, imageFetcher: null, cache: false });
    const run = await runExtensionVideo({ ref: VIDEO, fetcher, readTranscript, imageFetcher: null, cache: false });
    assert.equal(run.status, 0, run.stderr);
    assert.equal(run.markdown, cli.stdout);
    assert.match(run.html ?? "", /^<!DOCTYPE html>/);
    assert.match(run.html ?? "", /<h2>Hook<\/h2>/);
    assert.match(run.html ?? "", /<h2>Pace<\/h2>/);
    assert.doesNotMatch(run.html ?? "", /<script/);
  });

  it("reads the channel and title from the video page, writes Vietnamese, and gives the JSON", async () => {
    process.env.UNBOX_CACHE_DIR = mkdtempSync(join(tmpdir(), "unbox-ext-video-"));
    const readTranscript = async () => ({ kind: "segments" as const, segments: SEGMENTS });
    const player = { videoDetails: { videoId: VIDEO, title: "Fictional kettle at noon", lengthSeconds: "120", channelId: "UCfictionalkettle00000aa" } };
    const asked: string[] = [];
    const page = async (url: string) => {
      asked.push(url);
      return url.includes("/watch?")
        ? { ok: true, status: 200, text: async () => `<html><script>var ytInitialPlayerResponse = ${JSON.stringify(player)};</script></html>` }
        : { ok: false, status: 404, text: async () => "" };
    };
    const run = await runExtensionVideo({ ref: VIDEO, lang: "vi", fetcher: page, readTranscript, imageFetcher: null, cache: false });
    assert.equal(run.status, 0, run.stderr);
    assert.ok(asked.some((url) => url.includes(`/watch?v=${VIDEO}`)));
    assert.match(run.markdown ?? "", /^# Fictional kettle at noon/);
    assert.match(run.markdown ?? "", /## Mở đầu/);
    assert.match(run.markdown ?? "", /Số chữ: \d+/);
    assert.doesNotMatch(run.markdown ?? "", /No channel id|Không có mã kênh/);
    assert.match(run.markdown ?? "", /Chưa đủ 5 video khác của kênh này/);
    assert.match(run.html ?? "", /<html lang="vi">/);
    const json = JSON.parse(run.json ?? "{}") as { channelId?: string; videoId?: string };
    assert.equal(json.channelId, "UCfictionalkettle00000aa");
    assert.equal(json.videoId, VIDEO);
  });

  it("refuses something that is not a video with the engine's sentence", async () => {
    const run = await runExtensionVideo({ ref: "not a video", fetcher, imageFetcher: null, cache: false });
    assert.equal(run.status, 2);
    assert.notEqual(run.stderr, "");
  });
});
