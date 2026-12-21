// Fictional channels only. Spec: design/specs/2026-12-21-panel-recent-reports.md (#252).
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addRecent, readRecent, RECENT_KEY, RECENT_MAX, removeRecent, writeRecent, type RecentReport } from "../extension/recent-reports.ts";

const entry = (id: string, savedAt = 1): RecentReport => ({
  html: `<h1>${id}</h1>`,
  markdown: "",
  json: JSON.stringify({ channelId: id, channelTitle: `Fictional ${id}` }),
  channel: `@fictional-${id}`,
  channelId: id,
  title: `Fictional ${id}`,
  savedAt,
});

describe("recent reports", () => {
  it("puts the newest first, replaces a channel's old entry and keeps 10", () => {
    let list: RecentReport[] = [];
    for (const id of ["a", "b", "c"]) list = addRecent(list, entry(id));
    assert.deepEqual(list.map((row) => row.channelId), ["c", "b", "a"]);
    list = addRecent(list, entry("a", 2));
    assert.deepEqual(list.map((row) => row.channelId), ["a", "c", "b"]);
    assert.equal(list[0].savedAt, 2);
    for (let i = 0; i < 12; i += 1) list = addRecent(list, entry(`x${i}`));
    assert.equal(list.length, RECENT_MAX);
    assert.equal(RECENT_MAX, 10);
    assert.equal(list[0].channelId, "x11");
    assert.equal(list.some((row) => row.channelId === "b"), false);
  });

  it("removes one channel only", () => {
    const list = [entry("a"), entry("b")];
    assert.deepEqual(removeRecent(list, "a").map((row) => row.channelId), ["b"]);
  });

  it("reads the list, and moves an older saved report in first", () => {
    assert.equal(RECENT_KEY, "recentReports");
    assert.deepEqual(readRecent({ [RECENT_KEY]: [entry("a"), { bogus: true }] }).map((row) => row.channelId), ["a"]);
    const old = { html: "<h1>old</h1>", markdown: "", json: JSON.stringify({ channelId: "UCold", channelTitle: "Fictional Old" }), channel: "@fictional-old", summary: "✓ @fictional-old" };
    const moved = readRecent({ savedReport: old });
    assert.equal(moved.length, 1);
    assert.equal(moved[0].channelId, "UCold");
    assert.equal(moved[0].title, "Fictional Old");
    assert.equal(moved[0].summary, "✓ @fictional-old");
    assert.deepEqual(readRecent({ [RECENT_KEY]: [entry("UCold", 5)], savedReport: old }).map((row) => row.savedAt), [5]);
    assert.deepEqual(readRecent({}), []);
  });

  it("does not bring back an older saved report once the list has been written", () => {
    const old = { html: "<h1>old</h1>", markdown: "", json: JSON.stringify({ channelId: "UCold", channelTitle: "Fictional Old" }), channel: "@fictional-old" };
    const first = readRecent({ savedReport: old });
    const afterRemove = removeRecent(first, "UCold");
    assert.deepEqual(readRecent({ [RECENT_KEY]: afterRemove, savedReport: old }), []);
  });

  it("drops the oldest entries until storage takes the list", async () => {
    const writes: number[] = [];
    const api = {
      storage: {
        local: {
          set: async (items: Record<string, unknown>) => {
            const list = items[RECENT_KEY] as RecentReport[];
            writes.push(list.length);
            if (list.length > 2) throw new Error("QUOTA_BYTES quota exceeded");
          },
        },
      },
    };
    const kept = await writeRecent(api, [entry("c"), entry("b"), entry("a"), entry("z")]);
    assert.deepEqual(kept.map((row) => row.channelId), ["c", "b"]);
    assert.deepEqual(writes, [4, 3, 2]);
  });
});
