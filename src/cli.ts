#!/usr/bin/env node
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { readAgentLabels } from "./agent-labels.ts";
import { runBreakdownCommand, type BreakdownRunInput } from "./breakdown-run.ts";
import { runChannelCommand } from "./channel-run.ts";
import { CHROME_MISSING, keyLine, nodeLine, probeInstalledChrome, YOUTUBE_SETUP } from "./checks.ts";
import { runDiffCommand } from "./diff-run.ts";
import { explainResult } from "./explain.ts";
import { cacheDir } from "./ingest/cache.ts";
import type { PageFetcher } from "./ingest/pages.ts";
import { startMcpServer } from "./mcp.ts";
import { openSavedReport } from "./open-report.ts";
import { buildReport, type Report } from "./report/build.ts";
import { buildCard, cardText, renderCardPng, renderCardSvg } from "./report/card.ts";
import { renderHtml } from "./report/html.ts";
import { saveReport } from "./report/save.ts";
import { compareChannels } from "./channels.ts";
import { renderCompareHtml } from "./signals/opportunity-gaps.ts";
import { runVideoCommand } from "./video-run.ts";
import { VERSION } from "./version.ts";
import { HELP, commandHelp } from "./cli-help.ts";


const KNOWN_COMMANDS = new Set(["channel", "breakdown", "video", "diff", "share", "explain", "mcp", "setup"]);

export interface CliDeps {
  nodeVersion?: string;
  probeChrome?: () => Promise<"found" | "missing">;
  openReport?: (file: string) => void | Promise<void>;
  fetcher?: PageFetcher;
  now?: number;
  /** Pass "" to ignore a key in the environment. Omit to use YOUTUBE_API_KEY. The value is never printed. */
  apiKey?: string;
  fetchTranscript?: BreakdownRunInput["fetchTranscript"];
  imageFetcher?: BreakdownRunInput["imageFetcher"];
  write?: (text: string) => void;
  writeError?: (text: string) => void;
}

export interface CliRun {
  status: number;
  stdout: string;
  stderr: string;
}

function parseFailure(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  if (message.includes("--more") && message.includes("argument missing")) return "--more needs a whole number of 1 or more, for example --more 10.\n";
  if (message.includes("--drop") && message.includes("argument missing")) return "--drop needs a whole number of 1 or more.\n";
  if (message.includes("--add") && message.includes("argument missing")) return "--add needs an 11-character video id or a watch URL.\n";
  if (message.includes("--title") && message.includes("argument missing")) return "--title needs a title.\n";
  if (message.includes("--against") && message.includes("argument missing")) return "--against needs a breakdown JSON file.\n";
  if (message.includes("--mine") && message.includes("argument missing")) return "--mine needs a snapshot JSON file.\n";
  if (message.includes("--format") && message.includes("argument missing")) return "--format must be chat.\n";
  if (message.includes("--agent-labels") && message.includes("argument missing")) return "--agent-labels needs a JSON file.\n";
  return `Could not read the command. ${message}\n`;
}

function parseArgv(argv: string[]) {
  return parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      from: { type: "string", multiple: true },
      json: { type: "boolean", default: false },
      top: { type: "string" },
      lang: { type: "string" },
      html: { type: "string" },
      angle: { type: "string" },
      "show-name": { type: "boolean", default: false },
      out: { type: "string" },
      "thumbnail-labels": { type: "string" },
      "comment-theme-names": { type: "string" },
      "no-open": { type: "boolean", default: false },
      drop: { type: "string", multiple: true },
      add: { type: "string", multiple: true },
      more: { type: "string" },
      confirm: { type: "boolean", default: false },
      transcript: { type: "string" },
      beats: { type: "string" },
      title: { type: "string", multiple: true },
      against: { type: "string", multiple: true },
      mine: { type: "string", multiple: true },
      format: { type: "string" },
      "agent-labels": { type: "string" },
      version: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });
}

export async function runCli(argv: string[], deps: CliDeps = {}): Promise<CliRun> {
  const out: string[] = [];
  const err: string[] = [];
  const write = (text: string) => {
    out.push(text);
    (deps.write ?? ((chunk: string) => process.stdout.write(chunk)))(text);
  };
  const writeError = (text: string) => {
    err.push(text);
    (deps.writeError ?? ((chunk: string) => process.stderr.write(chunk)))(text);
  };
  const done = (status: number): CliRun => ({ status, stdout: out.join(""), stderr: err.join("") });

  let parsed: ReturnType<typeof parseArgv>;
  try {
    parsed = parseArgv(argv);
  } catch (error) {
    writeError(parseFailure(error));
    return done(2);
  }
  const { values, positionals } = parsed;
  if (values.version) {
    write(`${VERSION}\n`);
    return done(0);
  }
  const first = positionals[0];
  const known = first !== undefined && KNOWN_COMMANDS.has(first);
  const command = known ? first : undefined;
  const breakdownRefs = known ? positionals.slice(1) : positionals;
  const files = values.from ?? [];
  const breakdownRun = command === "breakdown" || (command === undefined && !values.help && (breakdownRefs.length > 0 || files.length > 0));
  if (!values.help && values.format !== undefined) {
    if (!breakdownRun) {
      writeError("--format belongs to the breakdown command.\n");
      return done(2);
    }
    if (values.format !== "chat") {
      writeError(`--format must be chat. Got "${values.format}".\n`);
      return done(2);
    }
    if (values.json) {
      writeError("--format chat cannot be combined with --json.\n");
      return done(2);
    }
  }
  if (command === "mcp" && !values.help) {
    await startMcpServer();
    return done(-1);
  }
  if (values.help) {
    write(commandHelp(command));
    return done(0);
  }
  if (!known && breakdownRefs.length === 0 && files.length === 0) {
    write(HELP);
    return done(2);
  }
  if ((values.mine?.length ?? 0) > 0 && !breakdownRun) {
    writeError("--mine belongs to the breakdown command.\n");
    return done(2);
  }
  if (values["agent-labels"] !== undefined && !breakdownRun) {
    writeError("--agent-labels belongs to the breakdown command.\n");
    return done(2);
  }
  if (values["comment-theme-names"] !== undefined && command !== "channel") {
    writeError("--comment-theme-names belongs to the channel command.\n");
    return done(2);
  }
  const breakdownOnly = (values.drop?.length ?? 0) > 0 || (values.add?.length ?? 0) > 0 || values.more !== undefined;
  if (breakdownOnly && !breakdownRun) {
    writeError("--drop, --add and --more belong to the breakdown command.\n");
    return done(2);
  }
  if (values.confirm && !breakdownRun && command !== "video") {
    writeError("--confirm belongs to the breakdown command and the video command.\n");
    return done(2);
  }
  if (values["no-open"] && !breakdownRun) {
    writeError("--no-open belongs to the breakdown command.\n");
    return done(2);
  }
  if ((values.transcript !== undefined || values.beats !== undefined) && command !== "video") {
    writeError("--transcript and --beats belong to the video command.\n");
    return done(2);
  }
  if (((values.title?.length ?? 0) > 0 || (values.against?.length ?? 0) > 0) && command !== "diff") {
    writeError("--title and --against belong to the diff command.\n");
    return done(2);
  }
  if (command === "setup") return done(await setup(positionals, files, deps, write, writeError));
  if (breakdownRun) {
    if (values.top !== undefined || values.angle !== undefined || values["show-name"] || values.out !== undefined || values["thumbnail-labels"] !== undefined) {
      writeError("breakdown takes a channel or --from, and --drop, --add, --more, --confirm, --json, --format, --mine, --lang, --html, --no-open and --agent-labels.\n");
      return done(2);
    }
    const agentLabels = values["agent-labels"] === undefined ? undefined : readAgentLabels(values["agent-labels"]);
    if (typeof agentLabels === "string") {
      writeError(agentLabels);
      return done(2);
    }
    if ((values.mine?.length ?? 0) > 1) {
      writeError("breakdown takes one --mine.\n");
      return done(2);
    }
    const run = await runBreakdownCommand({
      files,
      refs: breakdownRefs,
      drop: values.drop ?? [],
      add: values.add ?? [],
      ...(values.more !== undefined ? { more: values.more } : {}),
      ...(values.mine?.[0] !== undefined ? { mine: values.mine[0] } : {}),
      ...(values.lang !== undefined ? { lang: values.lang } : {}),
      ...(values.html !== undefined ? { html: values.html } : {}),
      confirm: values.confirm,
      json: values.json,
      ...(values.format === "chat" ? { format: "chat" as const } : {}),
      noOpen: values["no-open"],
      ...(deps.nodeVersion !== undefined ? { nodeVersion: deps.nodeVersion } : {}),
      probeChrome: deps.probeChrome ?? probeInstalledChrome,
      openReport: deps.openReport ?? openSavedReport,
      ...(deps.fetcher ? { fetcher: deps.fetcher } : {}),
      ...(deps.now !== undefined ? { now: deps.now } : {}),
      ...(deps.apiKey !== undefined ? { apiKey: deps.apiKey } : {}),
      ...(deps.fetchTranscript ? { fetchTranscript: deps.fetchTranscript } : {}),
      ...(deps.imageFetcher !== undefined ? { imageFetcher: deps.imageFetcher } : {}),
      ...(agentLabels?.labels ? { labels: agentLabels.labels } : {}),
      ...(agentLabels?.keepFlags ? { keepFlags: agentLabels.keepFlags } : {}),
      write,
      writeError,
    });
    return done(run.status);
  }
  if (command === "video") {
    if (values.top !== undefined || values.lang !== undefined || values.html !== undefined || values.angle !== undefined || values["show-name"] || values.out !== undefined || values["thumbnail-labels"] !== undefined) {
      writeError("video takes a video id, --transcript, --from, --beats, --confirm and --json.\n");
      return done(2);
    }
    if (files.length > 1) {
      writeError("video takes one --from.\n");
      return done(2);
    }
    const refs = positionals.slice(1);
    if (refs.length > 1) {
      writeError("video takes one video id.\n");
      return done(2);
    }
    const pasted = values.transcript === "-" ? readFileSync(0, "utf8") : undefined;
    const run = await runVideoCommand({
      ...(refs[0] !== undefined ? { ref: refs[0] } : {}),
      ...(values.transcript !== undefined && values.transcript !== "-" ? { transcriptPath: values.transcript } : {}),
      ...(pasted !== undefined ? { stdin: pasted } : {}),
      ...(files[0] !== undefined ? { from: files[0] } : {}),
      ...(values.beats !== undefined ? { beatsPath: values.beats } : {}),
      confirm: values.confirm,
      json: values.json,
      write,
      writeError,
    });
    return done(run.status);
  }
  if (command === "diff") {
    if (positionals.length > 1 || files.length > 0 || values.top !== undefined || values.lang !== undefined || values.html !== undefined || values.angle !== undefined || values["show-name"] || values.out !== undefined || values["thumbnail-labels"] !== undefined) {
      writeError("diff takes --title, --against and --json.\n");
      return done(2);
    }
    const run = runDiffCommand({
      titles: values.title ?? [],
      against: values.against ?? [],
      json: values.json,
      write,
      writeError,
    });
    return done(run.status);
  }
  if (command === "share") {
    if (files.length > 1) {
      writeError("share takes one --from.\n");
      return done(2);
    }
    return done(await share(files[0], values.angle, values["show-name"], values.out, write, writeError));
  }
  if (command === "explain") return done(explain(positionals[1], positionals, write, writeError));
  if (command === "channel") {
    const refs = positionals.slice(1);
    if (files.length === 0 && refs.length === 0) {
      write(HELP);
      return done(2);
    }
    const prepared = await runChannelCommand({
      files,
      refs,
      top: values.top,
      lang: values.lang,
      thumbnailLabelsPath: values["thumbnail-labels"],
      commentThemeNamesPath: values["comment-theme-names"],
      json: values.json,
    });
    if (prepared.status === 2) {
      writeError(prepared.stderr);
      return done(2);
    }
    write(prepared.stdout);
    for (const item of prepared.items) {
      const report = buildReport(item.teardown);
      const copyTo = values.html === undefined ? undefined : prepared.items.length === 1 ? values.html : htmlCopy(values.html, item.teardown.channel.id);
      const saved = saveReport(report, renderHtml(report, { markdown: item.markdown, lang: prepared.lang }), copyTo === undefined ? {} : { copyTo });
      writeError(`Report: ${saved.html}\n${saved.copy ? `Copy: ${saved.copy}\n` : ""}`);
    }
    if (prepared.items.length >= 2) {
      const gaps = compareChannels(prepared.items.map((item) => item.teardown)).opportunityGaps;
      if (gaps) {
        const dir = join(cacheDir(), "reports");
        mkdirSync(dir, { recursive: true });
        const comparePath = join(dir, `compare-${prepared.items.map((item) => item.teardown.channel.id.replace(/[^\w-]/g, "_")).join("-")}.html`);
        writeFileSync(comparePath, renderCompareHtml(gaps, prepared.lang));
        writeError(`Report: ${comparePath}\n`);
      }
    }
    return done(0);
  }
  write(HELP);
  return done(2);
}

async function setup(positionals: string[], files: string[], deps: CliDeps, write: (text: string) => void, writeError: (text: string) => void): Promise<number> {
  if (positionals.length > 1 || files.length > 0) {
    writeError("setup does not take a channel. Nothing was read.\n");
    return 2;
  }
  const version = deps.nodeVersion ?? process.versions.node;
  const node = nodeLine(version);
  if (!node.ok) {
    writeError(node.line);
    return 2;
  }
  write(node.line);
  const chrome = await (deps.probeChrome ?? probeInstalledChrome)();
  write(chrome === "found" ? "Google Chrome was found.\n" : CHROME_MISSING);
  write(keyLine(deps.apiKey !== undefined ? deps.apiKey : process.env.YOUTUBE_API_KEY));
  write(YOUTUBE_SETUP);
  return 0;
}

/** `--html out/report.html` with several channels writes `out/report-<channel id>.html` for each. */
function htmlCopy(file: string, channelId: string): string {
  const ext = extname(file);
  const stem = ext ? file.slice(0, -ext.length) : file;
  return `${stem}-${channelId.replace(/[^\w-]/g, "_")}${ext || ".html"}`;
}

function explain(signal: string | undefined, positionals: string[], write: (text: string) => void, writeError: (text: string) => void): number {
  if (positionals.length > 2) {
    writeError("explain takes at most one signal.\n");
    return 2;
  }
  const result = explainResult(signal);
  if (result.stderr) writeError(result.stderr);
  if (result.stdout) write(result.stdout);
  return result.status;
}

async function share(from: string | undefined, angle: string | undefined, showName: boolean, out: string | undefined, write: (text: string) => void, writeError: (text: string) => void): Promise<number> {
  const file = from ?? latestReport();
  if (!file) {
    writeError("No report found. Run `unbox-channel <channel>` or `unbox-channel channel <channel>` first, or give --from <report.json>.\n");
    return 2;
  }
  let report: Report;
  try {
    report = JSON.parse(readFileSync(file, "utf8")) as Report;
  } catch {
    writeError(`${file} is not an Unbox report. Give the .json saved next to a report (the path is printed when a report is made).\n`);
    return 2;
  }
  if (!report || !Array.isArray((report as { figures?: unknown }).figures)) {
    writeError(`${file} is not an Unbox report. Give the .json saved next to a report (the path is printed when a report is made).\n`);
    return 2;
  }
  const card = buildCard(report, { ...(angle ? { angle } : {}), showName });
  const png = out ?? file.replace(/\.json$/, "") + "-card.png";
  mkdirSync(dirname(png), { recursive: true });
  writeFileSync(png, await renderCardPng(renderCardSvg(card)));
  write(cardText(card));
  writeError(`Card: ${png}\n`);
  return 0;
}

function latestReport(): string | undefined {
  const dir = join(cacheDir(), "reports");
  if (!existsSync(dir)) return undefined;
  const files = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => join(dir, f));
  return files.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
}

function isDirectRun(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return import.meta.url === pathToFileURL(realpathSync(entry)).href;
  } catch {
    return false;
  }
}

if (isDirectRun()) {
  runCli(process.argv.slice(2)).then(
    (run) => {
      // The MCP server stays up on stdin. Every other command exits with its code.
      if (run.status >= 0) process.exit(run.status);
    },
    (err: unknown) => {
      process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
      process.exit(1);
    },
  );
}
