// Channels, videos and titles here are fictional. No test contacts YouTube.
// Spec: design/specs/2026-12-10-agent-chat-summary.md. Issue #41.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { runCli } from "../src/cli.ts";
import { buildCard, cardText } from "../src/report/card.ts";
import { buildReport, type Report } from "../src/report/build.ts";
import { renderChatSummary, type ChatSummaryInput } from "../src/report/chat.ts";
import { renderHtml } from "../src/report/html.ts";
import { buildBreakdown, type BreakdownLine, type BreakdownResult } from "../src/signals/breakdown.ts";
import { selectBreakdown } from "../src/signals/breakdown-selection.ts";
import { buildNextVideoIdeas, type NextVideoIdeas } from "../src/signals/next-video-ideas.ts";
import { teardownChannel } from "../src/teardown.ts";
import { VERSION } from "../src/version.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const NOW = Date.parse("2026-06-01T00:00:00.000Z");
const DAY = 86_400_000;
const CHANNEL = "UCfictional0000000000000";
const TITLE = "Fictional Lantern Bench";
const ESTIMATE = "Unbox estimate · not YouTube data";
const EMPTY_IDEA = "No idea with enough evidence";
const COMMANDS = [
  /^unbox-channel diff --title "\.\.\."$/,
  /^unbox-channel video [\w-]+$/,
  /^unbox-channel channel @… @…$/,
  /^unbox-channel breakdown --mine <snapshot\.json>$/,
] as const;

const idOf = (n: number) => `fict${String(n).padStart(7, "0")}`;

const video = (n: number, title: string, views = 1_000): Video => ({
  id: idOf(n),
  title,
  durationSeconds: 600,
  views,
  publishedAt: new Date(NOW - (40 + n) * DAY).toISOString(),
});

const snapshot = (videos: Video[]): ChannelSnapshot => ({
  channel: { id: CHANNEL, title: TITLE },
  source: "file",
  fetchedAt: "2026-06-01T00:00:00.000Z",
  videos,
});

const quietSnapshot = () => snapshot([video(1, "Alpha kettle switch"), video(2, "Beta radio chassis")]);

const line = (fields: Pick<BreakdownLine, "id" | "part" | "text"> & Partial<BreakdownLine>): BreakdownLine => ({
  seen: 4,
  of: 6,
  ofWhat: "videos",
  kind: "measured",
  evidence: [],
  quotes: [],
  ...fields,
});

const baseResult = (over: Partial<BreakdownResult> = {}): BreakdownResult => ({
  channelId: CHANNEL,
  order: [],
  selected: 0,
  readable: 0,
  videos: [],
  patternsTried: 0,
  patternsShown: 0,
  keep: [],
  change: [],
  notToCopy: [],
  notMeasured: [],
  longFormTitles: [],
  ...over,
});

const ideasOf = (over: Partial<NextVideoIdeas> = {}): NextVideoIdeas => ({ ideas: [], ...over });

function summaryOf(report: Report, over: Partial<ChatSummaryInput> = {}): string {
  return renderChatSummary({
    report,
    breakdown: baseResult(),
    ideas: ideasOf({ empty: `${EMPTY_IDEA}. Nothing else was measured.` }),
    reportPath: "/tmp/unbox-fictional/report.html",
    cardPath: "/tmp/unbox-fictional/report-card.png",
    ...over,
  });
}

function commandsIn(text: string): string[] {
  return text.split("\n").filter((row) => row.startsWith("unbox-channel "));
}

async function withCache<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "unbox-chat-"));
  const previous = process.env.UNBOX_CACHE_DIR;
  process.env.UNBOX_CACHE_DIR = dir;
  try {
    return await fn(dir);
  } finally {
    if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
    else process.env.UNBOX_CACHE_DIR = previous;
  }
}

const silent = { write: () => {}, writeError: () => {} };

test("the chat summary names a series phrase and leaves the rest of the opening out", () => {
  const rest = "Then the kettle cools on the quiet street today indeed.";
  const fourth = "Fourth marker stays unread in this fictional line.";
  const videos = [1, 2, 3].map((n) => video(n, `Amber lantern anchor ${n}`));
  const snap = snapshot(videos);
  const selected = selectBreakdown(snap, NOW);
  const built = buildBreakdown(snap, selected, {
    videos: videos.map((item, index) => ({
      videoId: item.id,
      segments: [
        { startSeconds: 4, text: `Hidden History #${index + 3}.` },
        { startSeconds: 40, text: `${rest} ${item.id} filler words enough to pass the readable check here now. ${fourth}` },
      ],
    })),
  });
  const report = buildReport(teardownChannel(snap, { now: NOW }));
  const summary = summaryOf(report, { breakdown: built });
  assert.match(summary, /## Channel playbook/);
  assert.match(summary, /Hidden History/);
  assert.match(summary, /seen in 3 of 3/);
  assert.equal(summary.includes(rest), false);
  assert.equal(summary.includes(fourth), false);
});

test("the chat summary keeps the keep count and leaves the quote sentence out", () => {
  const sentence = "Monday brings one blue kettle that whistles at noon while the quiet street stays empty and the little corner shop stays fully shut today indeed now.";
  const report = buildReport(teardownChannel(quietSnapshot(), { now: NOW }));
  const text = "Main question early, seen in 6 of 6 videos · recurrence high (provisional)";
  const breakdown = baseResult({
    readable: 6,
    selected: 6,
    keep: [line({ id: "keep:questionEarly", part: "keep", text, quotes: [{ videoId: "fict0000001", role: "hook", text: sentence, startSeconds: 4 }] })],
    change: [line({ id: "title-frame", part: "change", text: "Title frame, seen in 1 of 1 titles." })],
    notToCopy: [line({ id: "catchphrase-1", part: "not-to-copy", text: "Repeated line, seen in 2 of 6 videos." })],
  });
  const summary = summaryOf(report, { breakdown });
  assert.match(summary, /## What drives views/);
  assert.match(summary, /Main question early, seen in 6 of 6/);
  assert.match(summary, /## Channel playbook/);
  assert.match(summary, /## Channel playbook/);
  assert.match(summary, /Report: /);
  assert.match(summary, /Card: /);
  assert.equal(summary.includes(sentence), false);
});

test("the summary copies existing lines, caps each part, and stays quiet when a part is empty", () => {
  const source = readFileSync(new URL("../src/report/chat.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /fetch\(|Date\.now|readFileSync|writeFileSync/);
  assert.doesNotMatch(source, /explain\.ts/);

  const snap = quietSnapshot();
  const teardown = teardownChannel(snap, { now: NOW });
  const report = buildReport(teardown);
  const selected = selectBreakdown(snap, NOW);
  const built = buildBreakdown(snap, selected, { videos: [] });
  const ideas = buildNextVideoIdeas(teardown, built, {});
  assert.equal(built.keep.length, 0);
  assert.equal(built.change.length, 0);
  assert.equal(built.notToCopy.length, 0);
  assert.equal(ideas.ideas.length, 3);
  assert.equal(ideas.empty, undefined);

  const quiet = renderChatSummary({
    report,
    breakdown: built,
    ideas,
    reportPath: "/cache/reports/fictional.html",
    cardPath: "/cache/reports/fictional-card.png",
  });
  const header = `Unbox channel breakdown · [${TITLE}](https://www.youtube.com/channel/${CHANNEL}) · ${report.videos} long-form videos · read ${report.readDate}`;
  const rows = quiet.split("\n");
  assert.equal(rows[0], header);
  assert.equal(rows[1], "Early signal (2 videos)");
  assert.equal(rows[2], report.headline.text);
  assert.ok(quiet.includes(TITLE));
  assert.ok(rows.includes("No clear pattern."));
  assert.ok(rows.includes("No playbook line."));
  assert.ok(rows.includes("No signature element found."));
  assert.equal(quiet.includes("A next video can stay with the topic words already in these titles"), true);
  assert.equal(quiet.includes(EMPTY_IDEA), false);
  assert.doesNotMatch(quiet, /\brecurrence\b/);
  assert.doesNotMatch(quiet, /Stand apart/);
  assert.doesNotMatch(quiet, /series names|a trend shared|channel name and handle/);
  assert.doesNotMatch(quiet, /Read transcript|Read preview frames|views before|## Your channel/);
  assert.ok(quiet.includes("Report: /cache/reports/fictional.html"));
  assert.ok(quiet.includes("Card: /cache/reports/fictional-card.png"));
  for (const figure of report.figures) {
    if ("notMeasured" in figure) assert.ok(quiet.includes(figure.notMeasured), figure.notMeasured);
    else {
      assert.ok(quiet.includes(figure.big));
      assert.ok(quiet.includes(figure.small));
    }
  }
  assert.ok(report.notMeasured[0]);
  assert.ok(quiet.includes(`${report.notMeasured[0].part}: ${report.notMeasured[0].reason}. ${report.notMeasured[0].unlock}`));
  if (report.notMeasured[1]) {
    assert.equal(quiet.includes(`${report.notMeasured[1].part}: ${report.notMeasured[1].reason}. ${report.notMeasured[1].unlock}`), false);
  }
  const quietCommands = commandsIn(quiet);
  assert.ok(quietCommands.length <= 4);
  assert.ok(quietCommands.length < 4 || quietCommands.length === 4);
  for (const command of quietCommands) assert.ok(COMMANDS.some((pattern) => pattern.test(command)), command);
  assert.equal(quietCommands.some((command) => command.startsWith("unbox-channel video ")), false);
  assert.doesNotMatch(quiet, /Mổ xẻ|video dài|Chưa thấy mẫu/);

  const undated = renderChatSummary({
    report: { ...report, readDate: undefined },
    breakdown: built,
    ideas,
    reportPath: "/cache/reports/fictional.html",
    cardPath: "/cache/reports/fictional-card.png",
  });
  assert.equal(undated.split("\n")[0], `Unbox channel breakdown · [${TITLE}](https://www.youtube.com/channel/${CHANNEL}) · ${report.videos} long-form videos`);

  const kept = line({
    id: "keep-1",
    part: "keep",
    text: 'Titles address the viewer ("you"), seen in 4 of 6 videos · recurrence high (provisional)',
    seen: 9,
    of: 9,
    recurrence: "high",
    provisional: true,
  });
  const capped = summaryOf(report, {
    breakdown: baseResult({
      keep: [kept, line({ id: "k2", part: "keep", text: "KEEP-2, seen in 3 of 6 videos · recurrence medium (provisional)" }), line({ id: "k3", part: "keep", text: "KEEP-3, seen in 3 of 6 videos · recurrence low (provisional)" }), line({ id: "k4", part: "keep", text: "KEEP-4 should stay out" })],
      change: [
        line({ id: "c1", part: "change", text: "Title frame, seen in 4 of 6 titles.", policy: { sections: ["Reused content"], evidenceLevel: "official example" } }),
        line({ id: "c2", part: "change", text: "CHANGE-2 should stay out", policy: { sections: ["Generic or Repetitive Content"], evidenceLevel: "creators' reports" } }),
      ],
      notToCopy: [1, 2, 3, 4].map((n) =>
        line({
          id: `n${n}`,
          part: "not-to-copy",
          text: `LEAVE-${n}, seen in 2 of 6 videos.`,
          policy: { sections: ["Impersonation (Community Guidelines)"], evidenceLevel: "creators' reports" },
        }),
      ),
    }),
    ideas: {
      ideas: [1, 2, 3, 4].map((n) => ({
        id: `idea-${n}`,
        kind: "keep" as const,
        evidenceKind: "measured" as const,
        pointsTo: [],
        lines: [`IDEA-${n} line one`, `IDEA-${n} line two`],
        evidence: [{ videoId: idOf(n), title: `Fictional lamp ${n}` }],
        standApart: { change: ["c1"], notToCopy: ["n1"] },
        ...(n === 1 ? { sentence: "The next one stays on lamps" } : {}),
      })),
    },
  });
  assert.ok(capped.includes(kept.text));
  assert.equal(capped.includes("seen in 9 of 9"), false);
  assert.ok(capped.includes("KEEP-2, seen in 3 of 6 videos · recurrence medium (provisional)"));
  assert.ok(capped.includes("KEEP-3, seen in 3 of 6 videos · recurrence low (provisional)"));
  assert.equal(capped.includes("KEEP-4 should stay out"), false);
  assert.ok(capped.includes('Title frame, seen in 4 of 6 titles. Policy: Reused content (official example).'));
  assert.equal(capped.includes("CHANGE-2 should stay out"), false);
  assert.doesNotMatch(capped.split("Policy: Reused content (official example).")[0]?.split("\n").at(-1) ?? "", /recurrence/);
  assert.ok(capped.includes("LEAVE-1, seen in 2 of 6 videos. Policy: Impersonation (Community Guidelines) (creators' reports)."));
  assert.ok(capped.includes("LEAVE-3, seen in 2 of 6 videos. Policy: Impersonation (Community Guidelines) (creators' reports)."));
  assert.equal(capped.includes("LEAVE-4"), false);
  assert.ok(capped.includes("IDEA-1 line one"));
  assert.ok(capped.includes("IDEA-1 line two"));
  assert.ok(capped.includes("IDEA-3 line two"));
  assert.equal(capped.includes("IDEA-4"), false);
  assert.ok(capped.includes(`Evidence: "Fictional lamp 1" (${idOf(1)}).`));
  assert.ok(capped.includes("Direction (judgment): The next one stays on lamps."));
  assert.ok(capped.includes("Direction:"));
  assert.doesNotMatch(capped, /Stand apart/);
  const changeBlock = capped.split("## Channel playbook")[1] ?? "";
  assert.doesNotMatch(changeBlock.split("##")[0] ?? "", /\brecurrence\b/);
  const leaveBlock = capped.split("## Channel playbook")[1]?.split("##")[0] ?? "";
  assert.doesNotMatch(leaveBlock, /\brecurrence\b/);

  const figures = summaryOf(
    {
      ...report,
      headline: { template: "H2", text: "This channel's usual level rose about 2.5× around upload 3 of 10 and stayed there (provisional)", estimate: true },
      figures: [
        { id: "cadence", big: "FIG-1", small: "small 1", estimate: true },
        { id: "usual-level", big: "FIG-2 4.0×", small: "highest ratio stays on the figure", estimate: true },
        { id: "highest-ratio", big: "FIG-3", small: "small 3", estimate: false },
        { id: "cadence", notMeasured: "2 videos with an exact date, 10 needed" },
        { id: "usual-level", big: "FIG-5", small: "small 5", estimate: false },
      ],
      notMeasured: [
        { part: "Fictional missing part", code: "calibration", reason: "ends already.", unlock: "A unique unlock sentence." },
        { part: "Second missing part", code: "channel-small", reason: "another reason", unlock: "Nothing for you to do: the channel has too few videos for this." },
      ],
    },
    { breakdown: baseResult({ keep: [kept] }) },
  );
  assert.equal(figures.split("\n")[1], "Early signal (2 videos)");
  assert.equal(figures.split("\n")[2], "This channel's usual level rose about 2.5× around upload 3 of 10 and stayed there (provisional)");
  assert.equal(figures.split("\n")[3], ESTIMATE);
  assert.ok(figures.includes("FIG-1"));
  assert.ok(figures.includes("FIG-2 4.0×"));
  assert.ok(figures.includes(ESTIMATE));
  assert.ok(figures.includes("2 videos with an exact date, 10 needed"));
  assert.equal(figures.includes("FIG-5"), false);
  assert.equal((figures.match(/FIG-\d/g) ?? []).length, 3);
  assert.ok(figures.includes("Fictional missing part: ends already.. A unique unlock sentence."));
  assert.equal(figures.includes("Second missing part: another reason."), false);
  assert.doesNotMatch(figures, /views before/);
  const card = cardText(buildCard({ ...report, keep: [], change: [] }));
  assert.doesNotMatch(card.replaceAll("What drives views", ""), /×|views|outperformer|usual level|top videos|above/i);
  assert.equal(card.includes(TITLE), false);
  assert.ok(figures.includes("FIG-2 4.0×"));
  assert.equal(card.includes("4.0×"), false);

  const none = summaryOf({ ...report, notMeasured: [], oneChannel: false, teardown: { ...report.teardown, titleForms: { ...report.teardown.titleForms, measured: false }, usualLevel: { ...report.teardown.usualLevel, measured: false, videos: [] } } }, { mineCompared: true });
  assert.doesNotMatch(none, /## Not measured/);
  assert.equal(commandsIn(none).length, 0);
  assert.doesNotMatch(none, /unbox-channel /);

  const sameA = summaryOf(report);
  const sameB = summaryOf(report);
  assert.equal(sameA, sameB);
});

const script = (n: number) => Array.from({ length: 20 }, (_, index) => `word${n}${index}`).join(" ");

test("the fourth key figure is transcripts read, and the locked choices stay", async () => {
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  const assets = [...readme.matchAll(/!\[[^\]]*\]\((\.[^)]+)\)/g)].map((match) => match[1]);
  assert.equal(assets[0], ".github/assets/chat-summary.png");
  assert.ok(assets.includes(".github/assets/report.png"));
  assert.ok(assets.indexOf(".github/assets/chat-summary.png") < assets.indexOf(".github/assets/report.png"));
  const heroAt = readme.indexOf("](.github/assets/chat-summary.png)");
  assert.match(readme.slice(heroAt, readme.indexOf("## Try it")), /Mock of the chat summary, on a fictional channel/);

  const withReads = snapshot([
    { ...video(1, "Alpha kettle switch"), transcript: script(1) },
    { ...video(2, "Beta radio chassis"), transcript: script(2) },
    { ...video(3, "Gamma coil form"), transcriptStatus: "no-captions" },
  ]);
  const report = buildReport(teardownChannel(withReads, { now: NOW }));
  assert.deepEqual(
    report.figures.map((figure) => figure.id),
    ["cadence", "usual-level", "highest-ratio", "transcripts-read"],
  );
  const fourth = report.figures[3]!;
  assert.equal("notMeasured" in fourth, false);
  if ("notMeasured" in fourth) return;
  assert.equal(fourth.big, "2 of 3");
  assert.equal(fourth.small, "transcripts read for the breakdown");
  assert.equal(fourth.estimate, false);
  const summary = summaryOf(report);
  const figureBlock = summary.split("## Key figures")[1]?.split("##")[0] ?? "";
  const after = figureBlock.split("2 of 3\n")[1] ?? "";
  assert.equal(after.startsWith("transcripts read for the breakdown\n\n"), true);
  const html = renderHtml(report);
  assert.match(html, /<div class="big">2 of 3<\/div><div class="small">transcripts read for the breakdown<\/div>/);
  assert.match(html, /2 trên 3/);
  assert.match(html, /transcript đã đọc cho phần phân tích/);

  const none = buildReport(teardownChannel(quietSnapshot(), { now: NOW }));
  const missing = none.figures[3];
  assert.equal(missing?.id, "transcripts-read");
  assert.equal(missing && "notMeasured" in missing ? missing.notMeasured : "", "transcripts read not measured");
  const quietSummary = summaryOf(none);
  assert.ok(quietSummary.includes("transcripts read not measured"));
  assert.equal(quietSummary.includes("transcripts read for the breakdown"), false);
  const htmlNone = renderHtml(none);
  assert.match(htmlNone, /transcripts read not measured/);
  assert.match(htmlNone, /chưa đọc transcript/);

  const short = snapshot([{ ...video(1, "Alpha kettle switch"), transcript: "too short" }]);
  const unread = buildReport(teardownChannel(short, { now: NOW })).figures[3];
  assert.equal(unread && "notMeasured" in unread ? unread.notMeasured : "", "transcripts read not measured");

  const kept = line({ id: "keep-level", part: "keep", text: "A lamp hook, seen in 4 of 6 videos · recurrence high (provisional)" });
  const change = line({
    id: "change-level",
    part: "change",
    text: "Title frame, seen in 4 of 6 titles.",
    recurrence: "high",
    provisional: true,
    policy: { sections: ["Reused content"], evidenceLevel: "official example" },
  });
  const leave = line({
    id: "leave-level",
    part: "not-to-copy",
    text: "A named lamp, seen in 2 of 6 videos.",
    recurrence: "medium",
    provisional: true,
    policy: { sections: ["Impersonation (Community Guidelines)"], evidenceLevel: "creators' reports" },
  });
  const levels = summaryOf(report, { breakdown: baseResult({ keep: [kept], change: [change], notToCopy: [leave] }) });
  assert.ok(levels.includes("recurrence high (provisional)"));
  const changeBlock = levels.split("## Channel playbook")[1]?.split("##")[0] ?? "";
  const leaveBlock = levels.split("## Channel playbook")[1]?.split("##")[0] ?? "";
  assert.match(changeBlock, /Policy: Reused content \(official example\)\./);
  assert.match(leaveBlock, /Policy: Impersonation \(Community Guidelines\) \(creators' reports\)\./);
  assert.doesNotMatch(changeBlock, /\brecurrence\b/);
  assert.doesNotMatch(leaveBlock, /\brecurrence\b/);
  const explain = readFileSync(new URL("../src/explain.ts", import.meta.url), "utf8");
  assert.doesNotMatch(explain, /recurrence level on (the )?Change|recurrence level on What not to copy/);

  const one = summaryOf(
    {
      ...none,
      oneChannel: false,
      teardown: {
        ...none.teardown,
        titleForms: { ...none.teardown.titleForms, measured: false },
        usualLevel: { ...none.teardown.usualLevel, measured: false, videos: [] },
      },
      notMeasured: [{ part: "Cadence", code: "few-dated", reason: "2 videos with an exact date, 10 needed", unlock: "A dated upload is still missing." }],
    },
    { mineCompared: true },
  );
  const follow = one.split("## Follow-ups")[1] ?? "";
  assert.equal((follow.match(/A dated upload is still missing/g) ?? []).length, 1);
  assert.equal(commandsIn(follow).length, 0);
  assert.doesNotMatch(follow, /unbox-channel /);

  const mcp = readFileSync(new URL("../src/mcp.ts", import.meta.url), "utf8");
  assert.doesNotMatch(mcp, /mcp-app|registerApp|ui:\/\//);
  assert.match(summary, /## Key figures/);

  await withCache(async (dir) => {
    const file = join(dir, "channel.json");
    writeFileSync(file, JSON.stringify(snapshot([video(1, "Alpha kettle switch"), video(2, "Beta radio chassis")])));
    const run = await runCli(["breakdown", "--from", file, "--format", "chat", "--no-open"], {
      ...silent,
      now: NOW,
      apiKey: "",
      probeChrome: async () => "found" as const,
      imageFetcher: null,
      openReport: () => {},
      fetchTranscript: async () => ({ kind: "text" as const, text: script(9) }),
      fetcher: async () => {
        throw new Error("page fetcher should not run");
      },
    });
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /2 of 2\ntranscripts read for the breakdown/);
    assert.doesNotMatch(run.stderr.replaceAll("first 30 seconds", ""), /elapsed|time so far|\d+ seconds/);
    assert.match(run.stderr, /Read transcript 1 of 2\. About 1 transcript reads left\./);
    const reportPath = run.stdout.split("\n").find((row) => row.startsWith("Report: "))?.slice("Report: ".length);
    assert.ok(reportPath?.startsWith(dir));
    const savedHtml = readFileSync(reportPath!, "utf8");
    assert.match(savedHtml, /2 of 2/);
    assert.match(savedHtml, /transcripts read for the breakdown/);
  });
});

test("package.json and src/version.ts are 0.4.0", () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string };
  assert.equal(pkg.version, "0.4.0");
  assert.equal(VERSION, "0.4.0");
  const build = readFileSync(new URL("../src/report/build.ts", import.meta.url), "utf8");
  assert.match(build, /unbox diff --title "\.\.\."/);
  assert.match(build, /unbox video /);
  assert.doesNotMatch(build, /unbox-channel diff/);
});

test("--format is rejected before a read, and --confirm prints no summary", async () => {
  await withCache(async (dir) => {
    const file = join(dir, "channel.json");
    writeFileSync(file, JSON.stringify(quietSnapshot()));
    const missing = join(dir, "missing.json");
    let fetches = 0;
    const deps = {
      ...silent,
      now: NOW,
      apiKey: "",
      probeChrome: async () => "found" as const,
      openReport: () => {
        throw new Error("should not open");
      },
      imageFetcher: null,
      fetchTranscript: async () => {
        throw new Error("should not read a transcript");
      },
      fetcher: async () => {
        fetches += 1;
        throw new Error("should not read a page");
      },
    };
    const rejected = async (args: string[], pattern: RegExp) => {
      const run = await runCli(args, deps);
      assert.equal(run.status, 2, `${args.join(" ")} ${run.stderr}`);
      assert.match(run.stderr, pattern);
      assert.equal(run.stdout.includes("Unbox channel breakdown ·"), false);
      assert.equal(existsSync(join(dir, "reports")), false);
    };
    await rejected(["channel", "--from", missing, "--format", "chat"], /--format belongs to the breakdown command/);
    await rejected(["video", "--format", "chat"], /--format belongs to the breakdown command/);
    await rejected(["diff", "--format", "chat"], /--format belongs to the breakdown command/);
    await rejected(["share", "--format", "chat"], /--format belongs to the breakdown command/);
    await rejected(["explain", "--format", "chat"], /--format belongs to the breakdown command/);
    await rejected(["setup", "--format", "chat"], /--format belongs to the breakdown command/);
    await rejected(["mcp", "--format", "chat"], /--format belongs to the breakdown command/);
    await rejected(["breakdown", "--from", missing, "--format", "markdown"], /--format must be chat/);
    await rejected(["--from", missing, "--format", "chat", "--json"], /--format chat cannot be combined with --json/);
    await rejected(["breakdown", "--format"], /--format must be chat/);
    assert.equal(fetches, 0);
    assert.equal(existsSync(missing), false);

    const help = await runCli(["--help"], silent);
    assert.match(help.stdout, /--format chat/);

    const confirmed = await runCli(["breakdown", "--from", file, "--confirm", "--format", "chat"], deps);
    assert.equal(confirmed.status, 0, confirmed.stderr);
    assert.match(confirmed.stdout, /# Channel teardown:/);
    assert.match(confirmed.stdout, /Selected for a breakdown/);
    assert.match(confirmed.stdout, /Transcripts are read in this order/);
    assert.match(confirmed.stderr, /Paused before reading transcripts\. Run the same command without --confirm to read them\./);
    assert.equal(confirmed.stdout.includes("Unbox channel breakdown ·"), false);
    assert.equal(confirmed.stdout.includes("Card:"), false);
    assert.equal(confirmed.stderr.includes("Card:"), false);
    assert.equal(existsSync(join(dir, "reports")), false);
    assert.equal(existsSync(join(dir, "breakdowns")), false);
    assert.equal(fetches, 0);
  });
});

test("--format chat prints the summary, writes the card, and a plain run does not", async () => {
  await withCache(async (dir) => {
    const file = join(dir, "channel.json");
    writeFileSync(file, JSON.stringify(snapshot([video(1, "How you fix a lantern 1"), video(2, "How you fix a lantern 2")])));
    const opened: string[] = [];
    const base = {
      now: NOW,
      apiKey: "",
      probeChrome: async () => "found" as const,
      imageFetcher: null,
      fetchTranscript: async () => ({ kind: "status" as const, status: "no captions" as const }),
      fetcher: async () => {
        throw new Error("page fetcher should not run");
      },
    };
    const plain = await runCli(["breakdown", "--from", file, "--no-open"], {
      ...base,
      ...silent,
      openReport: () => {
        opened.push("plain");
      },
    });
    assert.equal(plain.status, 0, plain.stderr);
    assert.match(plain.stdout, /# Channel teardown:/);
    assert.equal(plain.stdout.includes("Unbox channel breakdown ·"), false);
    assert.equal(readdirSync(join(dir, "reports")).some((name) => name.endsWith("-card.png")), false);

    const err: string[] = [];
    let atRead = "";
    const chat = await runCli(["--from", file, "--format", "chat", "--lang", "vi"], {
      ...base,
      write: () => {},
      writeError: (text) => {
        err.push(text);
      },
      fetchTranscript: async () => {
        if (atRead === "") atRead = err.join("");
        return { kind: "status", status: "no captions" };
      },
      openReport: (path) => {
        opened.push(path);
      },
    });
    assert.equal(chat.status, 0, chat.stderr);
    assert.match(atRead, /Selected for a breakdown/);
    assert.match(atRead, /Transcripts are read in this order/);
    assert.doesNotMatch(atRead, /Read transcript/);
    assert.ok(atRead.indexOf("Selected for a breakdown") < chat.stderr.indexOf("Read transcript 1 of"));
    assert.match(chat.stderr, /Read transcript 1 of 2\. About 1 transcript reads left\./);
    assert.match(chat.stderr, /Read transcript 2 of 2\. About 0 transcript reads left\./);
    assert.match(chat.stderr, /# Channel teardown:/);
    assert.doesNotMatch(chat.stdout, /# Channel teardown:|Read transcript|Read preview frames|Selected for a breakdown|Transcript patterns count|## Your channel/);
    assert.ok(chat.stdout.startsWith(`Unbox channel breakdown · [${TITLE}](https://www.youtube.com/channel/${CHANNEL}) · `));
    assert.match(chat.stdout, /Titles talk to the viewer as "you" \(2 of 2\)/);
    assert.doesNotMatch(chat.stdout, /recurrence high \(provisional\)/);
    assert.ok(chat.stdout.includes("No playbook line."));
    assert.ok(chat.stdout.includes("No signature element found."));
    assert.ok(chat.stdout.includes('Evidence: "How you fix a lantern 1" (fict0000001)'));
    assert.ok(chat.stdout.includes("Direction:"));
    assert.equal(chat.stdout.includes(EMPTY_IDEA), false);
    assert.doesNotMatch(chat.stdout, /Stand apart|Mổ xẻ|video dài|Chưa thấy mẫu/);
    const reportPath = chat.stdout.split("\n").find((row) => row.startsWith("Report: "))?.slice("Report: ".length);
    const cardPath = chat.stdout.split("\n").find((row) => row.startsWith("Card: "))?.slice("Card: ".length);
    assert.ok(reportPath && existsSync(reportPath));
    assert.ok(cardPath && existsSync(cardPath));
    assert.doesNotMatch(cardPath, /youtu|ytimg/i);
    assert.equal(opened.length, 1);
    assert.equal(opened[0], reportPath);
    const png = readFileSync(cardPath);
    assert.equal(png[0], 0x89);
    assert.equal(png.subarray(1, 4).toString(), "PNG");
    const saved = JSON.parse(readFileSync(cardPath.replace(/-card\.png$/, ".json"), "utf8")) as Report;
    const card = cardText(buildCard(saved));
    assert.doesNotMatch(card.replaceAll("What drives views", ""), /×|views|outperformer|usual level|top videos|above/i);
    assert.equal(card.includes(TITLE), false);
    assert.equal(saved.channel.title, TITLE);
    for (const figure of saved.figures.slice(0, 4)) {
      if ("notMeasured" in figure) assert.ok(chat.stdout.includes(figure.notMeasured));
      else {
        assert.ok(chat.stdout.includes(figure.big));
        assert.ok(chat.stdout.includes(figure.small));
      }
    }
    assert.ok(chat.stdout.includes(saved.headline.text));
    const html = readFileSync(reportPath, "utf8");
    assert.match(html, /lang="vi"/);
    assert.match(html, /Mổ xẻ kênh/);
    assert.match(html, /Unbox channel breakdown · <a href="https:\/\/www\.youtube\.com\/channel\/UCfictional0000000000000" target="_blank" rel="noopener noreferrer">Fictional Lantern Bench<\/a>/);
    assert.doesNotMatch(html, /unbox-channel diff|unbox-channel breakdown --mine/);
    const breakdownPath = chat.stderr.match(/Breakdown: (.+)/)?.[1];
    assert.ok(breakdownPath);
    const breakdown = JSON.parse(readFileSync(breakdownPath, "utf8")) as { keep: { text: string; seen: number; of: number }[] };
    assert.ok(breakdown.keep[0]);
    assert.ok(chat.stdout.includes(breakdown.keep[0].text));
    assert.match(breakdown.keep[0].text, new RegExp(`(?:seen in ${breakdown.keep[0].seen} of ${breakdown.keep[0].of}|in ${breakdown.keep[0].seen} of the ${breakdown.keep[0].of}|\\(${breakdown.keep[0].seen} of ${breakdown.keep[0].of}\\))`));
    for (const command of commandsIn(chat.stdout)) assert.ok(COMMANDS.some((pattern) => pattern.test(command)), command);
    assert.ok(commandsIn(chat.stdout).length <= 4);

    const named = await runCli(["breakdown", "--from", file, "--format", "chat", "--no-open"], { ...base, ...silent, openReport: () => opened.push("named") });
    assert.equal(named.status, 0, named.stderr);
    assert.ok(named.stdout.startsWith(`Unbox channel breakdown · [${TITLE}](https://www.youtube.com/channel/${CHANNEL}) · `));
    assert.equal(opened.includes("named"), false);
    assert.equal(readdirSync(join(dir, "reports")).filter((name) => name.endsWith("-card.png")).length, 1);
  });
});

test("break_down_channel returns the summary and the card image, and teardown_channel stays JSON", async () => {
  await withCache(async (dir) => {
    const words = (id: string) => Array.from({ length: 20 }, (_, index) => `${id}w${index}`).join(" ");
    const file = join(dir, "channel.json");
    writeFileSync(
      file,
      JSON.stringify(
        snapshot([
          { ...video(1, "How you fix a lantern 1", 9_000), transcript: words(idOf(1)) },
          { ...video(2, "How you fix a lantern 2", 1_000), transcript: words(idOf(2)) },
        ]),
      ),
    );
    const block = join(dir, "block-live.mjs");
    writeFileSync(block, "globalThis.fetch = async () => { throw new Error('live fetch blocked in test'); };\n");
    const env: Record<string, string> = {};
    for (const [key, value] of Object.entries(process.env)) if (value !== undefined) env[key] = value;
    env.UNBOX_CACHE_DIR = dir;
    env.NODE_OPTIONS = `${process.env.NODE_OPTIONS ?? ""} --import ${block}`.trim();
    delete env.YOUTUBE_API_KEY;
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL("../src/cli.ts", import.meta.url)), "mcp"],
      cwd: fileURLToPath(new URL("..", import.meta.url)),
      env,
      stderr: "pipe",
    });
    transport.stderr?.on("data", () => {});
    const client = new Client({ name: "unbox-chat-summary-test", version: "0" });
    await client.connect(transport);
    try {
      const listed = await client.listTools();
      assert.deepEqual(
        listed.tools.map((tool) => tool.name).sort(),
        ["break_down_channel", "check_differentiation", "explain_signal", "teardown_channel", "teardown_video"],
      );
      const source = readFileSync(new URL("../src/mcp.ts", import.meta.url), "utf8");
      assert.match(source, /noOpen: true/);
      const progress: string[] = [];
      const result = await client.callTool({ name: "break_down_channel", arguments: { from: file } }, undefined, {
        onprogress: (note) => {
          if (note.message) progress.push(note.message);
        },
      });
      assert.equal(result.isError, undefined);
      assert.ok("content" in result && Array.isArray(result.content));
      const text = result.content.find((block) => block.type === "text");
      const image = result.content.find((block) => block.type === "image");
      assert.ok(text && text.type === "text");
      assert.ok(text.text.startsWith(`Unbox channel breakdown · [${TITLE}](https://www.youtube.com/channel/${CHANNEL}) · `));
      assert.match(text.text, /^Report: /m);
      assert.match(text.text, /^Card: /m);
      assert.doesNotMatch(text.text, /"keep":|Read transcript|Read preview frames/);
      assert.ok(image && image.type === "image");
      assert.equal(image.mimeType, "image/png");
      const png = Buffer.from(image.data, "base64");
      assert.equal(png[0], 0x89);
      assert.equal(png.subarray(1, 4).toString(), "PNG");
      assert.ok(progress.some((message) => /Read transcript \d+ of \d+\. About \d+ transcript reads left\./.test(message)));
      const cardPath = text.text.split("\n").find((row) => row.startsWith("Card: "))?.slice("Card: ".length);
      assert.ok(cardPath && existsSync(cardPath));
      const saved = JSON.parse(readFileSync(cardPath.replace(/-card\.png$/, ".json"), "utf8")) as Report;
      assert.equal(cardText(buildCard(saved)).includes(TITLE), false);

      const channel = await client.callTool({ name: "teardown_channel", arguments: { from: [file] } });
      assert.ok("content" in channel && Array.isArray(channel.content));
      const channelBlock = channel.content[0];
      assert.ok(channelBlock && channelBlock.type === "text");
      assert.equal(JSON.parse(channelBlock.text).channel.title, TITLE);
      assert.doesNotMatch(channelBlock.text, /Report: /);
      assert.equal(channel.content.some((block) => block.type === "image"), false);

      const paused = await client.callTool({ name: "break_down_channel", arguments: { from: file, confirm: true } });
      assert.ok("content" in paused && Array.isArray(paused.content));
      const pause = paused.content[0];
      assert.ok(pause && pause.type === "text");
      assert.match(pause.text, /Paused before reading transcripts/);
      assert.doesNotMatch(pause.text, /Report: |Card: /);
      assert.equal(paused.content.some((block) => block.type === "image"), false);
    } finally {
      await client.close();
    }
  });
});
