// Channels, videos and transcripts are invented. No test contacts YouTube.
// Spec: design/specs/2026-12-20-phase2-report-quality.md. Issues #232–#236.
import assert from "node:assert/strict";
import { test } from "node:test";
import { EXPLAIN } from "../src/explain.ts";
import { buildReport } from "../src/report/build.ts";
import { renderChatSummary } from "../src/report/chat.ts";
import { renderHtml } from "../src/report/html.ts";
import { buildBreakdown, renderBreakdownParts, type BreakdownInput, type BreakdownResult, type BreakdownVideoInput } from "../src/signals/breakdown.ts";
import type { BreakdownSelection, BreakdownVideo } from "../src/signals/breakdown-selection.ts";
import { viewsDropNote } from "../src/signals/channel-dna.ts";
import { buildChannelBlueprint, channelBlueprintMarkdown } from "../src/signals/channel-blueprint.ts";
import { selectBreakdown } from "../src/signals/breakdown-selection.ts";
import { buildNextVideoIdeas } from "../src/signals/next-video-ideas.ts";
import { buildNextVideoBlueprint, draftFromExample } from "../src/signals/next-video-blueprint.ts";
import { hookComparison } from "../src/signals/hook-comparison.ts";
import { renderMarkdown, teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, TranscriptSegment, Video } from "../src/types.ts";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-01T00:00:00Z");
const BANNED = /\b(clone|viral score|safe|guaranteed|secret|formula)\b|copy what works|makes a video|this will get views/i;

const idOf = (n: number) => `fict${String(n).padStart(7, "0")}`;
const pad = (id: string, count = 20) => Array.from({ length: count }, (_, index) => `${id}w${index}`).join(" ");

const video = (n: number, extra: Partial<Video> = {}): Video => ({
  id: idOf(n),
  title: `Amber lantern anchor ${n}`,
  durationSeconds: 600,
  views: 10_000 - n,
  publishedAt: "2026-05-01T00:00:00.000Z",
  ...extra,
});

const snap = (videos: Video[]): ChannelSnapshot => ({
  channel: { id: "UCfictional0000000000000", title: "Fictional Bench (fictional)" },
  source: "file",
  fetchedAt: new Date(NOW).toISOString(),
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

function opening(kind: "question" | "greeting" | "story" | "plain"): TranscriptSegment[] {
  const first =
    kind === "question"
      ? "Why does this kettle click before the water boils?"
      : kind === "greeting"
        ? "Hey everyone, welcome back to the bench."
        : kind === "story"
          ? "Picture this. You are standing in the quiet harbor in 1984."
          : "The switch sits under the handle and the wire runs to the base.";
  return [
    { startSeconds: 0, text: first },
    { startSeconds: 8, text: "Today the repair starts with the part that failed first." },
    { startSeconds: 16, text: "By the end you will see which screw holds the cover." },
    { startSeconds: 40, text: "The bench lamp stays on while the solder cools." },
  ];
}

function hookChannel(opts: { n?: number; ageDays?: (j: number) => number; views?: (j: number) => number; kind?: (j: number) => "question" | "greeting" | "story" | "plain" } = {}): ChannelSnapshot {
  const n = opts.n ?? 8;
  return {
    channel: { id: "UCfictionalHookBench00000", title: "Fictional Hook Bench", handle: "fictional-hook-bench" },
    source: "file",
    fetchedAt: new Date(NOW).toISOString(),
    videos: Array.from({ length: n }, (_, i): Video => {
      const j = n - 1 - i;
      const segments = opening(opts.kind ? opts.kind(j) : j >= 5 ? "question" : "greeting");
      return {
        id: `hook${String(j).padStart(7, "0")}`,
        title: `Fixing the kettle ${j}`,
        durationSeconds: 600,
        views: opts.views ? opts.views(j) : j >= 5 ? 20_000 - j : 1_000 + j,
        publishedAt: new Date(NOW - (opts.ageDays ? opts.ageDays(j) : 40 + 7 * i) * DAY).toISOString(),
        transcriptSegments: segments,
        transcript: segments.map((segment) => segment.text).join(" "),
        transcriptSource: "file",
      };
    }),
  };
}

function blueprintChannel(): ChannelSnapshot {
  return {
    channel: { id: "UCfictionalBlueprint0001", title: "Fictional Blueprint Bench", handle: "fictional-blueprint-bench" },
    source: "file",
    fetchedAt: new Date(NOW).toISOString(),
    videos: Array.from({ length: 8 }, (_, i): Video => {
      const j = 7 - i;
      const segments = opening(j >= 5 ? "question" : "greeting");
      return {
        id: `blue${String(j).padStart(7, "0")}`,
        title: `Fixing the kettle ${j}`,
        durationSeconds: 480 + j * 30,
        views: j >= 5 ? 20_000 - j : 1_000 + j,
        publishedAt: new Date(NOW - (40 + 7 * i) * DAY).toISOString(),
        transcriptSegments: segments,
        transcript: segments.map((segment) => segment.text).join(" "),
        transcriptSource: "file",
        comments: ["How do I replace the kettle switch?", "How do I replace the kettle switch on an older model?"],
      };
    }),
  };
}

function built(snapshot: ChannelSnapshot) {
  const teardown = teardownChannel(snapshot, { now: NOW });
  const breakdown = buildBreakdown(snapshot, selectBreakdown(snapshot), {
    videos: snapshot.videos.map((video) =>
      video.transcriptSegments
        ? { videoId: video.id, segments: video.transcriptSegments }
        : { videoId: video.id, status: "could not fetch" as const },
    ),
  });
  const ideas = buildNextVideoIdeas(teardown, breakdown, {});
  const nextVideo = buildNextVideoBlueprint({ teardown, ideas, breakdown, snapshot });
  const blueprint = buildChannelBlueprint({ teardown, ideas, breakdown, snapshot });
  return { teardown, breakdown, ideas, nextVideo, blueprint };
}

test("filler windows stay off the catchphrase list, and a 0–30s opening is listed first", () => {
  const videos = Array.from({ length: 6 }, (_, index) => video(index + 1));
  const result = run(videos, {
    videos: videos.map((item, index): BreakdownVideoInput => {
      if (index < 2) {
        return {
          videoId: item.id,
          segments: [
            { startSeconds: 12, text: `blue kettle whistles at noon ${pad(item.id, 15)}` },
            { startSeconds: 40, text: `and if you want to ${pad(item.id, 12)}` },
          ],
        };
      }
      if (index < 4) {
        return { videoId: item.id, text: `and if you want to ${pad(item.id, 18)}` };
      }
      return { videoId: item.id, text: pad(item.id) };
    }),
  });
  const lines = result.notToCopy.filter((line) => line.id.startsWith("catchphrase-"));
  assert.ok(lines.length > 0);
  assert.equal(lines[0]?.text, 'Repeated in 2 videos: "blue kettle whistles at noon".');
  assert.equal(lines.some((line) => /and if you want to/.test(line.text)), false);
  assert.equal(lines.some((line) => /all the way to the|at the edge of the/.test(line.text)), false);
  const markdown = renderBreakdownParts(result);
  assert.doesNotMatch(markdown, /and if you want to/);
  assert.doesNotMatch(markdown, BANNED);
  assert.match(EXPLAIN.breakdown, /filler|0–30|30 seconds/i);
});

test("quiet: only filler repeats, so no catchphrase line is printed", () => {
  const videos = Array.from({ length: 6 }, (_, index) => video(index + 1));
  const result = run(videos, {
    videos: videos.map((item, index) =>
      index < 2
        ? { videoId: item.id, text: `and if you want to ${pad(item.id, 18)}` }
        : { videoId: item.id, text: pad(item.id) },
    ),
  });
  assert.equal(result.notToCopy.some((line) => line.id.startsWith("catchphrase-")), false);
});

test("storytelling openings mark scene and setting, and the callout names the difference", () => {
  const snapshot = hookChannel({ kind: (j) => (j >= 5 ? "story" : "greeting") });
  const teardown = teardownChannel(snapshot, { now: NOW });
  const comparison = hookComparison(snapshot, teardown);
  assert.equal(comparison.measured, true);
  assert.ok(comparison.top.every((video) => video.marks.includes("scene")));
  assert.ok(comparison.top.every((video) => video.marks.includes("setting")));
  assert.match(comparison.callout.en, /scene|setting|picture|harbor|place/i);
  assert.match(comparison.callout.en, /seen in \d+ of \d+/);
  assert.doesNotMatch(comparison.callout.en, BANNED);
  assert.match(comparison.callout.vi, /thấy ở \d+ trên \d+/);
  const markdown = renderMarkdown(teardown);
  assert.match(markdown, /## Opening hooks/);
  const html = renderHtml(buildReport(teardown), { markdown });
  assert.match(html, /Picture this/);
  assert.match(EXPLAIN["hook-comparison"], /scene|setting|tension/i);
});

test("quiet: matching storytelling openings print no mark difference", () => {
  const snapshot = hookChannel({ kind: () => "story" });
  const comparison = hookComparison(snapshot, teardownChannel(snapshot, { now: NOW }));
  assert.equal(comparison.measured, true);
  assert.ok(comparison.top.every((video) => video.marks.includes("scene") && video.marks.includes("setting")));
  assert.ok(comparison.bottom.every((video) => video.marks.includes("scene") && video.marks.includes("setting")));
  assert.match(comparison.callout.en, /do not show a clear difference/);
  assert.match(comparison.callout.vi, /không cho thấy khác biệt rõ/);
});

test("may and a bare in-the phrase do not count as a setting, and a stakes phrase is not also tension", () => {
  const snapshot = hookChannel({
    kind: () => "plain",
  });
  for (const video of snapshot.videos) {
    const text = "You may check the switch in the morning. If you leave the cover loose, the lamp stays dark.";
    video.transcriptSegments = [
      { startSeconds: 0, text },
      { startSeconds: 40, text: "The bench lamp stays on while the solder cools and the joint is checked twice." },
    ];
    video.transcript = video.transcriptSegments.map((segment) => segment.text).join(" ");
  }
  const comparison = hookComparison(snapshot, teardownChannel(snapshot, { now: NOW }));
  assert.equal(comparison.measured, true);
  for (const video of [...comparison.top, ...comparison.bottom]) {
    assert.equal(video.marks.includes("setting"), false, video.quote);
    assert.equal(video.marks.includes("scene"), false, video.quote);
    assert.equal(video.marks.includes("tension"), false, video.quote);
    assert.equal(video.marks.includes("stakes"), true, video.quote);
  }
});

test("videos under 7 days stay out of the bottom opening group", () => {
  const snapshot = hookChannel({
    ageDays: (j) => (j === 0 ? 2 : 40 + j),
    views: (j) => (j === 0 ? 100 : 20_000 - j),
    kind: (j) => (j >= 5 ? "question" : "greeting"),
  });
  const teardown = teardownChannel(snapshot, { now: NOW });
  const comparison = hookComparison(snapshot, teardown);
  assert.equal(comparison.measured, true);
  const young = new Set(["hook0000000"]);
  assert.equal(comparison.bottom.some((video) => young.has(video.id)), false);
  assert.equal(comparison.bottom.length, 3);
});

test("too few mature openings print a clear note instead of a comparison", () => {
  const snapshot = hookChannel({
    n: 4,
    ageDays: (j) => (j === 3 ? 40 : 2),
    views: (j) => 8_000 - j * 500,
    kind: (j) => (j >= 2 ? "question" : "greeting"),
  });
  const teardown = teardownChannel(snapshot, { now: NOW });
  const comparison = hookComparison(snapshot, teardown);
  assert.equal(comparison.measured, false);
  assert.match(comparison.note?.en ?? "", /Too few videos older than 7 days remain to compare openings/);
  assert.match(comparison.note?.vi ?? "", /Chưa đủ video hơn 7 ngày để so mở đầu/);
  assert.match(comparison.note?.en ?? "", /outside the top 2, 1 of 2 readable openings are from videos older than 7 days, 2 needed\./);
  assert.match(comparison.note?.vi ?? "", /cần 2 mở đầu đọc được từ video đăng hơn 7 ngày ngoài nhóm đầu, mới có 1 \(trong 2 mở đầu còn lại\)\./);
  const markdown = renderMarkdown(teardown);
  assert.match(markdown, /Too few videos older than 7 days remain to compare openings/);
  const html = renderHtml(buildReport(teardown), { markdown });
  const english = html.split('<div class="vi"')[0] ?? "";
  const vietnamese = html.split('<div class="vi"')[1] ?? "";
  assert.match(english, /Too few videos older than 7 days remain to compare openings/);
  assert.match(vietnamese, /Chưa đủ video hơn 7 ngày để so mở đầu/);
});

test("views-drop leaves out videos under 7 days and explains when too few older videos remain", () => {
  const older = Array.from({ length: 8 }, (_, index) =>
    video(index + 1, {
      title: `Fictional older hit ${index + 1}`,
      views: 1_000_000 - index * 10_000,
      publishedAt: new Date(NOW - (200 + index) * DAY).toISOString(),
    }),
  );
  const young = [4_500, 12_000, 20_000, 40_000, 82_000].map((views, index) =>
    video(20 + index, {
      title: `Fictional newest tape ${index + 1}`,
      views,
      publishedAt: new Date(NOW - (2 + index) * DAY).toISOString(),
    }),
  );
  const youngDrop = viewsDropNote(teardownChannel(snap([...young, ...older]), { now: NOW }));
  assert.ok(youngDrop);
  assert.match(youngDrop.en, /under 7 days/);
  assert.match(youngDrop.en, /too few older videos remain/i);
  assert.doesNotMatch(youngDrop.en, /The 5 newest videos have 4,500/);
  assert.match(youngDrop.vi, /7 ngày/);

  const mature = [4_500, 12_000, 20_000, 40_000, 82_000].map((views, index) =>
    video(20 + index, {
      title: `Fictional newest tape ${index + 1}`,
      views,
      publishedAt: new Date(NOW - (40 + index) * DAY).toISOString(),
    }),
  );
  const matureDrop = viewsDropNote(teardownChannel(snap([...mature, ...older]), { now: NOW }));
  assert.ok(matureDrop);
  assert.match(matureDrop.en, /The 5 newest videos have 4,500 to 82,000 views/);
});

test("a frame draft keeps the example title's words and leaves no dangling connector", () => {
  assert.equal(draftFromExample("fixing [name] of [name]", "Fixing Brass Lamps of Old Harbor", "lantern", "11"), "Fixing Lantern of Old Harbor");
  assert.equal(draftFromExample("[-ing word] the […] of […]", "Mending the kettle of grandma", "toaster", "11"), "Mending the toaster of grandma");
  assert.equal(draftFromExample("fixing the […] of the […]", "Fixing the lamp of the old shed", "lantern", "11", ["Fixing the rope of the old shed"]), "Fixing the lantern of the old shed");
});

test("the chat summary still names a series when catchphrases fill the first 3 what-not-to-copy lines", () => {
  const snapshot = blueprintChannel();
  const { teardown, breakdown, ideas } = built(snapshot);
  const report = buildReport(teardown);
  const line = (id: string, text: string): BreakdownResult["notToCopy"][number] => ({
    id,
    part: "not-to-copy",
    text,
    seen: 3,
    of: 6,
    ofWhat: "readable videos",
    kind: "measured",
    evidence: [],
    quotes: [],
  });
  const crowded: BreakdownResult = {
    ...breakdown,
    notToCopy: [
      line("catchphrase-1", 'Repeated in 2 videos: "blue kettle whistles at noon".'),
      line("catchphrase-2", 'Repeated in 2 videos: "amber lantern sits by noon".'),
      line("catchphrase-3", 'Repeated in 2 videos: "quiet bench lamp stays on".'),
      line("catchphrase-4", 'Repeated in 2 videos: "copper wire runs to base".'),
      line("series-1", 'Series name "Hidden History", seen in 3 of 6 titles.'),
    ],
  };
  const chat = renderChatSummary({
    report,
    breakdown: crowded,
    ideas,
    reportPath: "/tmp/unbox-fictional/report.html",
    cardPath: "/tmp/unbox-fictional/report-card.png",
  });
  const playbook = chat.split("## Channel playbook")[1]?.split("##")[0] ?? "";
  assert.match(playbook, /blue kettle whistles at noon/);
  assert.match(playbook, /Hidden History/);
  assert.equal((playbook.match(/Hidden History/g) ?? []).length, 1);

  const alreadyShown: BreakdownResult = {
    ...breakdown,
    notToCopy: [
      line("series-1", 'Series name "Hidden History", seen in 3 of 6 titles.'),
      line("catchphrase-1", 'Repeated in 2 videos: "blue kettle whistles at noon".'),
    ],
  };
  const quiet = renderChatSummary({
    report,
    breakdown: alreadyShown,
    ideas,
    reportPath: "/tmp/unbox-fictional/report.html",
    cardPath: "/tmp/unbox-fictional/report-card.png",
  });
  assert.equal((quiet.match(/Hidden History/g) ?? []).length, 1);
});

test("a one-word topic does not fill two frame slots with the same word", () => {
  const nouns = ["lantern", "harbor", "wick", "lamp", "switch", "cover", "joint", "bench"];
  const objects = ["glass", "rope", "oil", "shade", "wire", "screw", "solder", "clamp"];
  const snapshot: ChannelSnapshot = {
    channel: { id: "UCfictionalTwoSlot000001", title: "Fictional Two Slot Bench", handle: "fictional-two-slot-bench" },
    source: "file",
    fetchedAt: new Date(NOW).toISOString(),
    videos: Array.from({ length: 8 }, (_, i): Video => {
      const j = 7 - i;
      const segments = opening(j >= 5 ? "question" : "greeting");
      return {
        id: `slot${String(j).padStart(7, "0")}`,
        title: `Fixing ${nouns[j]} of ${objects[j]}`,
        durationSeconds: 480 + j * 30,
        views: j >= 5 ? 20_000 - j : 1_000 + j,
        publishedAt: new Date(NOW - (40 + 7 * i) * DAY).toISOString(),
        transcriptSegments: segments,
        transcript: segments.map((segment) => segment.text).join(" "),
        transcriptSource: "file",
        comments: ["How do I replace the kettle switch?", "How do I replace the kettle switch on an older model?"],
      };
    }),
  };
  const { teardown, nextVideo, blueprint } = built(snapshot);
  assert.ok(teardown.titleForms.frames.some((frame) => (frame.pattern.match(/\[…\]/g) ?? []).length >= 2), teardown.titleForms.frames.map((frame) => frame.pattern).join(" | "));
  for (const idea of nextVideo.ideas) {
    for (const title of idea.titles) {
      assert.doesNotMatch(title, /\b(\w+)\b.*\b\1\b/i, title);
      assert.doesNotMatch(title, /\b(of|the|a|an|to|and|or)\s*$/i, title);
    }
    assert.match(idea.patternNote.en, /placeholder/i);
    assert.match(idea.patternNote.vi, /chỗ trống/i);
  }
  for (const slot of blueprint.roadmap) {
    assert.doesNotMatch(slot.workingTitle, /\b(\w+)\b.*\b\1\b/i, slot.workingTitle);
    assert.doesNotMatch(slot.workingTitle, /\b(of|the|a|an|to|and|or)\s*$/i, slot.workingTitle);
  }
});

test("draft titles fill the measured frame and launch slots carry a working title", () => {
  const snapshot = blueprintChannel();
  const { teardown, nextVideo, blueprint } = built(snapshot);
  assert.ok(teardown.titleForms.frames.length > 0);
  const frame = teardown.titleForms.frames[0]!.pattern.toLowerCase();
  const frameWords = frame.split(/\s+/).filter((word) => word !== "" && !word.startsWith("["));
  assert.ok(nextVideo.ideas.length > 0);
  for (const idea of nextVideo.ideas) {
    assert.equal(idea.titles.length, 3);
    for (const title of idea.titles) {
      assert.doesNotMatch(title, /^Why .+\?$/);
      assert.doesNotMatch(title, /what to check first/i);
      assert.doesNotMatch(title, /the first check/i);
      assert.doesNotMatch(title, /\b(\w+)\s+\1\b/i);
      assert.ok(frameWords.some((word) => title.toLowerCase().includes(word)), title);
    }
  }
  assert.ok(blueprint.roadmap.length > 0);
  const publicTitles = new Set(snapshot.videos.map((item) => item.title.toLowerCase()));
  for (const slot of blueprint.roadmap) {
    assert.ok(slot.workingTitle);
    assert.doesNotMatch(slot.workingTitle, /\b(\w+)\s+\1\b/i);
    assert.equal(publicTitles.has(slot.workingTitle.toLowerCase()), false, slot.workingTitle);
    assert.match(slot.why.en, /pillar|topic|seen in|comments|idea/i);
    assert.doesNotMatch(slot.workingTitle, BANNED);
  }
  const markdown = channelBlueprintMarkdown(blueprint, "en").join("\n");
  assert.match(markdown, new RegExp(blueprint.roadmap[0]!.workingTitle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  const html = renderHtml(buildReport(teardown), { nextVideoIdeas: { ideas: built(snapshot).ideas, breakdown: built(snapshot).breakdown } });
  assert.doesNotMatch(html, /\bclone\b/i);
});

test("channel prompts drop repeated DNA prefixes, name a title pattern once, and do not deny a measured comparison", () => {
  const snapshot = blueprintChannel();
  const { teardown, blueprint } = built(snapshot);
  assert.equal(teardown.hookComparison?.measured, true);
  const pattern = teardown.titleForms.frames[0]?.pattern;
  assert.ok(pattern);
  assert.doesNotMatch(blueprint.prompt.en, /Measured DNA:/);
  assert.doesNotMatch(blueprint.prompt.vi, /DNA đã đo:/);
  assert.equal(blueprint.prompt.en.split(pattern).length - 1, 1);
  assert.doesNotMatch(blueprint.prompt.en, /Openings were not compared/);
  assert.doesNotMatch(blueprint.prompt.vi, /Chưa so mở đầu/);
  assert.doesNotMatch(blueprint.prompt.en, BANNED);

  const same = hookChannel({ kind: () => "plain" });
  const quiet = built(same);
  assert.equal(quiet.teardown.hookComparison?.measured, true);
  assert.doesNotMatch(quiet.blueprint.prompt.en, /Openings were not compared/);
  assert.doesNotMatch(quiet.blueprint.prompt.vi, /Chưa so mở đầu/);
  assert.match(quiet.blueprint.prompt.en, /compared|no clear difference/i);

  const thinSnapshot = hookChannel({ n: 3, kind: () => "plain" });
  for (const video of thinSnapshot.videos) {
    delete video.transcriptSegments;
    delete video.transcript;
    delete video.transcriptSource;
  }
  const thin = built(thinSnapshot);
  assert.equal(thin.teardown.hookComparison?.measured ?? false, false);
  assert.match(thin.blueprint.prompt.en, /Openings were not compared/);
  assert.match(thin.blueprint.prompt.vi, /Chưa so mở đầu/);

  const chat = renderChatSummary({
    report: buildReport(teardown),
    breakdown: built(snapshot).breakdown,
    ideas: built(snapshot).ideas,
    reportPath: "/tmp/unbox-fictional/report.html",
    cardPath: "/tmp/unbox-fictional/report-card.png",
  });
  assert.doesNotMatch(chat, /Measured DNA:/);
});
