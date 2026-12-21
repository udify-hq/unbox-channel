// Channels, videos, comments and transcripts are invented. No test contacts YouTube.
// Spec: design/specs/2026-12-19-next-video-blueprint.md. Issue #210.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { runBreakdownCommand } from "../src/breakdown-run.ts";
import { buildReport } from "../src/report/build.ts";
import { renderChatSummary } from "../src/report/chat.ts";
import { renderHtml } from "../src/report/html.ts";
import { buildBreakdown } from "../src/signals/breakdown.ts";
import { selectBreakdown } from "../src/signals/breakdown-selection.ts";
import { buildNextVideoIdeas } from "../src/signals/next-video-ideas.ts";
import { buildNextVideoBlueprint, nextVideoBlueprintMarkdown } from "../src/signals/next-video-blueprint.ts";
import { renderMarkdown, teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, TranscriptSegment, Video } from "../src/types.ts";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-01T00:00:00Z");
const BANNED = /\b(clone|viral score|safe|guaranteed|secret|formula)\b|copy what works|makes a video|this will get views/i;

function opening(question: boolean): TranscriptSegment[] {
  const first = question ? "Why does this kettle click before the water boils?" : "Hey everyone, welcome back to the bench.";
  return [
    { startSeconds: 0, text: first },
    { startSeconds: 8, text: "Today the repair starts with the part that failed first." },
    { startSeconds: 16, text: "By the end you will see which screw holds the cover." },
    { startSeconds: 40, text: "The bench lamp stays on while the solder cools." },
  ];
}

function thumb(seed: number, brightness: number, contrast: number, hue: string, textShare: number): Video["thumbnail"] {
  const hash = seed.toString(16).padStart(16, "0");
  return {
    hash,
    brightness,
    contrast,
    hues: [{ name: hue, share: 0.6 }],
    textShare,
    largestShare: 0.4,
  };
}

const channel = (opts: { transcripts?: boolean; thumbs?: boolean; comments?: boolean; lengths?: boolean; count?: number } = {}): ChannelSnapshot => {
  const n = opts.count ?? (opts.thumbs ? 12 : 8);
  return {
    channel: { id: "UCfictionalBlueprint0001", title: "Fictional Blueprint Bench", handle: "fictional-blueprint-bench" },
    source: "file",
    fetchedAt: new Date(NOW).toISOString(),
    videos: Array.from({ length: n }, (_, i): Video => {
      const j = n - 1 - i;
      const segments = opts.transcripts ? opening(j >= 5) : undefined;
      return {
        id: `blue${String(j).padStart(7, "0")}`,
        title: `Fixing the kettle ${j}`,
        durationSeconds: opts.lengths === false ? undefined : 480 + j * 30,
        views: j >= 5 ? 20_000 - j : 1_000 + j,
        publishedAt: new Date(NOW - (40 + 7 * i) * DAY).toISOString(),
        ...(segments ? { transcriptSegments: segments, transcript: segments.map((segment) => segment.text).join(" "), transcriptSource: "file" as const } : {}),
        ...(opts.thumbs ? { thumbnail: thumb(j + 1, 0.4 + j / 100, 0.3 + j / 100, "orange", 0.2) } : {}),
        ...(opts.comments
          ? {
              comments: ["How do I replace the kettle switch?", "How do I replace the kettle switch on an older model?"],
            }
          : {}),
      };
    }),
  };
};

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
  const blueprint = buildNextVideoBlueprint({ teardown, ideas, breakdown, snapshot });
  return { teardown, breakdown, ideas, blueprint };
}

test("each idea gets 3 draft titles from the measured title pattern, and none copies a public title", () => {
  const snapshot = channel({ transcripts: true, lengths: true, comments: true });
  const { ideas, blueprint, teardown } = built(snapshot);
  assert.ok(ideas.ideas.length > 0);
  assert.equal(blueprint.ideas.length, ideas.ideas.length);
  const publicTitles = new Set(snapshot.videos.map((video) => video.title.toLowerCase()));
  for (const idea of blueprint.ideas) {
    assert.equal(idea.titles.length, 3);
    const seen = new Set<string>();
    for (const title of idea.titles) {
      assert.equal(publicTitles.has(title.toLowerCase()), false, title);
      assert.equal(seen.has(title.toLowerCase()), false, title);
      seen.add(title.toLowerCase());
    }
    assert.match(idea.patternNote.en, /Uses the title pattern seen in \d+ of \d+ titles:/);
    assert.doesNotMatch(idea.patternNote.en, BANNED);
  }
  assert.ok(teardown.titleForms.frames.length > 0);
});

test("a measured opening mark and the sweet-spot length are named, and missing ones are omitted", () => {
  const full = built(channel({ transcripts: true, lengths: true, comments: true }));
  assert.ok(full.blueprint.ideas.length > 0);
  assert.equal(full.teardown.hookComparison?.measured, true);
  assert.ok(full.teardown.length.distribution);
  for (const idea of full.blueprint.ideas) {
    assert.ok(idea.opening);
    assert.match(idea.opening.en, /seen in \d+ of \d+/);
    assert.doesNotMatch(idea.opening.en, /Why does this kettle click/);
    assert.ok(idea.length);
    assert.match(idea.length.en, /Target length: between \d+:\d+ and \d+:\d+/);
  }

  const thin = built(channel({ transcripts: false, lengths: false, comments: true, count: 4 }));
  assert.ok(thin.blueprint.ideas.length > 0);
  assert.equal(thin.teardown.hookComparison?.measured ?? false, false);
  assert.equal(thin.teardown.length.distribution, undefined);
  for (const idea of thin.blueprint.ideas) {
    assert.equal(idea.opening, undefined);
    assert.equal(idea.length, undefined);
  }
  const markdown = nextVideoBlueprintMarkdown(thin.blueprint, "en").join("\n");
  assert.doesNotMatch(markdown, /Target length:/);
  assert.doesNotMatch(markdown, /brightness \d/);
});

test("prompts use measured thumbnail, visual, and viewer facts, and omit a measure that was not taken", () => {
  const snapshot = channel({ transcripts: true, thumbs: true, comments: true, lengths: true });
  const { teardown, breakdown, ideas } = built(snapshot);
  breakdown.keep.push({
    id: "visual-keep-framing-close-up",
    part: "keep",
    text: "Close-up framing, seen in 4 of 6 videos.",
    seen: 4,
    of: 6,
    ofWhat: "videos",
    kind: "judgment",
    evidence: [],
    quotes: [],
  });
  const blueprint = buildNextVideoBlueprint({
    teardown,
    ideas,
    breakdown,
    snapshot,
    visualPaces: [4, 6, 8],
  });
  assert.equal(teardown.thumbnails.measured, true);
  assert.equal(teardown.viewerInsights.measured, true);
  const idea = blueprint.ideas[0];
  assert.ok(idea);
  assert.equal(idea.prompts.length, 4);
  const pack = idea.prompts.map((prompt) => prompt.text.en).join("\n");
  assert.match(pack, /10 more titles/);
  assert.match(pack, /brightness/i);
  assert.match(pack, /orange/);
  assert.match(pack, /Close-up framing/);
  assert.match(pack, /picture changes per minute/);
  assert.match(idea.prompts.find((prompt) => prompt.id === "thumbnail")?.text.vi ?? "", /độ sáng đứng giữa/);
  assert.match(idea.prompts.find((prompt) => prompt.id === "visual")?.text.vi ?? "", /lần đổi hình mỗi phút/);
  assert.match(pack, /estimated from preview frames/);
  assert.match(idea.prompts.find((prompt) => prompt.id === "script")?.text.en ?? "", /Viewer question:.*kettle/i);
  assert.match(idea.prompts.find((prompt) => prompt.id === "script")?.text.vi ?? "", /Câu hỏi người xem:.*kettle/i);
  assert.match(idea.prompts.find((prompt) => prompt.id === "titles")?.text.vi ?? "", /Dùng mẫu tiêu đề thấy ở/);
  assert.doesNotMatch(idea.prompts.find((prompt) => prompt.id === "titles")?.text.vi ?? "", /Uses the title pattern/);
  assert.doesNotMatch(pack, BANNED);

  const bare = built(channel({ transcripts: false, thumbs: false, comments: false, lengths: true }));
  const barePack = bare.blueprint.ideas[0]?.prompts.map((prompt) => prompt.text.en).join("\n") ?? "";
  assert.doesNotMatch(barePack, /median brightness/i);
  assert.doesNotMatch(barePack, /picture changes per minute/);
});

test("no idea means no blueprint and no draft title", () => {
  const snapshot = channel({ count: 8 });
  const teardown = teardownChannel(snapshot, { now: NOW });
  const breakdown = buildBreakdown(snapshot, selectBreakdown(snapshot), { videos: [] });
  const blueprint = buildNextVideoBlueprint({
    teardown,
    ideas: { ideas: [], empty: "No idea with enough evidence." },
    breakdown,
    snapshot,
  });
  assert.equal(blueprint.ideas.length, 0);
  assert.deepEqual(nextVideoBlueprintMarkdown(blueprint, "en"), []);
});

test("Markdown, HTML, the chat summary, and the extension show the blueprint in English and Vietnamese", () => {
  const snapshot = channel({ transcripts: true, thumbs: true, comments: true, lengths: true });
  const { teardown, breakdown, ideas, blueprint } = built(snapshot);
  breakdown.nextVideoIdeas = ideas;
  breakdown.nextVideoBlueprint = blueprint;
  const markdown = nextVideoBlueprintMarkdown(blueprint, "en").join("\n");
  assert.match(markdown, /## Next Video Blueprint/);
  assert.match(markdown, /Copy|Draft title|Title variations/);
  assert.doesNotMatch(markdown, BANNED);
  const markdownVi = nextVideoBlueprintMarkdown(blueprint, "vi").join("\n");
  assert.match(markdownVi, /## Bản thiết kế video tiếp theo/);

  const report = buildReport(teardown);
  const html = renderHtml(report, { markdown: renderMarkdown(teardown), nextVideoIdeas: { ideas, breakdown } });
  const english = html.split('<div class="vi"')[0] ?? "";
  const vietnamese = html.split('<div class="vi"')[1] ?? "";
  assert.match(english, /<details class="col next" id="next-en" open>/);
  assert.match(english, /Next Video Blueprint/);
  assert.doesNotMatch(english, /data-blueprint-tab/);
  assert.match(english, /<details class="col channel" id="channel-en" open>/);
  assert.match(english, /Copy Video Production Prompt/);
  assert.match(english, /data-blueprint-copy/);
  // The prompt is shown on the page next to its Copy button, not hidden.
  assert.match(english, /<pre class="prompt-text" id="all-en">[^<]+<\/pre>/);
  assert.doesNotMatch(english, /<pre[^>]*hidden[^>]*id="all-en"/);
  assert.match(html, /execCommand\("copy"\)/);
  assert.match(english, /Copied|data-blueprint-copy/);
  assert.match(vietnamese, /Bản thiết kế video tiếp theo/);
  assert.match(vietnamese, /Sao chép prompt sản xuất video/);
  assert.doesNotMatch(english, BANNED);

  const extension = renderHtml(report, { markdown: renderMarkdown(teardown), nextVideoIdeas: { ideas, breakdown }, surface: "extension" });
  assert.match(extension, /<details class="col next" id="next-en" open>/);
  assert.match(extension, /Copy Video Production Prompt/);

  const chat = renderChatSummary({
    report,
    breakdown,
    ideas,
    reportPath: "report.html",
    cardPath: "card.png",
  });
  assert.match(chat, /## Next Video Blueprint/);
  assert.match(chat, /Title variations/);
});

test("a breakdown run stores the blueprint on the JSON and prints it in Markdown", async () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-blueprint-"));
  const snapshot = channel({ transcripts: true, lengths: true, comments: true });
  const file = join(dir, "channel.json");
  const { writeFileSync } = await import("node:fs");
  writeFileSync(file, JSON.stringify(snapshot));
  const result = await runBreakdownCommand({
    files: [file],
    refs: [],
    drop: [],
    add: [],
    json: true,
    noOpen: true,
    cacheDir: dir,
  });
  assert.equal(result.status, 0, result.stderr);
  const saved = JSON.parse(result.stdout) as { nextVideoBlueprint?: { ideas: unknown[] } };
  assert.ok(saved.nextVideoBlueprint);
  assert.ok((saved.nextVideoBlueprint?.ideas.length ?? 0) > 0);
  const htmlName = result.stderr.match(/Report: (.+\.html)/)?.[1];
  assert.ok(htmlName);
  const html = readFileSync(htmlName, "utf8");
  assert.match(html, /Next Video Blueprint/);
});
