// Channels, videos, comments and transcripts are invented. No test contacts YouTube.
// Spec: design/specs/2026-12-19-channel-blueprint.md. Issue #213.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { runBreakdownCommand } from "../src/breakdown-run.ts";
import { buildReport } from "../src/report/build.ts";
import { renderChatSummary } from "../src/report/chat.ts";
import { renderHtml } from "../src/report/html.ts";
import { buildBreakdown } from "../src/signals/breakdown.ts";
import { selectBreakdown } from "../src/signals/breakdown-selection.ts";
import { buildChannelBlueprint, channelBlueprintMarkdown } from "../src/signals/channel-blueprint.ts";
import { buildNextVideoIdeas } from "../src/signals/next-video-ideas.ts";
import { buildNextVideoBlueprint } from "../src/signals/next-video-blueprint.ts";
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
  return {
    hash: seed.toString(16).padStart(16, "0"),
    brightness,
    contrast,
    hues: [{ name: hue, share: 0.6 }],
    textShare,
    largestShare: 0.4,
  };
}

const channel = (opts: { transcripts?: boolean; thumbs?: boolean; comments?: boolean; lengths?: boolean; count?: number } = {}): ChannelSnapshot => {
  const n = opts.count ?? 12;
  return {
    channel: { id: "UCfictionalChannelPlan0001", title: "Fictional Channel Plan Bench", handle: "fictional-channel-plan" },
    source: "file",
    fetchedAt: new Date(NOW).toISOString(),
    videos: Array.from({ length: n }, (_, i): Video => {
      const j = n - 1 - i;
      const segments = opts.transcripts ? opening(j >= 5) : undefined;
      return {
        id: `plan${String(j).padStart(7, "0")}`,
        title: j % 3 === 0 ? `Fixing the kettle ${j}` : j % 3 === 1 ? `Fixing the toaster ${j}` : `Fixing the lamp ${j}`,
        durationSeconds: opts.lengths === false ? undefined : 480 + j * 30,
        views: j >= 5 ? 20_000 - j : 1_000 + j,
        publishedAt: new Date(NOW - (40 + 7 * i) * DAY).toISOString(),
        ...(segments ? { transcriptSegments: segments, transcript: segments.map((segment) => segment.text).join(" "), transcriptSource: "file" as const } : {}),
        ...(opts.thumbs ? { thumbnail: thumb(j + 1, 0.4 + j / 100, 0.3 + j / 100, "orange", 0.2) } : {}),
        ...(opts.comments
          ? {
              comments: [
                "How do I replace the kettle switch?",
                "How do I replace the kettle switch on an older model?",
                "Please cover the kettle lid next.",
                "Please cover the kettle lid on a steel pot.",
                "The audio is too quiet to hear.",
                "The audio is too quiet on the last repair.",
              ],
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
  const nextVideo = buildNextVideoBlueprint({ teardown, ideas, breakdown, snapshot });
  const blueprint = buildChannelBlueprint({ teardown, ideas, breakdown, snapshot });
  return { teardown, breakdown, ideas, nextVideo, blueprint };
}

test("positioning names the measured niche and a viewer gap, and sparse comments invent no gap", () => {
  const full = built(channel({ transcripts: true, comments: true, lengths: true }));
  assert.ok(full.teardown.topics.groups.length > 0);
  assert.equal(full.teardown.viewerInsights.measured, true);
  const text = full.blueprint.positioning.map((line) => line.en).join("\n");
  assert.match(text, /kettle/i);
  assert.match(text, /comment/i);
  assert.doesNotMatch(text, BANNED);

  const sparse = built(channel({ transcripts: false, comments: false, lengths: true }));
  assert.equal(sparse.teardown.viewerInsights.measured, false);
  const sparseText = sparse.blueprint.positioning.map((line) => line.en).join("\n");
  assert.match(sparseText, /Comments were not measured/);
  assert.doesNotMatch(sparseText, /Viewer critique:/);
  assert.doesNotMatch(sparseText, /Viewer question:/);
});

test("the production system prints measured parts and omits a part that was not measured", () => {
  const full = built(channel({ transcripts: true, thumbs: true, comments: true, lengths: true }));
  const system = full.blueprint.system.map((part) => `${part.label.en}: ${part.text.en}`).join("\n");
  assert.match(system, /Title patterns/);
  assert.match(system, /seen in \d+ of \d+/);
  assert.ok(full.teardown.hookComparison?.measured);
  assert.match(system, /Opening/);
  assert.match(system, /Target length/);
  assert.match(system, /\d+:\d+/);
  assert.match(system, /Thumbnail/);
  assert.match(system, /brightness/i);
  assert.match(system, /cadence/i);
  assert.doesNotMatch(system, BANNED);

  const thin = built(channel({ transcripts: false, thumbs: false, comments: false, lengths: false, count: 4 }));
  const thinSystem = thin.blueprint.system.map((part) => part.label.en).join("\n");
  assert.doesNotMatch(thinSystem, /Opening/);
  assert.doesNotMatch(thinSystem, /Target length/);
  assert.doesNotMatch(thinSystem, /Thumbnail/);
  assert.doesNotMatch(channelBlueprintMarkdown(thin.blueprint, "en").join("\n"), /brightness \d/);
});

test("the launch sequence stays within 10 slots, names why, and does not copy a public title", () => {
  const snapshot = channel({ transcripts: true, comments: true, lengths: true });
  const { blueprint } = built(snapshot);
  assert.ok(blueprint.roadmap.length > 0);
  assert.ok(blueprint.roadmap.length <= 10);
  const publicTitles = new Set(snapshot.videos.map((video) => video.title.toLowerCase()));
  for (const slot of blueprint.roadmap) {
    assert.equal(publicTitles.has(slot.topic.toLowerCase()), false, slot.topic);
    assert.match(slot.why.en, /seen in|comments|idea|topic/i);
    assert.doesNotMatch(slot.why.en, BANNED);
  }

  const small = built(channel({ count: 4, comments: false, transcripts: false, lengths: true }));
  assert.ok(small.blueprint.roadmap.length < 10);
  for (const slot of small.blueprint.roadmap) {
    assert.equal(publicTitles.has(slot.topic.toLowerCase()), false);
  }
});

test("an idea with no measured topic adds no filler launch slot", () => {
  const snapshot = channel({ count: 4, comments: false, transcripts: false, lengths: true });
  const { teardown, breakdown } = built(snapshot);
  assert.equal(teardown.topics.groups.length, 0);
  const ideas = {
    ideas: [{
      id: "hook:keep:questionEarly",
      kind: "hook" as const,
      evidenceKind: "measured" as const,
      pointsTo: [{ type: "keep" as const, lineId: "keep:questionEarly" }],
      lines: ["Main question early, seen in 2 of 4 readable videos."],
      evidence: [],
      standApart: { change: [], notToCopy: [] },
    }],
  };
  const blueprint = buildChannelBlueprint({ teardown, ideas, breakdown, snapshot });
  for (const slot of blueprint.roadmap) {
    assert.doesNotMatch(slot.topic, /this topic/i);
    assert.doesNotMatch(slot.why.en, /this topic/i);
  }
  assert.doesNotMatch(blueprint.prompt.en, /this topic/i);
});

test("the channel prompt covers the launch plan and does not repeat a Tab 1 draft title", () => {
  const { blueprint, nextVideo } = built(channel({ transcripts: true, thumbs: true, comments: true, lengths: true }));
  const prompt = blueprint.prompt.en;
  assert.match(prompt, /positioning/i);
  assert.match(prompt, /naming/i);
  assert.match(prompt, /launch/i);
  assert.match(prompt, /title/i);
  assert.match(prompt, /30.second|opening/i);
  assert.match(prompt, /thumbnail/i);
  assert.match(prompt, /visual/i);
  assert.match(prompt, /Do not predict views/);
  assert.doesNotMatch(prompt, BANNED);
  for (const idea of nextVideo.ideas) {
    for (const title of idea.titles) assert.equal(prompt.includes(title), false, title);
  }
  assert.doesNotMatch(prompt, /Title variations/);
  assert.match(blueprint.prompt.vi, /Không dự đoán lượt xem/);
});

test("Markdown, HTML, the chat summary, and the extension show the channel blueprint as its own section", () => {
  const snapshot = channel({ transcripts: true, thumbs: true, comments: true, lengths: true });
  const { teardown, breakdown, ideas, nextVideo, blueprint } = built(snapshot);
  breakdown.nextVideoIdeas = ideas;
  breakdown.nextVideoBlueprint = nextVideo;
  breakdown.channelBlueprint = blueprint;
  const markdown = channelBlueprintMarkdown(blueprint, "en").join("\n");
  assert.match(markdown, /## Build Your Channel Blueprint/);
  assert.match(markdown, /Copy A-to-Z Channel Blueprint Prompt|Positioning/);
  assert.doesNotMatch(markdown, BANNED);
  assert.match(channelBlueprintMarkdown(blueprint, "vi").join("\n"), /## Bản thiết kế xây kênh/);

  const report = buildReport(teardown);
  const html = renderHtml(report, { markdown: renderMarkdown(teardown), nextVideoIdeas: { ideas, breakdown } });
  const english = html.split('<div class="vi"')[0] ?? "";
  const vietnamese = html.split('<div class="vi"')[1] ?? "";
  assert.match(english, /<details class="col channel" id="channel-en" open>/);
  assert.doesNotMatch(english, /data-blueprint-tab/);
  assert.match(english, /Build Your Channel Blueprint/);
  assert.match(english, /Copy A-to-Z Channel Blueprint Prompt/);
  assert.match(english, /Next Video Blueprint/);
  assert.match(english, /<pre class="prompt-text" id="channel-prompt-en">[^<]+<\/pre>/);
  assert.doesNotMatch(english, /<pre[^>]*hidden[^>]*id="channel-prompt-en"/);
  assert.ok(english.indexOf('id="channel-en"') > english.indexOf('id="next-en"'));
  assert.match(html, /execCommand\("copy"\)/);
  assert.match(vietnamese, /Bản thiết kế xây kênh/);
  assert.match(vietnamese, /Sao chép prompt bản thiết kế kênh A→Z/);
  assert.doesNotMatch(english, BANNED);
  assert.doesNotMatch(html, /Udify/);

  const extension = renderHtml(report, { markdown: renderMarkdown(teardown), nextVideoIdeas: { ideas, breakdown }, surface: "extension" });
  assert.match(extension, /Build Your Channel Blueprint/);
  assert.match(extension, /Copy A-to-Z Channel Blueprint Prompt/);
  assert.doesNotMatch(extension, /Udify/);

  const chat = renderChatSummary({
    report,
    breakdown,
    ideas,
    reportPath: "report.html",
    cardPath: "card.png",
  });
  assert.match(chat, /## Build Your Channel Blueprint/);
  assert.match(chat, /## Next Video Blueprint/);
});

test("a breakdown run stores the channel blueprint on the JSON and prints it in Markdown", async () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-channel-blueprint-"));
  const snapshot = channel({ transcripts: true, comments: true, lengths: true });
  const file = join(dir, "channel.json");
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
  const saved = JSON.parse(result.stdout) as { channelBlueprint?: { roadmap: unknown[]; prompt?: { en: string } } };
  assert.ok(saved.channelBlueprint);
  assert.ok((saved.channelBlueprint?.roadmap.length ?? 0) > 0);
  assert.match(saved.channelBlueprint?.prompt?.en ?? "", /Do not predict views/);
  const htmlName = result.stderr.match(/Report: (.+\.html)/)?.[1];
  assert.ok(htmlName);
  assert.match(readFileSync(htmlName, "utf8"), /Build Your Channel Blueprint/);
});
