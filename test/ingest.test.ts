// Copied from unbox-channel@53cd10c (test/ingest.test.ts). Changes for Unbox are listed in NOTICE.
import assert from "node:assert/strict";
import { test } from "node:test";
import { captionsToText } from "../src/ingest/files.ts";
import { isShortVideo } from "../src/shorts.ts";
import { fetchChannel, parseChannelRef, parseFeed, parseIsoDuration } from "../src/ingest/youtube.ts";

const ID = "UCfictional0000000000000";
const FEED = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/" xmlns="http://www.w3.org/2005/Atom">
 <yt:channelId>${ID.slice(2)}</yt:channelId>
 <title>Tidepool Atlas</title>
 <entry>
  <yt:videoId>abcdefghijk</yt:videoId>
  <title>Why Is the Sea Salty &amp; Rivers Are Not?</title>
  <published>2026-08-03T15:00:00+00:00</published>
  <media:group>
   <media:description>Line one
Sources: https://journal.example/1</media:description>
   <media:community><media:statistics views="1234"/></media:community>
  </media:group>
 </entry>
</feed>`;

test("channel references: id, url and handle", () => {
  assert.deepEqual(parseChannelRef(ID), { id: ID });
  assert.deepEqual(parseChannelRef(`https://www.youtube.com/channel/${ID}/videos`), { id: ID });
  assert.deepEqual(parseChannelRef("@tidepool.atlas"), { handle: "tidepool.atlas" });
  assert.deepEqual(parseChannelRef("https://youtube.com/@tidepool"), { handle: "tidepool" });
  assert.deepEqual(parseChannelRef("tidepool"), { handle: "tidepool" });
  assert.deepEqual(parseChannelRef("https://www.youtube.com/watch?v=abcdefghijk&t=10s"), { videoId: "abcdefghijk" });
  assert.deepEqual(parseChannelRef("https://youtu.be/abcdefghijk"), { videoId: "abcdefghijk" });
  assert.deepEqual(parseChannelRef("https://www.youtube.com/shorts/abcdefghijk"), { videoId: "abcdefghijk" });
  assert.deepEqual(parseChannelRef("https://www.youtube.com/c/TidepoolAtlas"), { pageUrl: "https://www.youtube.com/c/TidepoolAtlas" });
  assert.throws(() => parseChannelRef("not a channel!"), /Cannot read/);
});

test("the public feed is parsed without a key", () => {
  const s = parseFeed(FEED);
  assert.equal(s.channel.id, ID);
  assert.equal(s.source, "rss");
  assert.equal(s.videos[0]!.title, "Why Is the Sea Salty & Rivers Are Not?");
  assert.equal(s.videos[0]!.views, 1234);
  assert.match(s.videos[0]!.description!, /Sources:/);
});

test("the public feed marks a Short by its /shorts/ link, and the report counts it as a Short", () => {
  const entry = (id: string, link: string) =>
    `<entry><yt:videoId>${id}</yt:videoId><title>Clip ${id}</title><link rel="alternate" href="https://www.youtube.com/${link}"/><published>2026-08-03T15:00:00+00:00</published></entry>`;
  const xml = `<feed><yt:channelId>${ID.slice(2)}</yt:channelId><title>Tidepool Atlas</title>${entry("shortclip01", "shorts/shortclip01")}${entry("longvideo01", "watch?v=longvideo01")}</feed>`;
  const s = parseFeed(xml);
  assert.equal(s.videos[0]!.short, true);
  assert.equal(s.videos[1]!.short, undefined);
  assert.equal(isShortVideo(s.videos[0]!), true);
  assert.equal(isShortVideo(s.videos[1]!), false);
  assert.equal(isShortVideo({ durationSeconds: 900, short: true }), false, "a known length wins over the feed link");
});

test("no-key mode reads only the feed; key mode reads only the official API", async () => {
  const seen: string[] = [];
  const feedFetcher = async (url: string) => (seen.push(url), { ok: true, status: 200, text: async () => FEED });
  const a = await fetchChannel(ID, { fetcher: feedFetcher });
  assert.equal(a.videos.length, 1);
  assert.deepEqual(seen, [`https://www.youtube.com/feeds/videos.xml?channel_id=${ID}`]);

  const calls: string[] = [];
  const apiFetcher = async (url: string) => {
    calls.push(url);
    const body = url.includes("/channels?")
      ? { items: [{ id: ID, snippet: { title: "Tidepool Atlas", description: "About us" }, contentDetails: { relatedPlaylists: { uploads: "UUx" } } }] }
      : url.includes("/playlistItems?")
        ? { items: [{ contentDetails: { videoId: "abcdefghijk" } }] }
        : { items: [{ id: "abcdefghijk", snippet: { title: "T", publishedAt: "2026-08-03T15:00:00Z" }, contentDetails: { duration: "PT8M20S" } }] };
    return { ok: true, status: 200, text: async () => JSON.stringify(body) };
  };
  const b = await fetchChannel("@tidepool", { apiKey: "k", fetcher: apiFetcher });
  assert.equal(b.source, "youtube-data-api");
  assert.equal(b.videos[0]!.durationSeconds, 500);
  assert.equal(b.channel.about, "About us");
  assert.ok(calls.every((u) => u.startsWith("https://www.googleapis.com/youtube/v3/")));
});

test("durations and captions", () => {
  assert.equal(parseIsoDuration("PT1H2M3S"), 3723);
  assert.equal(captionsToText("1\n00:00:01,000 --> 00:00:02,000\nHello <i>there</i>\n\n2\n00:00:02,000 --> 00:00:03,000\nfriend\n"), "Hello there friend");
});

test("a video link or @handle is resolved with one page read; a channel ID needs none", async () => {
  const seen: string[] = [];
  const fetcher = async (url: string) => {
    seen.push(url);
    const body = url.includes("/feeds/") ? FEED : url.includes("watch?v=") ? `{"channelId":"${ID}"}` : `<link rel="canonical" href="https://www.youtube.com/channel/${ID}">`;
    return { ok: true, status: 200, text: async () => body };
  };
  await fetchChannel("https://youtu.be/abcdefghijk", { fetcher });
  assert.deepEqual(seen, ["https://www.youtube.com/watch?v=abcdefghijk", `https://www.youtube.com/feeds/videos.xml?channel_id=${ID}`]);
  seen.length = 0;
  await fetchChannel("@tidepool", { fetcher });
  assert.equal(seen[0], "https://www.youtube.com/@tidepool");
  seen.length = 0;
  await fetchChannel(ID, { fetcher });
  assert.equal(seen.length, 1);
});
