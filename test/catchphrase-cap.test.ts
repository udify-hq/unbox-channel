// Channels and videos are invented. No real channel, video, title or transcript is used.
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildBreakdown, CATCHPHRASE_SHOWN, catchphraseMoreNote, catchphraseMoreNoteVi, renderBreakdownParts, type BreakdownInput, type BreakdownVideoInput } from "../src/signals/breakdown.ts";
import type { BreakdownSelection, BreakdownVideo } from "../src/signals/breakdown-selection.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const idOf = (n: number) => `fict${String(n).padStart(7, "0")}`;
const filler = (id: string, count = 20) => Array.from({ length: count }, (_, index) => `${id}w${index}`).join(" ");

const video = (n: number): Video => ({
  id: idOf(n),
  title: `Amber lantern anchor ${n}`,
  durationSeconds: 600,
  views: 10_000 - n,
  publishedAt: "2026-05-01T00:00:00.000Z",
});

const snap = (videos: Video[]): ChannelSnapshot => ({
  channel: { id: "UCfictional0000000000000", title: "Fictional Bench (fictional)" },
  source: "file",
  fetchedAt: "2026-06-01T00:00:00.000Z",
  videos,
});

function selectionOf(videos: Video[]): BreakdownSelection {
  const order = videos.map((item) => item.id);
  const row = (videoId: string): BreakdownVideo => {
    const found = videos.find((item) => item.id === videoId);
    return { videoId, title: found?.title ?? "", ...(found?.views !== undefined ? { views: found.views } : {}), ...(found?.publishedAt ? { publishedAt: found.publishedAt } : {}) };
  };
  return {
    mostViewed: order.slice(0, 5).map(row),
    newest: order.slice(5).map(row),
    order,
    longForm: videos.length,
    dated: videos.length,
    leftOut: { shorts: 0, unknownLength: 0 },
  };
}

const run = (videos: Video[], input: BreakdownInput) => buildBreakdown(snap(videos), selectionOf(videos), input);
const spoken = (id: string, prefix: string): BreakdownVideoInput => ({ videoId: id, text: `${prefix} ${filler(id, 15)}` });

test("overlapping repeated phrases collapse, and the list is capped with a note", () => {
  const videos = Array.from({ length: 6 }, (_, index) => video(index + 1));
  const long = Array.from({ length: 60 }, (_, index) => `span${String(index).padStart(2, "0")}`).join(" ");
  const distinct = Array.from({ length: 12 }, (_, index) => `alpha${index} bravo${index} charlie${index} delta${index} echo${index}`);
  const result = run(videos, {
    videos: videos.map((item, index) => (index < 2 ? spoken(item.id, [long, ...distinct].join(` ${filler(item.id, 8)} `)) : { videoId: item.id, text: filler(item.id) })),
  });
  const lines = result.notToCopy.filter((line) => line.id.startsWith("catchphrase-"));
  const markdown = renderBreakdownParts(result);
  const section = markdown.slice(markdown.indexOf("## What not to copy"));

  assert.equal(CATCHPHRASE_SHOWN, 8);
  assert.equal(lines.length, CATCHPHRASE_SHOWN);
  assert.deepEqual(lines.map((line) => line.id), Array.from({ length: CATCHPHRASE_SHOWN }, (_, index) => `catchphrase-${index + 1}`));
  assert.equal(result.catchphrasesLeftOut, 5);
  assert.match(section, /and 5 more repeated phrases\./);
  assert.equal((section.match(/Said word for word/g) ?? []).length, CATCHPHRASE_SHOWN);
  assert.equal(section.includes("span00"), false);
  assert.equal(JSON.stringify(result).includes("span00"), false);
  assert.equal(catchphraseMoreNote(5), "and 5 more repeated phrases.");
  assert.equal(catchphraseMoreNote(1), "and 1 more repeated phrase.");
  assert.equal(catchphraseMoreNoteVi(5), "và 5 cụm lặp khác.");
  assert.equal(catchphraseMoreNoteVi(1), "và 1 cụm lặp khác.");
});

test("a quiet channel with no catchphrase, and a channel with two distinct lines, stay unchanged", () => {
  const videos = Array.from({ length: 6 }, (_, index) => video(index + 1));
  const quiet = run(videos, { videos: videos.map((item) => ({ videoId: item.id, text: filler(item.id) })) });
  const quietMarkdown = renderBreakdownParts(quiet);
  assert.equal(quiet.notToCopy.some((line) => line.id.startsWith("catchphrase-")), false);
  assert.equal(quiet.catchphrasesLeftOut, undefined);
  assert.match(quietMarkdown, /No signature element found\./);
  assert.equal(quietMarkdown.includes("more repeated phrase"), false);

  const phraseA = "blue kettle whistles at noon";
  const phraseB = "cedar maple olive pine quartz";
  const few = run(videos, {
    videos: videos.map((item, index) => (index < 2 ? spoken(item.id, `${phraseA} ${filler(item.id, 8)} ${phraseB}`) : { videoId: item.id, text: filler(item.id) })),
  });
  const fewLines = few.notToCopy.filter((line) => line.id.startsWith("catchphrase-"));
  const fewMarkdown = renderBreakdownParts(few);
  assert.equal(fewLines.length, 2);
  assert.equal(few.catchphrasesLeftOut, undefined);
  assert.equal(fewMarkdown.includes("more repeated phrase"), false);
  assert.equal(JSON.stringify(few).includes(phraseA), false);
  assert.equal(JSON.stringify(few).includes(phraseB), false);
});
