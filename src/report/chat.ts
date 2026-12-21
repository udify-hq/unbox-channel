import { catchphraseMoreNote, type BreakdownLine, type BreakdownResult } from "../signals/breakdown.ts";
import { viewerInsightLines } from "../signals/viewer-insights.ts";
import { ideaSupportBullets, nextVideoDirectionLine, type NextVideoIdeas } from "../signals/next-video-ideas.ts";
import { buildNextVideoBlueprint, nextVideoBlueprintMarkdown } from "../signals/next-video-blueprint.ts";
import { buildChannelBlueprint, channelBlueprintMarkdown } from "../signals/channel-blueprint.ts";
import { channelMarkdown } from "../channel-link.ts";
import { channelDnaMarkdown } from "../signals/channel-dna.ts";
import { hookComparisonMarkdown } from "../signals/hook-comparison.ts";
import { longFormCountLine } from "../teardown.ts";
import type { NotMeasuredLine, Report } from "./build.ts";
import { fewVideoMode } from "./headline.ts";
import { printedLine } from "./wording.ts";

/**
 * The fixed chat summary (spec: design/specs/2026-12-09-chat-summary.md, decisions 1A–16A).
 * Report, breakdown, next-video ideas and the two paths in. Text out.
 * Every number is copied from those inputs. No network, no clock, no model.
 */

const ESTIMATE = "Unbox estimate · not YouTube data";
const FIXABLE = new Set<NotMeasuredLine["code"]>(["no-dates", "few-dated", "too-recent", "captions-locked"]);
const FOLLOW_UPS = 4;

export interface ChatSummaryInput {
  report: Report;
  breakdown: BreakdownResult;
  ideas: NextVideoIdeas;
  reportPath: string;
  cardPath: string;
  /** This run already compared a snapshot with --mine. The mine follow-up does not apply. */
  mineCompared?: boolean;
}

function header(report: Report): string {
  const read = report.readDate ? ` · read ${report.readDate}` : "";
  return `Unbox channel breakdown · ${channelMarkdown(report.channel)} · ${longFormCountLine(report.videos, report.teardown.excluded.shorts, fewVideoMode(report.teardown))}${read}`;
}

function policyClause(item: BreakdownLine): string {
  if (!item.policy) return "";
  return ` Policy: ${item.policy.sections.join("; ")} (${item.policy.evidenceLevel}).`;
}

function followUps(report: Report, mineCompared: boolean): { text: string; command?: string }[] {
  const steps: { text: string; command?: string }[] = [];
  const fixable = report.notMeasured.find((item) => FIXABLE.has(item.code));
  if (fixable) steps.push({ text: fixable.unlock });
  if (report.teardown.titleForms.measured) steps.push({ text: "Check your draft titles against this channel.", command: 'unbox-channel diff --title "..."' });
  const top = report.teardown.usualLevel.measured ? report.teardown.usualLevel.videos[0] : undefined;
  if (top) steps.push({ text: "Tear down the video furthest above the usual level.", command: `unbox-channel video ${top.id}` });
  if (report.oneChannel) steps.push({ text: "Add 2–4 channels from your niche to see what the niche shares, not one channel.", command: "unbox-channel channel @… @…" });
  if (!mineCompared) steps.push({ text: "Put your own channel next to this one.", command: "unbox-channel breakdown --mine <snapshot.json>" });
  return steps.slice(0, FOLLOW_UPS);
}

/** Markdown for one finished breakdown. The same inputs give the same text. */
export function renderChatSummary(input: ChatSummaryInput): string {
  const { report, breakdown, ideas } = input;
  const lines: string[] = [header(report), ...(report.teardown.confidence ? [report.teardown.confidence.en] : []), report.headline.text];
  if (report.headline.estimate) lines.push(ESTIMATE);
  const dna = channelDnaMarkdown(report.teardown.channelDna ?? {});
  if (dna.length) lines.push("", ...dna.slice(0, -1));
  const hooks = hookComparisonMarkdown(report.teardown.hookComparison);
  if (hooks.length) lines.push("", ...hooks.slice(0, -1));
  lines.push("", "## Key figures", "");
  for (const figure of report.figures.slice(0, 4)) {
    if ("notMeasured" in figure) {
      lines.push(figure.notMeasured, "");
      continue;
    }
    lines.push(figure.big, figure.small);
    if (figure.estimate) lines.push(ESTIMATE);
    lines.push("");
  }

  lines.push("## What drives views", "");
  const keep = breakdown.keep.slice(0, 3);
  if (keep.length === 0) lines.push("No clear pattern.", "");
  else for (const item of keep) lines.push(`- ${printedLine(item.id, item.text, "en", report.teardown, item.ofWhat)}`, "");

  lines.push("## Channel playbook", "");
  const change = breakdown.change[0];
  lines.push(change ? `- ${printedLine(change.id, change.text, "en", report.teardown, change.ofWhat)}${policyClause(change)}` : "No playbook line.", "");
  const leave = breakdown.notToCopy.slice(0, 3);
  const series = breakdown.notToCopy.filter((item) => item.id.startsWith("series-") && !leave.some((shown) => shown.id === item.id));
  if (leave.length === 0 && !change) lines.push("No signature element found.", "");
  else for (const item of [...leave, ...series]) lines.push(`- ${printedLine(item.id, item.text, "en", report.teardown, item.ofWhat)}${policyClause(item)}`, "");
  const catchphrases = breakdown.notToCopy.filter((item) => item.id.startsWith("catchphrase-")).length;
  const shownCatchphrases = leave.filter((item) => item.id.startsWith("catchphrase-")).length;
  const hiddenCatchphrases = catchphrases - shownCatchphrases + (breakdown.catchphrasesLeftOut ?? 0);
  if (hiddenCatchphrases > 0) lines.push(catchphraseMoreNote(hiddenCatchphrases), "");

  const insights = viewerInsightLines(report.teardown.viewerInsights).filter((line) => !line.trimStart().startsWith("Excerpt:"));
  lines.push(...insights, "");

  lines.push("## Next video ideas", "");
  const shown = ideas.ideas.slice(0, 3);
  if (shown.length === 0) lines.push(ideas.empty ?? "No idea with enough evidence.", "");
  else {
    for (const idea of shown) {
      for (const bullet of ideaSupportBullets(idea)) lines.push(bullet);
      lines.push(nextVideoDirectionLine(idea.sentence, idea, idea.lines.length === 0), "");
    }
  }
  const blueprint = breakdown.nextVideoBlueprint ?? buildNextVideoBlueprint({ teardown: report.teardown, ideas, breakdown });
  const blueprintLines = nextVideoBlueprintMarkdown(blueprint, "en");
  if (blueprintLines.length) lines.push(...blueprintLines);
  const channelPlan = breakdown.channelBlueprint ?? buildChannelBlueprint({ teardown: report.teardown, ideas, breakdown });
  const channelLines = channelBlueprintMarkdown(channelPlan, "en");
  if (channelLines.length) lines.push(...channelLines);

  lines.push(`Report: ${input.reportPath}`, `Card: ${input.cardPath}`, "");

  const missing = report.notMeasured[0];
  if (missing) lines.push("## Not measured", "", `${missing.part}: ${missing.reason}. ${missing.unlock}`, "");

  const steps = followUps(report, input.mineCompared === true);
  if (steps.length > 0) {
    lines.push("## Follow-ups", "");
    for (const step of steps) {
      lines.push(step.text);
      if (step.command) lines.push(step.command);
      lines.push("");
    }
  }
  return `${lines.join("\n").replace(/\n+$/, "")}\n`;
}
