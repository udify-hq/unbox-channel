// Channels, videos, comments and transcripts are invented. No test contacts YouTube.
// Report clarity fixes from the maintainer's review of a breakdown report (2026-12-21).
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildReport } from "../src/report/build.ts";
import { renderHtml } from "../src/report/html.ts";
import { decodeImage } from "../src/ingest/image.ts";
import { buildBreakdown, renderBreakdownParts } from "../src/signals/breakdown.ts";
import { renderChatSummary } from "../src/report/chat.ts";
import { selectBreakdown } from "../src/signals/breakdown-selection.ts";
import { buildChannelBlueprint } from "../src/signals/channel-blueprint.ts";
import { buildNextVideoIdeas, renderNextVideoIdeas } from "../src/signals/next-video-ideas.ts";
import { buildNextVideoBlueprint, draftFromExample, namedAsThing, viewerSubject } from "../src/signals/next-video-blueprint.ts";
import { thumbnailToneWords } from "../src/signals/thumbnail-measure.ts";
import { requestObject, viewerInsights } from "../src/signals/viewer-insights.ts";
import { renderMarkdown, teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, TranscriptSegment, Video } from "../src/types.ts";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-01T00:00:00Z");

const CREATURES = ["Lantern Eel", "Glass Ray", "Velvet Seal", "Iron Crab", "Mist Whale", "Hollow Shark", "Pale Turtle", "Ash Octopus"];
const OTHER = ["Reef Night Log", "Cold Current Map", "Salt Cave Tour", "Kelp Forest Sounds", "Storm Tide Notes", "Harbor Lights Diary"];

function talk(i: number, length: number): TranscriptSegment[] {
  const creature = CREATURES[i % CREATURES.length]!.toLowerCase();
  return [
    { startSeconds: 0, text: `Picture this. You are floating over the reef where the ${creature} hunts.` },
    { startSeconds: 9, text: `Number ${i} on the list of things that live down here.` },
    { startSeconds: 20, text: `The water near station ${i} gets colder with every metre.` },
    { startSeconds: length - 30, text: "Anyway thanks for watching this one, let me know in the comments what you want next." },
    { startSeconds: length - 15, text: "If you liked it there is another video like this one on screen now." },
  ];
}

/** A fictional channel whose titles share the frame "why you'd never want to meet a […]". */
function deepWater(): ChannelSnapshot {
  const videos: Video[] = [...CREATURES, ...OTHER].map((creature, i) => {
    const length = 960 + i * 20;
    const segments = talk(i, length);
    return {
      id: `deep${String(i).padStart(7, "0")}`,
      // Coral Wolf is named in two titles outside the frame, so it is a channel topic with no framed title yet.
      title: i < 6 ? `Why You'd Never Want To Meet A ${creature}` : i < 8 ? `Coral Wolf ${i === 6 ? "Facts From Station" : "Pack Near Station"} ${i}` : creature,
      durationSeconds: length,
      views: i === 0 ? 900_000 : 40_000 + i * 1_000,
      publishedAt: new Date(NOW - (10 + 6 * i) * DAY).toISOString(),
      transcriptSegments: segments,
      transcript: segments.map((segment) => segment.text).join(" "),
      transcriptSource: "file",
      comments: [
        "Will the whale come back next season?",
        "Who else is coming back to this at 3am?",
        "This is terrifying, what if it bites?",
        "How deep does the coral wolf actually swim?",
        "Can you make a video about the coral wolf migration?",
        "Love the narration",
      ],
    };
  });
  return {
    channel: { id: "UCfictionalDeepWater00001", title: "Deep Water Notes (fictional)", handle: "fictional-deep-water" },
    source: "file",
    fetchedAt: new Date(NOW).toISOString(),
    videos,
  };
}

function built(snapshot: ChannelSnapshot) {
  const teardown = teardownChannel(snapshot, { now: NOW });
  const breakdown = buildBreakdown(snapshot, selectBreakdown(snapshot), {
    videos: snapshot.videos.map((video) => ({ videoId: video.id, segments: video.transcriptSegments ?? [] })),
  });
  const ideas = buildNextVideoIdeas(teardown, breakdown, {});
  const nextVideo = buildNextVideoBlueprint({ teardown, ideas, breakdown, snapshot });
  const blueprint = buildChannelBlueprint({ teardown, ideas, breakdown, snapshot });
  return { teardown, breakdown, ideas, nextVideo, blueprint };
}

test("a draft title keeps a real title's words and swaps only the topic slot", () => {
  const peers = ["Why You'd Never Want To Meet A Lantern Eel", "Why You'd Never Want To Meet A Glass Ray"];
  const pattern = "why […] never […] to meet a […]";
  assert.equal(draftFromExample(pattern, peers[0]!, "ember squid", "11", peers), "Why You'd Never Want To Meet An Ember Squid");
  assert.equal(draftFromExample(pattern, peers[0]!, "whale", "11", peers), "Why You'd Never Want To Meet A Whale");
  // A title that does not follow the frame gives no draft.
  assert.equal(draftFromExample(pattern, "Lantern Eel Facts", "whale", "11", peers), undefined);
});

test("a frame that keeps a word after its topic slot takes only a subject ending with that word", () => {
  const pattern = "why […] never […] to meet a […] whale";
  const peers = ["Why You'd Never Want To Meet A Mist Whale", "Why You'd Never Want To Meet A False Ember Whale"];
  // "Meet A Velvet Seal Whale" names a seal as a whale.
  assert.equal(draftFromExample(pattern, peers[0]!, "velvet seal", "11", peers), undefined);
  // A whale subject keeps "Whale" once.
  assert.equal(draftFromExample(pattern, peers[0]!, "lantern whale", "11", peers), "Why You'd Never Want To Meet A Lantern Whale");
});

test("only a subject a title names as a thing fills a frame", () => {
  const titles = ["Why You'd Never Survive In Every Cold Ocean", "Why You'd Never Want To Meet A Colossal Eel", "Glass Rays At Night", "Why The Ocean's Edge Moves"];
  assert.equal(namedAsThing("survive", titles), false);
  assert.equal(namedAsThing("ocean", titles), false);
  assert.equal(namedAsThing("eel", titles), true);
  assert.equal(namedAsThing("glass ray", titles), true);
  // A Vietnamese title has no articles, so a subject anywhere in it counts.
  assert.equal(namedAsThing("cá voi", ["Vì sao bạn không muốn gặp cá voi đèn lồng"]), true);
});

test("a viewer theme inside a longer channel topic takes the topic's full name", () => {
  const { teardown } = built(deepWater());
  const withTopic = {
    ...teardown,
    topics: { ...teardown.topics, groups: [{ id: "lantern-whale", keywords: ["lantern", "whale"], phrase: "lantern whale", videos: [] }] },
  } as unknown as typeof teardown;
  // Comments say "lantern" alone; the channel's titles name the "lantern whale".
  assert.equal(viewerSubject("lantern", withTopic), "lantern whale");
  assert.equal(viewerSubject("tide pools", withTopic), "tide pools");
});

test("drafts and launch titles read as whole titles and never put a loose comment word in the frame", () => {
  const { nextVideo, blueprint } = built(deepWater());
  const titles = [...nextVideo.ideas.flatMap((idea) => idea.titles), ...blueprint.roadmap.map((slot) => slot.workingTitle)];
  assert.ok(titles.length > 0);
  for (const title of titles) {
    // The broken shape the report printed: the frame's words cut apart by single topic words.
    assert.doesNotMatch(title, /never (?!want to meet)(?:\S+ )?to meet/i, title);
    assert.doesNotMatch(title, /\b(back|coming|terrifying|idea|make)\b/i, title);
  }
  assert.ok(titles.some((title) => /^Why You'd Never Want To Meet An? /.test(title)), titles.join(" | "));
});

test("a viewer question theme names a channel topic, and a loose word is not a theme", () => {
  const part = viewerInsights(deepWater(), ["why you'd never want to meet a […]"]);
  const labels = part.questions.map((item) => item.label);
  assert.ok(labels.includes("coral wolf"), labels.join(", "));
  for (const loose of ["back", "coming", "terrifying", "next", "season", "3am"]) assert.equal(labels.includes(loose), false, loose);
  // A frame word ("meet") is the frame's wording, not a topic.
  assert.equal(labels.includes("meet"), false);
  // The theme keeps the viewer's own question as its first excerpt.
  const wolf = part.questions.find((item) => item.label === "coral wolf");
  assert.match(wolf?.excerpts[0]?.text ?? "", /How deep does the coral wolf actually swim\?/);
});

test("a viewer request is named after what it asks for", () => {
  assert.equal(requestObject("Can you make a video about the hollow shark migration?", "make a video"), "hollow shark migration");
  assert.equal(requestObject("Make a video please", "make a video"), undefined);
  const part = viewerInsights(deepWater(), ["why you'd never want to meet a […]"]);
  assert.ok(part.requests.some((item) => item.label === "coral wolf"), part.requests.map((item) => item.label).join(", "));
  assert.equal(part.requests.some((item) => item.label === "make a video"), false);
});

test("the blueprint shows a viewer question with an example, and launch slots skip a bare request phrase", () => {
  const { blueprint } = built(deepWater());
  const question = blueprint.positioning.find((line) => line.en.startsWith("Viewer question:"));
  assert.match(question?.en ?? "", /for example "/);
  assert.match(question?.vi ?? "", /ví dụ "/);
  for (const slot of blueprint.roadmap) {
    assert.notEqual(slot.topic, "make a video");
    assert.notEqual(slot.topic, "part 2");
  }
});

test("a sign-off or a call to comment is not a catchphrase", () => {
  const { breakdown } = built(deepWater());
  const texts = breakdown.notToCopy.map((line) => line.text).join("\n");
  assert.doesNotMatch(texts, /thanks for watching|in the comments|video like this/i);
});

test("a next video direction does not repeat the line printed above it, and evidence stops at 3 videos", () => {
  const { breakdown, ideas } = built(deepWater());
  const markdown = renderNextVideoIdeas(ideas, breakdown);
  for (const idea of ideas.ideas) {
    const first = (idea.lines[0] ?? "").replace(/\.$/, "");
    if (first === "") continue;
    const direction = markdown.split("\n").find((line) => line.startsWith("Pattern in the stronger videos") && line.includes(first));
    assert.equal(direction, undefined, first);
  }
  for (const line of markdown.split("\n").filter((item) => item.startsWith("- Evidence:"))) {
    assert.ok((line.match(/\(deep\d{7}\)/g) ?? []).length <= 3, line);
  }
});

test("thumbnail numbers come with plain words and their scale", () => {
  const dark = thumbnailToneWords(0.19, 0.55, "en");
  assert.equal(dark.brightness, "mostly dark thumbnails (median brightness 0.19, on a scale from 0 black to 1 white)");
  assert.equal(dark.contrast, "strong contrast (median 0.55 on a 0 to 1 scale)");
  assert.match(thumbnailToneWords(0.7, 0.2, "vi").brightness, /^phần lớn ảnh sáng/);
  assert.match(thumbnailToneWords(0.5, 0.4, "en").contrast, /^medium contrast/);
});

test("the English HTML does not print the word provisional next to a label", () => {
  const { teardown } = built(deepWater());
  const html = renderHtml(buildReport(teardown), { markdown: renderMarkdown(teardown) });
  const english = html.split('<div class="vi"')[0] ?? "";
  assert.doesNotMatch(english.replace(/<pre>[\s\S]*?<\/pre>/g, ""), /\(provisional\)<\//);
  assert.doesNotMatch(english, /highlighted: [\d.]+× or more, provisional/);
});

test("a blueprint with no measured visual line has no visual prompt", () => {
  const { nextVideo } = built(deepWater());
  for (const idea of nextVideo.ideas) {
    assert.equal(idea.prompts.some((prompt) => prompt.id === "visual"), false);
    assert.doesNotMatch(idea.prompts.map((prompt) => prompt.text.en).join(" "), /Visual style was not measured/);
  }
});

test("a WebP picture is decoded with the browser's own decoder where there is one", async () => {
  const g = globalThis as Record<string, unknown>;
  const pixels = new Uint8ClampedArray([10, 20, 30, 255, 40, 50, 60, 255]);
  g.createImageBitmap = async () => ({ width: 2, height: 1, close() {} });
  g.OffscreenCanvas = class {
    getContext() {
      return { drawImage() {}, getImageData: () => ({ data: pixels, width: 2, height: 1 }) };
    }
  };
  try {
    const riff = new Uint8Array(32);
    riff.set([0x52, 0x49, 0x46, 0x46], 0);
    riff.set([0x57, 0x45, 0x42, 0x50], 8);
    const img = await decodeImage(riff);
    assert.ok(img);
    assert.equal(img.width, 2);
    assert.equal(img.height, 1);
    assert.equal(img.channels, 4);
    assert.deepEqual([...img.data], [...pixels]);
  } finally {
    delete g.createImageBitmap;
    delete g.OffscreenCanvas;
  }
});

// Part A of design/specs/2026-12-21-patterns-summary-script-structure.md:
// the report finds patterns and does not advise what to copy or avoid.

test("printed pattern lines carry no policy tag, and the JSON keeps it", () => {
  const { teardown, breakdown, ideas } = built(deepWater());
  const lines = [...breakdown.change, ...breakdown.notToCopy];
  assert.ok(lines.some((line) => line.policy !== undefined), "the fixture has a line with a policy");
  assert.doesNotMatch(renderBreakdownParts(breakdown), /Policy:/);
  const chat = renderChatSummary({ report: buildReport(teardown), breakdown, ideas, reportPath: "report.html", cardPath: "card.png" });
  assert.doesNotMatch(chat, /Policy:/);
});

test("an idea is not withheld because it matches a pattern or signature line", () => {
  const { teardown, breakdown } = built(deepWater());
  const plain = buildNextVideoIdeas(teardown, { ...breakdown, change: [], notToCopy: [] }, {});
  const full = buildNextVideoIdeas(teardown, breakdown, {});
  assert.deepEqual(full.ideas.map((idea) => idea.id), plain.ideas.map((idea) => idea.id));
  for (const idea of full.ideas) assert.deepEqual(idea.standApart, { change: [], notToCopy: [] });
});

test("next video lines describe a pattern and do not instruct", () => {
  const { breakdown, ideas, nextVideo, blueprint } = built(deepWater());
  const markdown = renderNextVideoIdeas(ideas, breakdown);
  assert.doesNotMatch(markdown, /^Direction: /m);
  assert.match(markdown, /^Pattern in the stronger videos: /m);
  const texts = [
    ...nextVideo.ideas.flatMap((idea) => [idea.opening?.en ?? "", idea.length?.en ?? ""]),
    ...blueprint.system.map((part) => `${part.label.en}: ${part.text.en}`),
  ].join("\n");
  assert.doesNotMatch(texts, /In the first 30 seconds, (ask|open|greet|name|promise|introduce|start)\b/);
  assert.doesNotMatch(texts, /Target length/);
});
