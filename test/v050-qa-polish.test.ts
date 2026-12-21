// Channels, videos, comments and titles are invented. No test contacts YouTube.
// Pre-release QA polish for the v0.5.0 report. No version bump.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { channelPageUrl } from "../src/channel-link.ts";
import { buildReport } from "../src/report/build.ts";
import { renderHtml } from "../src/report/html.ts";
import { COL_VI, NOT_IN_THIS_VERSION_VI } from "../src/report/wording.ts";
import { buildBreakdown } from "../src/signals/breakdown.ts";
import { selectBreakdown } from "../src/signals/breakdown-selection.ts";
import { buildNextVideoBlueprint } from "../src/signals/next-video-blueprint.ts";
import { buildNextVideoIdeas, renderNextVideoIdeas } from "../src/signals/next-video-ideas.ts";
import { renderMarkdown, teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const NOW = Date.parse("2026-12-01T00:00:00Z");
const DAY = 86_400_000;
const KEEP_VI = "Công thức kéo view";

const viOf = (html: string) => html.slice(html.indexOf('<div class="vi"'));
const visible = (html: string) => html.replace(/<[^>]+>/g, " ");

function opening(question: boolean) {
  const first = question ? "Why does this kettle click before the water boils?" : "Hey everyone, welcome back to the bench.";
  return [
    { startSeconds: 0, text: first },
    { startSeconds: 8, text: "Today the repair starts with the part that failed first." },
    { startSeconds: 16, text: "By the end you will see which screw holds the cover." },
    { startSeconds: 40, text: "The bench lamp stays on while the solder cools." },
  ];
}

function kettleChannel(opts: { comments?: boolean; transcripts?: boolean; titles?: "repeat" | "plain" } = {}): ChannelSnapshot {
  const repeat = opts.titles !== "plain";
  return {
    channel: { id: "UCfictionalQaPolish00001", title: "Fictional QA Bench", handle: "fictional-qa-bench" },
    source: "file",
    fetchedAt: new Date(NOW).toISOString(),
    videos: Array.from({ length: 12 }, (_, i): Video => {
      const j = 11 - i;
      const segments = opts.transcripts ? opening(j >= 6) : undefined;
      const title = repeat ? (j % 2 === 0 ? `Fixing a kettle ${j}` : `Making a kettle ${j}`) : `Fixing the kettle ${j}`;
      return {
        id: `qa${String(j).padStart(9, "0")}`,
        title,
        durationSeconds: 480 + j * 20,
        views: j >= 6 ? 18_000 - j : 900 + j,
        publishedAt: new Date(NOW - (40 + 7 * i) * DAY).toISOString(),
        ...(segments ? { transcriptSegments: segments, transcript: segments.map((segment) => segment.text).join(" "), transcriptSource: "file" as const } : {}),
        ...(opts.comments === false
          ? {}
          : { comments: ["How do I replace the kettle switch?", "How do I replace the kettle switch on an older model?"] }),
      };
    }),
  };
}

function built(snapshot: ChannelSnapshot) {
  const teardown = teardownChannel(snapshot, { now: NOW });
  const breakdown = buildBreakdown(snapshot, selectBreakdown(snapshot), {
    videos: snapshot.videos.map((video) =>
      video.transcriptSegments ? { videoId: video.id, segments: video.transcriptSegments } : { videoId: video.id, status: "could not fetch" as const },
    ),
  });
  const ideas = buildNextVideoIdeas(teardown, breakdown, {});
  return { teardown, breakdown, ideas };
}

test("the Vietnamese next-video block writes idea lines and directions in Vietnamese", () => {
  const snapshot = kettleChannel({ comments: true, transcripts: true, titles: "plain" });
  const { teardown, breakdown, ideas } = built(snapshot);
  assert.ok(ideas.ideas.length > 0);
  const html = renderHtml(buildReport(teardown, { transcriptBreakdown: true }), {
    markdown: renderMarkdown(teardown),
    nextVideoIdeas: { ideas, breakdown },
    lang: "vi",
  });
  const vi = viOf(html);
  const next = vi.slice(vi.indexOf("Mẫu cho video tiếp theo"));
  assert.match(next, /Video tiếp theo có thể trả lời câu hỏi của người xem về kettle/);
  assert.match(next, /Mẫu ở các video đứng đầu:/);
  assert.doesNotMatch(next, /A next video can answer/);
  assert.doesNotMatch(next, /a video on the topic already linked/);
  assert.doesNotMatch(next, /a title that uses the angle/);
  assert.doesNotMatch(next, /open with the pattern already seen/);
  assert.doesNotMatch(next, /use the pattern already seen/);
  assert.doesNotMatch(next, /Ideas come from what this channel already does/);
  assert.doesNotMatch(next, /\bEvidence:/);
  assert.doesNotMatch(next, /\bDirection:/);

  const emptySnapshot = JSON.parse(readFileSync("examples/channels/outliers-channel.json", "utf8")) as ChannelSnapshot;
  const emptyTeardown = teardownChannel(emptySnapshot, { now: Date.parse("2026-11-30T12:00:00.000Z") });
  const emptyBreakdown = buildBreakdown(emptySnapshot, selectBreakdown(emptySnapshot), {
    videos: emptySnapshot.videos.map((video) => ({ videoId: video.id, status: "could not fetch" as const })),
  });
  const emptyIdeas = buildNextVideoIdeas(emptyTeardown, emptyBreakdown, {});
  assert.equal(emptyIdeas.ideas.length, 0);
  const emptyHtml = renderHtml(buildReport(emptyTeardown, { transcriptBreakdown: true }), {
    markdown: renderMarkdown(emptyTeardown),
    nextVideoIdeas: { ideas: emptyIdeas, breakdown: emptyBreakdown },
    lang: "vi",
  });
  const emptyVi = viOf(emptyHtml);
  // With no idea the section is hidden and About gives the reason.
  const reasonAt = emptyVi.indexOf("<b>Mẫu cho video tiếp theo</b>");
  assert.ok(reasonAt > emptyVi.indexOf('class="section about"'));
  const emptyNext = emptyVi.slice(reasonAt, emptyVi.indexOf("</li>", reasonAt));
  assert.match(emptyNext, /Chưa có ý tưởng đủ bằng chứng/);
  assert.match(emptyNext, /video đứng đầu và \d+ video còn lại/);
  assert.doesNotMatch(emptyNext, /top videos|needed|Not measured|No idea with enough evidence/);
});

test("Vietnamese report headings keep the allowed creator phrasing", () => {
  assert.equal(COL_VI.keep.title, KEEP_VI);
  assert.equal(NOT_IN_THIS_VERSION_VI["channel breakdown from transcripts (What drives views, Channel playbook)"]?.includes(KEEP_VI), true);
  const html = renderHtml(buildReport(teardownChannel(kettleChannel({ comments: false }), { now: NOW })));
  const vi = viOf(html);
  assert.match(vi, /Công thức kéo view/);
  assert.doesNotMatch(vi.replaceAll("Công thức kéo view", ""), /công thức/i);
});

test("the extension idle line keeps the allowed creator phrasing", () => {
  const panel = readFileSync("extension/panel.html", "utf8");
  assert.match(panel, /See what works on any channel: rhythm, titles, top videos\./);
});

test("a draft title does not repeat the same subject in two frame slots", () => {
  const snapshot = kettleChannel({ comments: true, transcripts: true, titles: "repeat" });
  const { teardown, breakdown, ideas } = built(snapshot);
  assert.ok(teardown.titleForms.frames.some((frame) => frame.pattern.includes("[-ing word]") && frame.pattern.includes("[…]")));
  const blueprint = buildNextVideoBlueprint({ teardown, ideas, breakdown, snapshot });
  assert.ok(blueprint.ideas.length > 0);
  for (const idea of blueprint.ideas) {
    for (const title of idea.titles) {
      assert.doesNotMatch(title, /\bkettle\b.*\bkettle\b/i, title);
    }
  }
});

test("one recent video uses singular grammar", () => {
  const snapshot = JSON.parse(readFileSync("examples/channels/outliers-channel.json", "utf8")) as ChannelSnapshot;
  const report = buildReport(teardownChannel(snapshot, { now: Date.parse("2026-11-30T12:00:00.000Z") }));
  const recent = report.notMeasured.find((line) => line.code === "too-recent");
  assert.ok(recent);
  assert.equal(recent.reason, "1 video under 28 days old or of unknown age is not compared yet");
});

test("several recent videos keep plural grammar", () => {
  const snapshot = JSON.parse(readFileSync("examples/channels/outliers-channel.json", "utf8")) as ChannelSnapshot;
  const recentIds = snapshot.videos.filter((video) => (video.durationSeconds ?? 0) > 180).slice(0, 2).map((video) => video.id);
  snapshot.videos = snapshot.videos.map((video) =>
    recentIds.includes(video.id) ? { ...video, publishedAt: "2026-11-28T12:00:00.000Z" } : video,
  );
  const report = buildReport(teardownChannel(snapshot, { now: Date.parse("2026-11-30T12:00:00.000Z") }));
  const recent = report.notMeasured.find((line) => line.code === "too-recent");
  assert.ok(recent);
  assert.equal(recent.reason, "2 videos under 28 days old or of unknown age are not compared yet");
});

test("next-video evidence lists each video once", () => {
  const snapshot = kettleChannel({ comments: true, transcripts: false, titles: "plain" });
  const { breakdown, ideas } = built(snapshot);
  const question = ideas.ideas.find((idea) => idea.id.startsWith("viewer-question:"));
  assert.ok(question);
  const ids = question.evidence.map((item) => item.videoId);
  assert.equal(ids.length, new Set(ids).size);
  const markdown = renderNextVideoIdeas(ideas, breakdown);
  const evidence = markdown.split("\n").find((line) => line.startsWith("- Evidence:")) ?? "";
  const printed = [...evidence.matchAll(/\((qa\d+)\)/g)].map((match) => match[1]);
  assert.ok(printed.length > 0);
  assert.equal(printed.length, new Set(printed).size);
});

test("example channels carry a fictional handle, and a missing handle does not print a UC id", () => {
  for (const name of readdirSync("examples/channels").filter((file) => file.endsWith(".json"))) {
    const snapshot = JSON.parse(readFileSync(`examples/channels/${name}`, "utf8")) as ChannelSnapshot;
    assert.match(snapshot.channel.handle ?? "", /^[a-z0-9-]{3,30}$/, name);
    const teardown = teardownChannel(snapshot, { now: NOW });
    const markdown = renderMarkdown(teardown);
    const html = renderHtml(buildReport(teardown), { markdown });
    assert.equal(markdown.includes(snapshot.channel.id), false, name);
    assert.equal(visible(html).includes(snapshot.channel.id), false, name);
    assert.match(markdown, new RegExp(`@${snapshot.channel.handle}`));
  }

  const bare: ChannelSnapshot = {
    channel: { id: "UCfictionalNoHandleQa0001", title: "Fictional Bare Bench", url: "https://www.youtube.com/channel/UCfictionalNoHandleQa0001" },
    source: "file",
    fetchedAt: new Date(NOW).toISOString(),
    videos: kettleChannel({ comments: false }).videos,
  };
  assert.equal(channelPageUrl(bare.channel), undefined);
  const teardown = teardownChannel(bare, { now: NOW });
  const markdown = renderMarkdown(teardown);
  const html = renderHtml(buildReport(teardown), { markdown });
  assert.equal(markdown.includes("UCfictionalNoHandleQa0001"), false);
  assert.equal(html.includes("UCfictionalNoHandleQa0001"), false);
  assert.match(markdown, /Fictional Bare Bench/);
});

test("the reference page describes the current report headings", () => {
  const reference = readFileSync("docs/reference.md", "utf8");
  assert.doesNotMatch(reference, /Status: 0\.4\.0/);
  assert.doesNotMatch(reference, /In 0\.3\.0/);
  assert.doesNotMatch(reference, /what not to copy/i);
  assert.match(reference, /Channel DNA/);
  assert.match(reference, /What drives views/);
  assert.match(reference, /Channel playbook/);
  assert.match(reference, /Next Video Blueprint/);
  assert.match(reference, /Công thức kéo view/);
  assert.doesNotMatch(reference, /third column/);
});
