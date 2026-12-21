import { test } from "node:test";
import assert from "node:assert/strict";
import { enrichSample } from "../src/ingest/enrich.ts";
import type { ChannelSnapshot } from "../src/types.ts";

// Fictional channel: two long-form videos and two Shorts (one known by its length, one by the feed's /shorts/ link).
const snapshot: ChannelSnapshot = {
  channel: { id: "UCfictional", title: "Fictional Workshop" },
  source: "public-pages",
  videos: [
    { id: "long1", title: "A long workshop tour", views: 1000, durationSeconds: 900, publishedAt: "2026-11-01T00:00:00Z" },
    { id: "short1", title: "Quick tip", views: 50000, durationSeconds: 40, publishedAt: "2026-11-02T00:00:00Z" },
    { id: "short2", title: "Another quick tip", views: 40000, short: true, publishedAt: "2026-11-03T00:00:00Z" },
    { id: "long2", title: "Building a bench", views: 2000, durationSeconds: 1200, publishedAt: "2026-11-04T00:00:00Z" },
  ],
};

test("a sampled read never fetches a Short's watch page", async () => {
  const urls: string[] = [];
  const pages = async (url: string) => {
    urls.push(url);
    return { ok: true, status: 200, text: async () => "<html></html>" };
  };
  const progress: number[] = [];
  await enrichSample(snapshot, pages, null, {
    frames: false, comments: false, maxSheets: 0, recentVideos: 20, mostViewedVideos: 10,
    onProgress: (done) => progress.push(done), now: Date.parse("2026-12-01T00:00:00Z"),
  });
  const watched = urls.filter((u) => u.includes("/watch?v=")).map((u) => new URL(u).searchParams.get("v"));
  assert.deepEqual([...new Set(watched)].sort(), ["long1", "long2"]);
  // An unreadable watch page still moves the progress line.
  assert.deepEqual(progress, [1, 2]);
});
