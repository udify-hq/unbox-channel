import { readFileSync } from "node:fs";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { agentLabelsOrError } from "./agent-labels.ts";
import { runBreakdownCommand } from "./breakdown-run.ts";
import { runChannelCommand } from "./channel-run.ts";
import { probeInstalledChrome } from "./checks.ts";
import { CHANNELS } from "./config.ts";
import { runDiffCommand } from "./diff-run.ts";
import { explainResult } from "./explain.ts";
import { THUMBNAIL_LABELS } from "./signals/thumbnails.ts";
import { VERSION } from "./version.ts";
import { runVideoCommand } from "./video-run.ts";

type ToolContent = { type: "text"; text: string } | { type: "image"; data: string; mimeType: string };
type ToolResult = { content: ToolContent[]; isError?: boolean };

const textResult = (text: string, isError = false): ToolResult => ({
  content: [{ type: "text", text }],
  ...(isError ? { isError } : {}),
});

/**
 * MCP server for the commands that exist.
 * teardown_channel is `channel --json` without the HTML report. explain_signal is `explain`.
 * break_down_channel writes the HTML report and the share-card PNG, and returns the chat summary.
 * It does not open a browser. teardown_video is `video --json`. check_differentiation is `diff --json`.
 */
export function createMcpServer(): McpServer {
  const server = new McpServer({ name: "unbox-channel", version: VERSION });

  server.registerTool(
    "break_down_channel",
    {
      title: "Break down a channel",
      description:
        "One channel. Returns the fixed chat summary. Writes the HTML report and the share-card PNG on this machine and does not open a browser. Does not return the breakdown JSON. Pass channel or from, not both.",
      inputSchema: {
        channel: z.string().optional().describe("One @handle, channel id, channel URL or video URL"),
        from: z.string().optional().describe("One channel snapshot JSON file, instead of a live channel"),
        drop: z.array(z.string()).optional().describe("Positions to drop, starting at 1"),
        add: z.array(z.string()).optional().describe("Video ids or watch URLs to append"),
        more: z.union([z.string(), z.number()]).optional().describe("How many more videos to add"),
        confirm: z.boolean().optional().describe("Print the list and stop before the transcript read. Writes no HTML file."),
        mine: z.string().optional().describe("One snapshot JSON file. A live channel is refused."),
        noOpen: z.boolean().optional().describe("Ignored. This tool never opens a browser."),
        lang: z.enum(["en", "vi"]).optional().describe("Which language is checked when a person opens the file. Default en."),
        html: z.string().optional().describe("Also write a copy of the HTML report to this file."),
        agentLabels: z
          .unknown()
          .optional()
          .describe(
            'The same object as --agent-labels: {"labels":{"beatOrder":{"<video id>":"<string>"},"premise":{"<video id>":"<string>"},"signature":{"<video id>":"<string>"}},"keepFlags":[{"name":"<name>","text":"<text>","kind":"measured" or "judgment","values":{"<video id>":true or false},"hook":true}]}. A keep flag may set hook to true. The tool counts them. It does not invent a label.',
          ),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (args, extra) => {
      try {
        const parsedLabels = args.agentLabels === undefined ? undefined : agentLabelsOrError(args.agentLabels, "agentLabels");
        if (typeof parsedLabels === "string") return textResult(parsedLabels, true);
        const pending: Promise<void>[] = [];
        let step = 0;
        const run = await runBreakdownCommand({
          files: args.from ? [args.from] : [],
          refs: args.channel ? [args.channel] : [],
          drop: args.drop ?? [],
          add: args.add ?? [],
          ...(args.more !== undefined ? { more: String(args.more) } : {}),
          ...(args.mine !== undefined ? { mine: args.mine } : {}),
          ...(args.lang !== undefined ? { lang: args.lang } : {}),
          ...(args.html !== undefined ? { html: args.html } : {}),
          ...(args.confirm === true ? {} : { format: "chat" as const }),
          confirm: args.confirm === true,
          noOpen: true,
          probeChrome: probeInstalledChrome,
          onProgress: (line) => {
            const token = extra._meta?.progressToken;
            if (token === undefined) return;
            step += 1;
            pending.push(
              extra.sendNotification({
                method: "notifications/progress",
                params: { progressToken: token, progress: step, message: line.replace(/\n$/, "") },
              }),
            );
          },
          write: () => {},
          writeError: () => {},
          ...(parsedLabels?.labels ? { labels: parsedLabels.labels } : {}),
          ...(parsedLabels?.keepFlags ? { keepFlags: parsedLabels.keepFlags } : {}),
        });
        await Promise.all(pending);
        if (run.status !== 0) return textResult(run.stderr || run.stdout, true);
        if (!run.reportPath || !run.cardPath) return textResult(run.stderr || run.stdout);
        const content: ToolContent[] = [{ type: "text", text: run.stdout }];
        try {
          content.push({ type: "image", data: readFileSync(run.cardPath).toString("base64"), mimeType: "image/png" });
        } catch {
          // The summary still names the card path when the PNG cannot be read back.
        }
        return { content };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return textResult(`${message}\n`, true);
      }
    },
  );

  server.registerTool(
    "teardown_channel",
    {
      title: "Tear down a channel",
      description: `Same JSON as \`unbox-channel channel ... --json\`. One channel, or up to ${CHANNELS.maxPerRun} side by side. Give channel references in channels, or snapshot files in from, not both. Does not write the HTML report. Saves a compact local snapshot of each channel and, when a previous snapshot exists, returns whatChanged.`,
      inputSchema: {
        channels: z.array(z.string()).optional().describe("@handle, channel id or channel URL"),
        from: z.array(z.string()).optional().describe("Paths to channel snapshot JSON files, instead of fetching"),
        top: z.number().optional().describe("How many most viewed and newest videos to list. A whole number of 1 or more. Default 5."),
        thumbnailLabels: z
          .record(z.string(), z.array(z.string()))
          .optional()
          .describe(`What each thumbnail shows, by video id. Labels: ${THUMBNAIL_LABELS.join(", ")}. Lines built from them are marked "judgment".`),
        commentThemeNames: z
          .record(z.string(), z.string())
          .optional()
          .describe('A name for a comment keyword: {"<keyword>": "<name>"}. The name is marked "judgment". The tool does not write a name.'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    async (args) => {
      try {
        const prepared = await runChannelCommand({
          files: args.from ?? [],
          refs: args.channels ?? [],
          top: args.top === undefined ? undefined : String(args.top),
          lang: undefined,
          thumbnailLabelsPath: undefined,
          ...(args.thumbnailLabels !== undefined ? { thumbnailLabelsRaw: args.thumbnailLabels } : {}),
          ...(args.commentThemeNames !== undefined ? { commentThemeNamesRaw: args.commentThemeNames } : {}),
          json: true,
        });
        if (prepared.status === 2) return textResult(prepared.stderr, true);
        return textResult(prepared.stdout);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return textResult(`${message}\n`, true);
      }
    },
  );

  server.registerTool(
    "explain_signal",
    {
      title: "Explain a signal",
      description: "How each number is computed and the thresholds it uses. Same text as `unbox-channel explain [signal]`. Omit signal to print every signal. Read-only.",
      inputSchema: {
        signal: z.string().optional().describe("One signal name. Omit to print every signal."),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ signal }) => {
      const result = explainResult(signal);
      if (result.status !== 0) return textResult(result.stderr, true);
      return textResult(result.stdout);
    },
  );

  server.registerTool(
    "teardown_video",
    {
      title: "Tear down a video",
      description:
        "Same JSON as `unbox-channel video ... --json`. One video id or watch URL, or a transcript file (.srt, .vtt or .txt). from is one snapshot. beats is a JSON file of beats. confirm skips the storyboard read. Read-only.",
      inputSchema: {
        video: z.string().optional().describe("One 11-character video id or a watch URL"),
        transcript: z.string().optional().describe("Path to a .srt, .vtt or .txt transcript file"),
        from: z.string().optional().describe("One channel snapshot JSON file"),
        beats: z.string().optional().describe("JSON file of beats the caller already decided"),
        confirm: z.boolean().optional().describe("Skip the storyboard read. When a transcript fetch would run, stop before the read."),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (args) => {
      try {
        const run = await runVideoCommand({
          ...(args.video !== undefined ? { ref: args.video } : {}),
          ...(args.transcript !== undefined ? { transcriptPath: args.transcript } : {}),
          ...(args.from !== undefined ? { from: args.from } : {}),
          ...(args.beats !== undefined ? { beatsPath: args.beats } : {}),
          confirm: args.confirm === true,
          json: true,
        });
        if (run.status === 2) return textResult(run.stderr, true);
        return textResult(run.stdout);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return textResult(`${message}\n`, true);
      }
    },
  );

  server.registerTool(
    "check_differentiation",
    {
      title: "Check differentiation",
      description:
        "Same JSON as `unbox-channel diff ... --json`. Draft titles against saved breakdown JSON files. With no against, the newest breakdown JSON in the cache is the whole set. Does not read YouTube. Read-only.",
      inputSchema: {
        title: z.array(z.string()).optional().describe("Draft titles. One item is one --title."),
        against: z.array(z.string()).optional().describe("Breakdown JSON files. One item is one --against."),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (args) => {
      try {
        const run = runDiffCommand({
          titles: args.title ?? [],
          against: args.against ?? [],
          json: true,
        });
        if (run.status === 2) return textResult(run.stderr, true);
        return textResult(run.stdout);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return textResult(`${message}\n`, true);
      }
    },
  );

  return server;
}

export async function startMcpServer(): Promise<void> {
  await createMcpServer().connect(new StdioServerTransport());
}
