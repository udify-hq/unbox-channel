// Fictional titles only.
import assert from "node:assert/strict";
import { test } from "node:test";
import { fewVideoBulletsWithTopic } from "../src/report/headline.ts";
import { teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot } from "../src/types.ts";

const long = (i: number) => `The quiet lantern bench workshop story number ${i} from the long winter evening`;

function snap(titles: string[]): ChannelSnapshot {
  return {
    channel: { id: "UCfictionaltitlestyle00001", title: "Fictional Lantern Bench" },
    source: "file",
    videos: titles.map((title, i) => ({ id: `fictsty${String(i).padStart(4, "0")}`, title, durationSeconds: 900, views: 1000 + i })),
  };
}

test("a title style seen in only a few titles is not named in the summary", () => {
  const titles = [...Array.from({ length: 28 }, (_, i) => long(i)), "Short lantern bench", "Another short bench"];
  const rows = fewVideoBulletsWithTopic(teardownChannel(snap(titles)));
  assert.ok(!rows.some((row) => row.topic === "title-style" && /6 words|6 từ/.test(row.en + row.vi)), rows.map((r) => r.en).join("\n"));
});

test("a title style most titles share is still named", () => {
  const titles = Array.from({ length: 12 }, (_, i) => `Lantern bench ${["oak", "ash", "elm", "fir"][i % 4]} night`);
  const rows = fewVideoBulletsWithTopic(teardownChannel(snap(titles)));
  assert.ok(rows.some((row) => row.topic === "title-style"), rows.map((r) => r.en).join("\n"));
});
