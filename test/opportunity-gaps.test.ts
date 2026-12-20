// Channels and videos are invented. No real channel or video is named.
// Issue #211: Opportunity Gaps on a multi-channel compare.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { compareChannels, renderChannelsMarkdown } from "../src/channels.ts";
import { EXPLAIN, SIGNALS } from "../src/explain.ts";
import { opportunityGaps, renderOpportunityGapsHtml } from "../src/signals/opportunity-gaps.ts";
import { teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const NOW = Date.parse("2026-12-01T00:00:00Z");
const DAY = 86_400_000;
const root = fileURLToPath(new URL("..", import.meta.url));
const cache = mkdtempSync(join(tmpdir(), "unbox-gaps-"));
const env = { ...process.env, UNBOX_CACHE_DIR: cache };
const run = (args: string[]) => spawnSync(process.execPath, ["src/cli.ts", ...args], { encoding: "utf8", env, cwd: root });

const TARGET_TITLES = [
  "Lamp notes from the bench",
  "Field notes from the shed",
  "A quiet hour on the pier",
  "The last crate on the dock",
  "Amber notes from the bench",
  "Cedar notes from the loft",
  "River notes from the mill",
  "Stone notes from the yard",
  "Paper notes from the desk",
  "Glass notes from the shelf",
  "Cloth notes from the drawer",
  "Wood notes from the stall",
];

const PEER_TITLES = [
  "Why does the brass kettle leak?",
  "How does the brass kettle whistle?",
  "Brass kettle repair notes",
  "Brass kettle lid notes",
  "A quiet hour on the pier",
  "The last crate on the dock",
  "Amber notes from the bench",
  "Cedar notes from the loft",
  "River notes from the mill",
  "Stone notes from the yard",
  "Paper notes from the desk",
  "Glass notes from the shelf",
];

function snapshot(
  id: string,
  title: string,
  handle: string,
  titles: string[],
  opts: { views: number[]; gapDays: number; durations?: number[] },
): ChannelSnapshot {
  const videos: Video[] = titles.map((videoTitle, i) => ({
    id: `${handle.slice(0, 4)}${String(i).padStart(7, "0")}`,
    title: videoTitle,
    durationSeconds: opts.durations?.[i] ?? 600,
    views: opts.views[i]!,
    publishedAt: new Date(NOW - (40 + opts.gapDays * i) * DAY).toISOString(),
  }));
  return {
    channel: { id, title, handle, url: `https://www.youtube.com/@${handle}` },
    source: "file",
    fetchedAt: new Date(NOW).toISOString(),
    videos,
  };
}

const flatViews = Array.from({ length: 12 }, () => 1000);
const peerViews = [12000, 11000, 10500, 10000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000];

const targetSnap = snapshot("UCfictionalTargetLamp0001", "Target Lamp (fictional)", "targetlamp", TARGET_TITLES, {
  views: flatViews,
  gapDays: 14,
  durations: TARGET_TITLES.map(() => 480),
});
const peerSnap = snapshot("UCfictionalPeerKettle0001", "Peer Kettle (fictional)", "peerkettle", PEER_TITLES, {
  views: peerViews,
  gapDays: 3,
  durations: PEER_TITLES.map((_, i) => (i < 4 ? 1200 : 600)),
});
const coveredSnap = snapshot("UCfictionalCoveredLamp001", "Covered Lamp (fictional)", "coveredlamp", PEER_TITLES, {
  views: flatViews,
  gapDays: 14,
  durations: PEER_TITLES.map(() => 480),
});

const tear = (snap: ChannelSnapshot) => teardownChannel(snap, { now: NOW });

test("a high-performing peer topic the target has not covered is a gap row", () => {
  const target = tear(targetSnap);
  const peer = tear(peerSnap);
  assert.equal(target.topics.measured, true);
  assert.equal(
    target.longVideos.some((video) => /brass/i.test(video.title) && /kettle/i.test(video.title)),
    false,
  );
  const group = peer.topics.groups.find((entry) => entry.keywords.includes("kettle"));
  assert.ok(group, JSON.stringify(peer.topics.groups.map((entry) => entry.keywords)));
  assert.ok((group.medianRatio ?? 0) >= 1 || (group.outperformers ?? 0) >= 1);

  const gaps = opportunityGaps([target, peer]);
  const topic = gaps.rows.find((row) => row.kind === "topic");
  assert.ok(topic);
  assert.match(topic.evidence.en, /brass/);
  assert.match(topic.evidence.en, /kettle/);
  assert.match(topic.evidence.en, /Peer Kettle \(fictional\)/);
  assert.match(topic.evidence.en, /@peerkettle/);
  assert.match(topic.evidence.en, new RegExp(`seen in ${group.videos.length} of ${peer.videos}`));
  assert.doesNotMatch(topic.evidence.en, /UCfictional/);
  assert.equal(gaps.target.channelId, target.channel.id);
  assert.equal(gaps.quiet, false);
});

test("a topic the target already covers is not a gap", () => {
  const gaps = opportunityGaps([tear(coveredSnap), tear(peerSnap)]);
  assert.equal(
    gaps.rows.some((row) => row.kind === "topic" && /kettle/.test(row.evidence.en)),
    false,
  );
});

test("length and cadence gaps compare the target with a peer that has outperformers", () => {
  const target = tear(targetSnap);
  const peer = tear(peerSnap);
  assert.ok(peer.usualLevel.outperformer.count >= 1);
  assert.ok(target.length.distribution);
  assert.equal(target.cadence.measured, true);
  assert.equal(peer.cadence.measured, true);

  const gaps = opportunityGaps([target, peer]);
  const length = gaps.rows.find((row) => row.kind === "length");
  const cadence = gaps.rows.find((row) => row.kind === "cadence");
  assert.ok(length);
  assert.ok(cadence);
  assert.match(length.evidence.en, /\d+:\d{2}/);
  assert.match(length.evidence.en, /Peer Kettle \(fictional\)/);
  assert.match(cadence.evidence.en, /14/);
  assert.match(cadence.evidence.en, /3/);
  assert.match(cadence.evidence.en, /Every 2 weeks/);
  assert.match(cadence.evidence.en, /2–3 a week/);
  assert.match(length.evidence.en, /Correlation, not cause/);
  assert.match(cadence.evidence.en, /Correlation, not cause/);
  assert.doesNotMatch(`${length.evidence.en} ${cadence.evidence.en}`, /makes a video|predict/i);
});

test("a title angle more common among a peer's top videos is a gap when the target rarely uses it", () => {
  const target = tear(targetSnap);
  const peer = tear(peerSnap);
  const reported = peer.topVsRest.traits.find((trait) => trait.reported && trait.id === "question");
  assert.ok(reported, JSON.stringify(peer.topVsRest.traits.filter((trait) => trait.reported)));
  assert.ok((target.titleForms.allTraitsForTopVsRest ?? target.titleForms.traits).find((trait) => trait.id === "question")!.seen < 2);

  const gaps = opportunityGaps([target, peer]);
  const angle = gaps.rows.find((row) => row.kind === "title");
  assert.ok(angle);
  assert.match(angle.evidence.en, /question/i);
  assert.match(angle.evidence.en, /Peer Kettle \(fictional\)/);
  assert.match(angle.evidence.en, new RegExp(`seen in ${reported.top[0]} of ${reported.top[1]}`));
});

test("matching channels stay quiet, and one channel adds no Opportunity Gaps section", () => {
  const twin = snapshot("UCfictionalTwinLamp000001", "Twin Lamp (fictional)", "twinlamp", TARGET_TITLES, {
    views: flatViews,
    gapDays: 14,
    durations: TARGET_TITLES.map(() => 480),
  });
  const quiet = opportunityGaps([tear(targetSnap), tear(twin)]);
  assert.equal(quiet.rows.length, 0);
  assert.equal(quiet.quiet, true);
  assert.match(quiet.empty.en, /No opportunity gap was measured between these channels/);
  assert.match(quiet.empty.vi, /Không đo được khoảng trống cơ hội nào giữa các kênh này/);

  const md = renderChannelsMarkdown(compareChannels([tear(targetSnap), tear(twin)]));
  assert.match(md, /No opportunity gap was measured between these channels/);
  assert.doesNotMatch(md, /\| Gap \|/);

  const one = renderChannelsMarkdown(compareChannels([tear(targetSnap)]));
  assert.doesNotMatch(one, /Opportunity Gaps/);
  assert.equal(opportunityGaps([tear(targetSnap)]).rows.length, 0);
});

test("Markdown, JSON, HTML and MCP carry the same Opportunity Gaps", async () => {
  const dir = mkdtempSync(join(tmpdir(), "unbox-gaps-files-"));
  const targetPath = join(dir, "target.json");
  const peerPath = join(dir, "peer.json");
  writeFileSync(targetPath, JSON.stringify(targetSnap));
  writeFileSync(peerPath, JSON.stringify(peerSnap));

  const md = run(["channel", "--from", targetPath, "--from", peerPath]);
  assert.equal(md.status, 0, md.stderr);
  assert.match(md.stdout, /## Opportunity Gaps/);
  assert.match(md.stdout, /brass/);
  assert.match(md.stdout, /kettle/);
  assert.match(md.stdout, /Peer Kettle \(fictional\)/);
  assert.doesNotMatch(md.stdout.split("# Channel teardown:")[0] ?? "", /UCfictionalTargetLamp0001|UCfictionalPeerKettle0001/);
  assert.doesNotMatch(md.stdout, /viral|clone|guaranteed|formula|secret/i);

  rmSync(join(cache, "snapshots"), { recursive: true, force: true });
  const json = run(["channel", "--from", targetPath, "--from", peerPath, "--json"]);
  assert.equal(json.status, 0, json.stderr);
  const parsed = JSON.parse(json.stdout) as {
    opportunityGaps: { rows: { kind: string; evidence: { en: string } }[]; quiet: boolean };
  };
  assert.equal(parsed.opportunityGaps.quiet, false);
  assert.ok(parsed.opportunityGaps.rows.some((row) => row.kind === "topic"));
  assert.ok(parsed.opportunityGaps.rows.some((row) => row.kind === "length"));
  assert.ok(parsed.opportunityGaps.rows.some((row) => row.kind === "cadence"));
  assert.ok(parsed.opportunityGaps.rows.some((row) => row.kind === "title"));

  const reportLine = md.stderr.split("\n").find((line) => line.startsWith("Report: ") && line.includes("compare"));
  assert.ok(reportLine, md.stderr);
  const html = readFileSync(reportLine.slice("Report: ".length), "utf8");
  assert.match(html, /<details class="gaps" open>/);
  assert.match(html, /Opportunity Gaps/);
  assert.match(html, /Khoảng trống cơ hội/);
  assert.match(html, /Peer Kettle \(fictional\)/);
  assert.match(html, /@peerkettle/);
  const visible = html.replace(/https:\/\/www\.youtube\.com\/channel\/UC[\w-]+/g, "");
  assert.equal(visible.includes("UCfictionalPeerKettle0001"), false);
  assert.match(html, /lang="vi"/);

  const gaps = opportunityGaps([tear(targetSnap), tear(peerSnap)]);
  const rendered = renderOpportunityGapsHtml(gaps, "vi");
  assert.match(rendered, /Khoảng trống cơ hội/);
  assert.match(rendered, /có ở \d+ trên \d+/);
  assert.doesNotMatch(rendered, /seen in \d+ of \d+/);
  assert.match(rendered, /<details class="gaps" open>/);

  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["src/cli.ts", "mcp"],
    cwd: root,
    env,
    stderr: "pipe",
  });
  transport.stderr?.on("data", () => {});
  const client = new Client({ name: "unbox-gaps-mcp", version: "0" });
  await client.connect(transport);
  try {
    rmSync(join(cache, "snapshots"), { recursive: true, force: true });
    const result = await client.callTool({ name: "teardown_channel", arguments: { from: [targetPath, peerPath] } });
    assert.ok("content" in result && Array.isArray(result.content));
    const block = result.content[0];
    assert.ok(block && block.type === "text" && "text" in block);
    assert.equal(block.text, json.stdout);
    assert.equal(JSON.parse(block.text).opportunityGaps.rows.length, parsed.opportunityGaps.rows.length);
  } finally {
    await client.close();
  }
});

test("explain lists Opportunity Gaps after several channels", () => {
  assert.equal(SIGNALS[SIGNALS.indexOf("several-channels") + 1], "opportunity-gaps");
  assert.match(EXPLAIN["opportunity-gaps"], /first channel/);
  assert.match(EXPLAIN["opportunity-gaps"], /seen in N of M/);
  assert.match(EXPLAIN["opportunity-gaps"], /No opportunity gap was measured/);
});
