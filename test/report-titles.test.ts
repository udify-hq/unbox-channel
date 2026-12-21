// Channels and videos are invented. No real channel or video is named.
// Wiring of title forms into the teardown, top vs rest, the report and the share card.
// Specs: design/specs/2026-12-07-title-forms.md, design/specs/2026-12-07-html-report.md
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildReport } from "../src/report/build.ts";
import { buildCard, cardText } from "../src/report/card.ts";
import { renderHtml } from "../src/report/html.ts";
import { renderMarkdown, teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-01T00:00:00Z");
const OBJECTS = ["crystal", "valve", "speaker", "tuner", "dial", "antenna", "battery", "coil", "knob", "cabinet"];
const SUFFIX = ["ware", "set", "kit", "box", "case", "deck"];
/** A word used in one title only, so it is masked and the frame holds. */
const unique = (j: number) => `${OBJECTS[j % 10]}${SUFFIX[Math.floor(j / 10)]}`;
const wob = (j: number) => 1 + (((j * 37) % 11) - 5) / 100;

/** n long-form videos, newest first; j = 0 is the oldest. */
const channel = (n: number, views: (j: number) => number, title: (j: number) => string): ChannelSnapshot => ({
  channel: { id: "UCfictional0000000000000", title: "Fictional Workshop" },
  source: "youtube-data-api",
  fetchedAt: new Date(NOW).toISOString(),
  videos: Array.from({ length: n }, (_, i): Video => {
    const j = n - 1 - i;
    return { id: `vid${String(j).padStart(8, "0")}`, title: title(j), durationSeconds: 700, views: views(j), publishedAt: new Date(NOW - (40 + 7 * i) * DAY).toISOString() };
  }),
});

const TOP = new Set([10, 17, 24, 31, 38, 45]);
// Top videos carry a number in the title; the others share the frame "[-ing word] the […]".
const numbered = channel(
  60,
  (j) => Math.round((TOP.has(j) ? 50_000 : 10_000) * wob(j)),
  (j) => (TOP.has(j) ? `The ${1950 + j} radio nobody wanted` : `Fixing the ${unique(j)} radio`),
);

test("title traits are tried in top vs rest and reach Keep when more common among top videos", () => {
  const t = teardownChannel(numbered, { now: NOW });
  assert.ok(t.titleForms.measured);
  assert.ok(t.topVsRest.traits.some((x) => x.id === "number"), "the number trait is tried");
  const r = buildReport(t);
  const line = r.keep.find((l) => l.id === "trait:number");
  assert.ok(line, "number trait is a Keep line");
  assert.equal(line.text, "Title contains a number");
  assert.deepEqual(line.count, [6, 6]);
  assert.match(line.note!, /more common among top videos/);
  assert.doesNotMatch(line.note!, /provisional/);
  // Evidence names at most REPORT.maxEvidence videos; the count still covers all 6.
  assert.equal(line.evidence.length, 3);
  assert.equal(line.more, 3);
});

test("the channel's own title frame is a Change line without extras, and reaches the share card", () => {
  const r = buildReport(teardownChannel(numbered, { now: NOW }));
  const frame = r.change.find((l) => l.id === "frame");
  assert.ok(frame, "frame Change line");
  assert.equal(frame.text, 'Title frame "[-ing word] the […]"');
  assert.deepEqual(frame.count, [54, 60]);
  const card = cardText(buildCard(r));
  assert.match(card, /Title: Uses frame "\[-ing word\] the \[…\]" · 54 of 60/);
});

test("Markdown and HTML evidence carry a Title forms section", () => {
  const t = teardownChannel(numbered, { now: NOW });
  const md = renderMarkdown(t);
  assert.match(md, /## Title forms\n\nMeasured on 60 long-form titles\./);
  assert.match(md, /\| Contains a number \| 6 of 60 \|/);
  assert.match(md, /- "\[-ing word\] the \[…\]": 54 of 60 titles\./);
  const html = renderHtml(buildReport(t), { markdown: md });
  assert.match(html, /<h\d>Title forms<\/h\d>/);
  assert.doesNotMatch(html, /## Title forms/);
});

test("varied titles: no frame line, no Change line from titles", () => {
  const words = ["amber", "brisk", "cobalt", "dune", "ember", "fjord", "gale", "harbor", "iris", "jade", "kelp", "lumen", "moss", "nectar", "onyx"];
  const varied = channel(30, (j) => Math.round(5_000 * wob(j)), (j) => `${words[j % 15]} ${words[(j * 7 + 3) % 15]} ${words[(j * 4 + 1) % 15]} ${j < 15 ? "north" : "south"} story`);
  const t = teardownChannel(varied, { now: NOW });
  assert.match(renderMarkdown(t), /No repeated title frame \(30 titles\)/);
  assert.equal(buildReport(t).change.filter((l) => l.id === "frame").length, 0);
});

test("titles not in English: a Not measured line with the not-english code", () => {
  const vi = channel(30, (j) => Math.round(5_000 * wob(j)), (j) => `Sửa máy cũ ${OBJECTS[j % 10]} ${j}`);
  const r = buildReport(teardownChannel(vi, { now: NOW }));
  const nm = r.notMeasured.find((x) => x.code === "not-english");
  assert.ok(nm, "not-english line");
  assert.equal(nm.part, "Title traits that depend on language");
});

// Live-run finding: a channel that writes every title in Title Case had every word taken as a name, and one
// "[name] […] [name]" frame took most titles.
const CAP = (w: string) => w[0]!.toUpperCase() + w.slice(1);
const titleCase = channel(60, (j) => Math.round(5_000 * wob(j)), (j) => `The ${CAP(unique(j))} Of The ${CAP(OBJECTS[(j * 3) % 10]!)}${SUFFIX[(j + 2) % 6]}`);

test("Title Case titles: capitals do not make names, stopwords never become [name]", () => {
  const t = teardownChannel(titleCase, { now: NOW });
  assert.equal(t.titleForms.frames.some((f) => f.pattern.includes("[name]")), false, JSON.stringify(t.titleForms.frames.map((f) => f.pattern)));
  assert.equal(buildReport(t).change.some((l) => l.id === "frame" && l.text.includes("[name]")), false);
});

test("names still count on a sentence-case channel", () => {
  const names = channel(30, (j) => Math.round(5_000 * wob(j)), (j) => (j % 3 === 0 ? `Meeting ${["Ada", "Lin", "Omar", "Rui", "Zoe"][j % 5]} at the old ${unique(j)}` : `${OBJECTS[j % 10]} notes from the bench, part ${String.fromCharCode(97 + j)}`));
  const t = teardownChannel(names, { now: NOW });
  assert.ok(t.titleForms.frames.some((f) => f.pattern.startsWith("[-ing word] [name] at the")), JSON.stringify(t.titleForms.frames.map((f) => f.pattern)));
});

test("frame evidence is capped: Markdown and the Change line list at most 3 titles and say how many more", () => {
  const t = teardownChannel(numbered, { now: NOW });
  assert.match(renderMarkdown(t), /- "\[-ing word\] the \[…\]": 54 of 60 titles\. Evidence: (?:[^;\n]+; ){2}[^;\n]+ and 51 more/);
  const frame = buildReport(t).change.find((l) => l.id === "frame")!;
  assert.equal(frame.evidence.length, 3);
  assert.equal(frame.more, 51);
  assert.match(renderHtml(buildReport(t)), /and 51 more/);
});

test("Title Case needs 2 or more longer words after the first: short titles keep the capital rule", () => {
  const short = channel(30, (j) => Math.round(5_000 * wob(j)), (j) => (j % 3 === 0 ? `Meeting ${["Ada", "Lin", "Omar", "Rui", "Zoe"][j % 5]} Today` : `${OBJECTS[j % 10]} bench notes ${String.fromCharCode(97 + j)}`));
  const t = teardownChannel(short, { now: NOW });
  assert.ok(t.titleForms.frames.some((f) => f.pattern.includes("[name]")), JSON.stringify(t.titleForms.frames.map((f) => f.pattern)));
});
