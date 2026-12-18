// Invented in memory. No comment text is written to a file.
import { COMMENT_THEMES, TOP_VS_REST } from "../src/config.ts";
import { commentThemes } from "../src/signals/comment-themes.ts";
import { usualLevel } from "../src/signals/usual-level.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const NOW = Date.parse("2026-12-01T00:00:00Z");
const DAY = 86_400_000;
const videos = 400;
const keywords = 7_000;
const highs = new Set(Array.from({ length: 8 }, (_, i) => 30 + i * 40));
const snapshot: ChannelSnapshot = {
  channel: { id: "UCfictionalLargeComments1", title: "Fictional Bench" },
  source: "file",
  fetchedAt: new Date(NOW).toISOString(),
  videos: Array.from({ length: videos }, (_, i): Video => ({
    id: `fict${String(i).padStart(7, "0")}`,
    title: `Fictional tape ${i}`,
    durationSeconds: 600,
    views: highs.has(i) ? 50_000 : 10_000,
    publishedAt: new Date(NOW - (40 + 7 * i) * DAY).toISOString(),
    comments: Array.from({ length: 20 }, () => "the and to make a"),
  })),
};
// Only videos that receive a usual-level ratio (five neighbours on each side) can become candidates.
const span = videos - 10;
const origin = 5;
for (let k = 0; k < keywords; k++) {
  const word = `motif${k}`;
  const first = origin + (k % span);
  const other = origin + ((k * 17 + 3) % span);
  const second = other === first ? origin + ((k + 1) % span) : other;
  snapshot.videos[first]!.comments![k % 20] += ` ${word}`;
  snapshot.videos[second]!.comments![(k + 3) % 20] += ` ${word}`;
}
const started = performance.now();
const part = commentThemes(snapshot, usualLevel(snapshot, NOW));
const ms = performance.now() - started;
const summary = { ms: Math.round(ms), measured: part.measured, tried: part.tried, shuffles: part.shuffles, minComments: COMMENT_THEMES.minComments };
console.log(JSON.stringify(summary));
const fastEnough = ms < 15_000;
const enoughCandidates = part.measured && part.tried >= 7_000 && part.shuffles === Math.max(TOP_VS_REST.minShuffles, TOP_VS_REST.shufflesPerTrait * part.tried);
if (!fastEnough || !enoughCandidates) process.exit(1);
