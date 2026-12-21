// Fictional pages only. No real channel is named, and nothing here contacts YouTube.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fetchChannel } from "../src/ingest/youtube.ts";
import { FEED_UNREAD } from "../src/ingest/upload-note.ts";
import type { PageFetcher } from "../src/ingest/pages.ts";
import { limitLineVi } from "../src/report/limits-vi.ts";

const CH = "UCffffffffffffffffffffff";
const FEED = `<feed><yt:channelId>${CH}</yt:channelId><title>Fictional Lighthouse</title><entry><yt:videoId>lite0000001</yt:videoId><title>Lamp 1</title><published>2026-06-01T10:00:00+00:00</published></entry></feed>`;

function lockup(n: number): unknown {
  return {
    lockupViewModel: {
      contentId: `lite000000${n}`,
      contentType: "LOCKUP_CONTENT_TYPE_VIDEO",
      contentImage: { thumbnailViewModel: { overlays: [{ thumbnailBottomOverlayViewModel: { badges: [{ thumbnailBadgeViewModel: { text: "12:0" + n } }] } }] } },
      metadata: {
        lockupMetadataViewModel: {
          title: { content: `Lamp ${n}` },
          metadata: { contentMetadataViewModel: { metadataRows: [{ metadataParts: [{ text: { content: "2K" }, accessibilityLabel: `${n} thousand views` }] }] } },
        },
      },
    },
  };
}

const page = (data: unknown) => `<html><script>var ytInitialData = ${JSON.stringify(data)};</script></html>`;
const CHANNEL_PAGE = `<html><link rel="canonical" href="https://www.youtube.com/channel/${CH}">${page({
  metadata: { channelMetadataRenderer: { title: "Fictional Lighthouse", description: "Lamps & lenses, fixed on a bench.", externalId: CH, vanityChannelUrl: "http://www.youtube.com/@fictional-lighthouse" } },
})}</html>`;
const PLAYLIST = page({ contents: [1, 2, 3].map(lockup) });

function pages(status: { feed?: number; playlist?: number; channel?: number } = {}): { urls: string[]; fetcher: PageFetcher } {
  const urls: string[] = [];
  const fetcher: PageFetcher = async (url) => {
    urls.push(url);
    const reply = (code: number, body: string) => ({ ok: code >= 200 && code < 300, status: code, text: async () => (code === 200 ? body : "") });
    if (url.includes("feeds/videos.xml")) return reply(status.feed ?? 200, FEED);
    if (url.includes("/playlist?list=UU")) return reply(status.playlist ?? 200, PLAYLIST);
    if (url.includes(`/channel/${CH}`)) return reply(status.channel ?? 200, CHANNEL_PAGE);
    return reply(404, "");
  };
  return { urls, fetcher };
}

describe("feed fallback", () => {
  it("lists the channel from its public pages when the feed answers 503", async () => {
    const { urls, fetcher } = pages({ feed: 503 });
    const snapshot = await fetchChannel(CH, { fetcher, imageFetcher: null, cache: false });
    assert.equal(snapshot.channel.id, CH);
    assert.equal(snapshot.channel.title, "Fictional Lighthouse");
    assert.equal(snapshot.channel.about, "Lamps & lenses, fixed on a bench.");
    assert.equal(snapshot.channel.handle, "fictional-lighthouse");
    assert.equal(snapshot.source, "public-pages");
    assert.deepEqual(snapshot.videos.map((v) => v.id), ["lite0000001", "lite0000002", "lite0000003"]);
    assert.equal(snapshot.videos.every((v) => v.publishedAt === undefined), true);
    assert.equal(snapshot.videos[0]!.durationSeconds, 721);
    assert.deepEqual(snapshot.notes, [FEED_UNREAD]);
    assert.ok(urls.some((url) => url.includes("/playlist?list=UU")));
  });

  it("stays quiet when the feed answers", async () => {
    const { urls, fetcher } = pages();
    const snapshot = await fetchChannel(CH, { fetcher, imageFetcher: null, cache: false });
    assert.equal(snapshot.source, "rss");
    assert.equal(snapshot.notes, undefined);
    assert.equal(urls.some((url) => url.includes(`/channel/${CH}`) || url.includes("/playlist")), false);
    assert.equal(snapshot.videos[0]!.publishedAt, "2026-06-01T10:00:00+00:00");
  });

  it("keeps the feed sentence when the public pages fail too, or history is off", async () => {
    await assert.rejects(fetchChannel(CH, { fetcher: pages({ feed: 503, playlist: 503 }).fetcher, imageFetcher: null, cache: false }), /Reading the public channel feed failed with HTTP 503\./);
    await assert.rejects(fetchChannel(CH, { fetcher: pages({ feed: 503, channel: 500 }).fetcher, imageFetcher: null, cache: false }), /Reading the public channel feed failed with HTTP 503\./);
    const off = pages({ feed: 503 });
    await assert.rejects(fetchChannel(CH, { fetcher: off.fetcher, imageFetcher: null, cache: false, history: false }), /Reading the public channel feed failed with HTTP 503\./);
    assert.equal(off.urls.some((url) => url.includes("/playlist")), false);
  });

  it("says the same note in Vietnamese", () => {
    assert.equal(FEED_UNREAD, "YouTube's public feed did not answer, so the newest videos have no exact date until their page is read.");
    assert.equal(limitLineVi(FEED_UNREAD), "Nguồn feed công khai của YouTube không trả lời, nên các video mới nhất chưa có ngày chính xác cho đến khi đọc trang của video.");
  });
});
