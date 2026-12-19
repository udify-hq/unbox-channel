// Channels and videos are invented. No real channel, video, title or transcript is used.
// Issue #212. User-facing reports show @handle or the channel name, and link to YouTube.
import assert from "node:assert/strict";
import { test } from "node:test";
import { compareChannels, renderChannelsMarkdown } from "../src/channels.ts";
import { fetchChannel } from "../src/ingest/youtube.ts";
import { buildReport } from "../src/report/build.ts";
import { renderChatSummary } from "../src/report/chat.ts";
import { renderHtml } from "../src/report/html.ts";
import { checkDraftTitles, renderTitleCheck } from "../src/signals/title-check.ts";
import { renderMine, compareMine } from "../src/signals/mine.ts";
import { renderMarkdown, teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const NOW = Date.parse("2026-06-01T00:00:00.000Z");
const DAY = 86_400_000;
const WITH_ID = "UCfictionalHandle0000001";
const NONE_ID = "UCfictionalNoHandle00001";
const HANDLE = "fictionalbench";
const WITH_TITLE = "Fictional Handle Bench";
const NONE_TITLE = "Fictional Name Bench";

const video = (id: string, n: number): Video => ({
  id,
  title: `Fictional tape ${n}`,
  durationSeconds: 600,
  views: 1_000 + n,
  publishedAt: new Date(NOW - (40 + n) * DAY).toISOString(),
});

function snap(id: string, title: string, handle?: string): ChannelSnapshot {
  return {
    channel: { id, title, ...(handle ? { handle } : {}) },
    source: "file",
    fetchedAt: "2026-06-01T00:00:00.000Z",
    videos: [1, 2, 3, 4, 5, 6].map((n) => video(`fict${id.slice(-4)}${n}`, n)),
  };
}

const visible = (html: string) => html.replace(/<[^>]+>/g, " ");

test("a channel with an @handle shows the handle and links to youtube.com/@handle", () => {
  const teardown = teardownChannel(snap(WITH_ID, WITH_TITLE, HANDLE), { now: NOW });
  const markdown = renderMarkdown(teardown);
  assert.match(markdown, new RegExp(`\\[Fictional Handle Bench \\(@${HANDLE}\\)\\]\\(https://www\\.youtube\\.com/@${HANDLE}\\)`));
  assert.equal(markdown.includes(WITH_ID), false);
  assert.equal(teardown.channel.id, WITH_ID);

  const report = buildReport(teardown);
  const html = renderHtml(report, { markdown });
  assert.match(html, new RegExp(`<a href="https://www\\.youtube\\.com/@${HANDLE}" target="_blank" rel="noopener noreferrer">`));
  assert.match(html, new RegExp(`@${HANDLE}`));
  assert.equal(visible(html).includes(WITH_ID), false);

  const vi = renderHtml(report, { lang: "vi", markdown });
  assert.match(vi, new RegExp(`<a href="https://www\\.youtube\\.com/@${HANDLE}" target="_blank" rel="noopener noreferrer">`));
  assert.match(vi, /Mổ xẻ kênh:/);
  assert.equal(visible(vi).includes(WITH_ID), false);

  const extension = renderHtml(report, { markdown, surface: "extension" });
  assert.match(extension, new RegExp(`target="_blank" rel="noopener noreferrer"`));
  assert.match(extension, new RegExp(`https://www\\.youtube\\.com/@${HANDLE}`));
  assert.equal(visible(extension).includes(WITH_ID), false);

  const chat = renderChatSummary({
    report,
    breakdown: {
      channelId: WITH_ID,
      order: [],
      selected: 0,
      readable: 0,
      videos: [],
      patternsTried: 0,
      patternsShown: 0,
      keep: [],
      change: [],
      notToCopy: [],
      notMeasured: [],
      longFormTitles: [],
    },
    ideas: { ideas: [] },
    reportPath: "/tmp/unbox-fictional/report.html",
    cardPath: "/tmp/unbox-fictional/report-card.png",
  });
  assert.match(chat, new RegExp(`\\[Fictional Handle Bench \\(@${HANDLE}\\)\\]\\(https://www\\.youtube\\.com/@${HANDLE}\\)`));
  assert.equal(chat.includes(WITH_ID), false);
});

test("a channel with no @handle falls back to the channel name and the channel URL", () => {
  const teardown = teardownChannel(snap(NONE_ID, NONE_TITLE), { now: NOW });
  const markdown = renderMarkdown(teardown);
  assert.match(markdown, new RegExp(`\\[Fictional Name Bench\\]\\(https://www\\.youtube\\.com/channel/${NONE_ID}\\)`));
  assert.equal(markdown.includes(`# Channel teardown: ${NONE_ID}`), false);
  assert.doesNotMatch(markdown, /@undefined|@\s/);

  const report = buildReport(teardown);
  const html = renderHtml(report, { markdown });
  assert.match(html, new RegExp(`<a href="https://www\\.youtube\\.com/channel/${NONE_ID}" target="_blank" rel="noopener noreferrer">Fictional Name Bench</a>`));
  assert.equal(visible(html).replaceAll(`https://www.youtube.com/channel/${NONE_ID}`, "").includes(NONE_ID), false);

  const vi = renderHtml(report, { lang: "vi", markdown });
  assert.match(vi, /Fictional Name Bench/);
  assert.equal(visible(vi).replaceAll(`https://www.youtube.com/channel/${NONE_ID}`, "").includes(NONE_ID), false);

  const chat = renderChatSummary({
    report,
    breakdown: {
      channelId: NONE_ID,
      order: [],
      selected: 0,
      readable: 0,
      videos: [],
      patternsTried: 0,
      patternsShown: 0,
      keep: [],
      change: [],
      notToCopy: [],
      notMeasured: [],
      longFormTitles: [],
    },
    ideas: { ideas: [] },
    reportPath: "/tmp/unbox-fictional/report.html",
    cardPath: "/tmp/unbox-fictional/report-card.png",
  });
  assert.match(chat, new RegExp(`\\[Fictional Name Bench\\]\\(https://www\\.youtube\\.com/channel/${NONE_ID}\\)`));
  assert.equal(chat.split("\n")[0]!.includes(`· ${NONE_ID} ·`), false);
});

test("side-by-side headers and the mine line do not print a raw channel id", () => {
  const left = teardownChannel(snap("UCfictionalTwinLeft00001", "Twin Pier", "twinleft"), { now: NOW });
  const right = teardownChannel(snap("UCfictionalTwinRight0001", "Twin Pier", "twinright"), { now: NOW });
  const side = renderChannelsMarkdown(compareChannels([left, right]));
  assert.match(side, /@twinleft/);
  assert.match(side, /@twinright/);
  assert.equal(side.includes("UCfictionalTwinLeft00001"), false);
  assert.equal(side.includes("UCfictionalTwinRight0001"), false);

  const bareLeft = teardownChannel(snap("UCfictionalBareLeft00001", "Bare Pier"), { now: NOW });
  const bareRight = teardownChannel(snap("UCfictionalBareRight0001", "Bare Pier"), { now: NOW });
  const bare = renderChannelsMarkdown(compareChannels([bareLeft, bareRight]));
  const bareLabels = bare.replace(/https:\/\/www\.youtube\.com\/channel\/UC[\w-]+/g, "");
  assert.equal(bareLabels.includes("UCfictionalBareLeft00001"), false);
  assert.equal(bareLabels.includes("UCfictionalBareRight0001"), false);

  const reference = snap(WITH_ID, WITH_TITLE, HANDLE);
  const mine = snap(NONE_ID, NONE_TITLE);
  const compared = compareMine(reference, mine, {
    channelId: WITH_ID,
    order: [],
    selected: 0,
    readable: 0,
    videos: [],
    patternsTried: 0,
    patternsShown: 0,
    keep: [],
    change: [],
    notToCopy: [],
    notMeasured: [],
    longFormTitles: [],
  }, { videos: [] });
  const mineText = renderMine(compared);
  assert.equal(mineText.replaceAll(`https://www.youtube.com/channel/${NONE_ID}`, "").includes(NONE_ID), false);
  assert.match(mineText, /\[Fictional Name Bench\]\(https:\/\/www\.youtube\.com\/channel\/UCfictionalNoHandle00001\)/);
});

test("a title check names the channel by handle or title, not by channel id", () => {
  const text = renderTitleCheck(
    checkDraftTitles(["Fixing a quiet kettle"], [
      {
        channelId: WITH_ID,
        channelTitle: WITH_TITLE,
        channelHandle: HANDLE,
        longFormTitles: [
          { videoId: "fict2120001", title: "Fixing a quiet kettle" },
          { videoId: "fict2120002", title: "Making a test lead set" },
          { videoId: "fict2120003", title: "Building a crystal set" },
        ],
        titleTraitsMoreCommon: [],
      },
    ]),
    [
      {
        channelId: WITH_ID,
        channelTitle: WITH_TITLE,
        channelHandle: HANDLE,
        longFormTitles: [
          { videoId: "fict2120001", title: "Fixing a quiet kettle" },
          { videoId: "fict2120002", title: "Making a test lead set" },
          { videoId: "fict2120003", title: "Building a crystal set" },
        ],
        titleTraitsMoreCommon: [],
      },
    ],
  );
  assert.match(text, new RegExp(`@${HANDLE}`));
  assert.equal(text.includes(WITH_ID), false);

  const unnamed = renderTitleCheck(
    checkDraftTitles(["Fixing a quiet kettle"], [
      {
        channelId: NONE_ID,
        channelTitle: NONE_TITLE,
        longFormTitles: [{ videoId: "fict2120004", title: "Fixing a quiet kettle" }],
        titleTraitsMoreCommon: [],
      },
    ]),
    [
      {
        channelId: NONE_ID,
        channelTitle: NONE_TITLE,
        longFormTitles: [{ videoId: "fict2120004", title: "Fixing a quiet kettle" }],
        titleTraitsMoreCommon: [],
      },
    ],
  );
  assert.match(unnamed, /Fictional Name Bench/);
  assert.equal(unnamed.replaceAll(`https://www.youtube.com/channel/${NONE_ID}`, "").includes(NONE_ID), false);
});

test("a fetch by @handle stores the handle on the snapshot", async () => {
  const feed = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns="http://www.w3.org/2005/Atom">
 <yt:channelId>${WITH_ID.slice(2)}</yt:channelId>
 <title>${WITH_TITLE}</title>
</feed>`;
  const fetcher = async (url: string) => {
    const body = url.includes("/feeds/")
      ? feed
      : `<link rel="canonical" href="https://www.youtube.com/channel/${WITH_ID}">`;
    return { ok: true, status: 200, text: async () => body };
  };
  const snapshot = await fetchChannel(`@${HANDLE}`, { fetcher, history: false, frames: false, comments: false, imageFetcher: null });
  assert.equal(snapshot.channel.handle, HANDLE);
  assert.equal(snapshot.channel.id, WITH_ID);
});

test("a video link stores the owner handle, not another channel named earlier on the watch page", async () => {
  const feed = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns="http://www.w3.org/2005/Atom">
 <yt:channelId>${WITH_ID.slice(2)}</yt:channelId>
 <title>${WITH_TITLE}</title>
</feed>`;
  const watch = `{"canonicalBaseUrl":"/@otherchannel","channelId":"UCfictionalOtherChan00001"}{"videoDetails":{"channelId":"${WITH_ID}"},"videoOwnerRenderer":{"navigationEndpoint":{"browseEndpoint":{"browseId":"${WITH_ID}","canonicalBaseUrl":"/@${HANDLE}"}}}}`;
  const fetcher = async (url: string) => {
    const body = url.includes("/feeds/") ? feed : watch;
    return { ok: true, status: 200, text: async () => body };
  };
  const snapshot = await fetchChannel("https://www.youtube.com/watch?v=fict212vid1", { fetcher, history: false, frames: false, comments: false, imageFetcher: null });
  assert.equal(snapshot.channel.id, WITH_ID);
  assert.equal(snapshot.channel.handle, HANDLE);
});

test("a snapshot with no YouTube channel id prints the name and does not link to a dead channel URL", () => {
  const teardown = teardownChannel({
    channel: { id: "local", title: "Fictional Local Bench" },
    source: "file",
    fetchedAt: "2026-06-01T00:00:00.000Z",
    videos: [1, 2, 3, 4, 5, 6].map((n) => video(`fictlocal${n}`, n)),
  }, { now: NOW });
  const markdown = renderMarkdown(teardown);
  assert.match(markdown, /^# Channel teardown: Fictional Local Bench\n/);
  assert.equal(markdown.includes("youtube.com/channel/local"), false);
  const html = renderHtml(buildReport(teardown), { markdown });
  assert.equal(html.includes("youtube.com/channel/local"), false);
  assert.match(html, /Fictional Local Bench/);

  const linked = teardownChannel({
    channel: { id: "local", title: "Fictional Local Bench", url: "https://www.youtube.com/channel/UCfictionalLocalUrl00001" },
    source: "file",
    fetchedAt: "2026-06-01T00:00:00.000Z",
    videos: [1, 2, 3, 4, 5, 6].map((n) => video(`fictlocalurl${n}`, n)),
  }, { now: NOW });
  assert.match(renderMarkdown(linked), /\[Fictional Local Bench\]\(https:\/\/www\.youtube\.com\/channel\/UCfictionalLocalUrl00001\)/);
});

test("a channel name with a bracket stays one Markdown link", () => {
  const teardown = teardownChannel(snap(NONE_ID, "Fictional [Bench]"), { now: NOW });
  const markdown = renderMarkdown(teardown);
  assert.match(markdown, /\[Fictional \\\[Bench\\\]\]\(https:\/\/www\.youtube\.com\/channel\/UCfictionalNoHandle00001\)/);
});
