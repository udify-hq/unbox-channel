// Channels and videos are invented. No real channel or video is named.
// Spec: design/specs/2026-12-07-outperformer-label.md
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { OUTPERFORMER } from "../src/config.ts";
import { EXPLAIN } from "../src/explain.ts";
import { usualLevel } from "../src/signals/usual-level.ts";
import { ratioShown } from "../src/stats.ts";
import { renderMarkdown, teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-01T00:00:00Z");

/** 40 long-form videos, newest first, one a week; the usual level is 10,000. */
const channel = (n: number, views: (i: number) => number): ChannelSnapshot => ({
  channel: { id: "UCfictional0000000000000", title: "Fictional" },
  source: "youtube-data-api",
  videos: Array.from({ length: n }, (_, i): Video => ({ id: `vid${String(i).padStart(8, "0")}`, title: `Fictional video ${i}`, durationSeconds: 600, views: views(i), publishedAt: new Date(NOW - (40 + 7 * i) * DAY).toISOString() })),
});
const at = (ratios: Record<number, number>) => channel(40, (i) => Math.round((ratios[i] ?? 1) * 10_000));
const line = (s: ChannelSnapshot, id: number) => usualLevel(s, NOW).videos.find((v) => v.id === `vid${String(id).padStart(8, "0")}`)!;

test("the threshold is the one in the approved spec, and explain names it as provisional", () => {
  assert.deepEqual(OUTPERFORMER, { ratio: 3, provisional: true });
  assert.match(EXPLAIN["usual-level"]!, /3\.0× or more, as printed, are labelled 'outperformer \(provisional\)'/);
  assert.doesNotMatch(EXPLAIN["usual-level"]!, /There is no label/);
});

test("the shown ratio rounds half away from zero to one decimal", () => {
  assert.equal(ratioShown(2.95), 3);
  assert.equal(ratioShown(2.94), 2.9);
  assert.equal(ratioShown(3), 3);
  assert.equal(ratioShown(12.04), 12);
});

test("case 1: labelled at 3.0×, not at 2.9×; decided on the printed number", () => {
  const s = at({ 12: 3, 16: 2.9, 20: 2.95, 24: 2.94 });
  assert.equal(line(s, 12).outperformer, true);
  assert.equal(line(s, 16).outperformer, false);
  assert.equal(line(s, 20).outperformer, true, "2.95 prints 3.0×");
  assert.equal(line(s, 24).outperformer, false, "2.94 prints 2.9×");
  assert.deepEqual(usualLevel(s, NOW).outperformer, { ratio: 3, provisional: true, count: 2 });
});

test("case 2: no label when the part is not measured", () => {
  const s = channel(2, (i) => (i === 0 ? 100_000 : 10_000));
  const u = usualLevel(s, NOW);
  assert.equal(u.measured, false);
  assert.deepEqual(u.outperformer, { ratio: 3, provisional: true, count: 0 });
});

test("case 3: a high video with no ratio (too close to the edge) is not labelled", () => {
  const u = usualLevel(at({ 0: 8 }), NOW);
  assert.equal(u.videos.some((v) => v.id === "vid00000000"), false);
  assert.equal(u.outperformer.count, 0);
});

test("case 4: flat and rising example channels have no labelled video", () => {
  for (const name of ["flat-channel", "rising-channel"]) {
    const s = JSON.parse(readFileSync(`examples/channels/${name}.json`, "utf8")) as ChannelSnapshot;
    const t = teardownChannel(s);
    assert.equal(t.usualLevel.outperformer.count, 0, name);
  }
});

test("case 5: the label is always printed with (provisional), with the count sentence and a Label column", () => {
  const t = teardownChannel(at({ 12: 5.2, 16: 2.3 }), { now: NOW, top: 5 });
  const md = renderMarkdown(t);
  assert.match(md, /\| Title \| Views \| Usual level \| Ratio \| Label \| Date \|/);
  assert.match(md, /\| Fictional video 12 \| 52,000 \| 10,000 \| 5\.2× \| outperformer \(provisional\) \| /);
  assert.match(md, /\| Fictional video 16 \| 23,000 \| 10,000 \| 2\.3× \| {2}\| /);
  assert.match(md, /1 of 30 measured videos are at 3\.0× or more \(outperformer, provisional threshold\)\./);
  assert.equal((md.match(/outperformer(?! \(provisional\))(?!, provisional threshold)/g) ?? []).length, 0, "no bare label");
  const none = renderMarkdown(teardownChannel(at({}), { now: NOW }));
  assert.match(none, /0 of 30 measured videos are at 3\.0× or more\./);
});
