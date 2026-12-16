import { readFileSync } from "node:fs";
import type { BreakdownKeepFlag, BreakdownLabels } from "./signals/breakdown.ts";

/**
 * The caller file for #142, decisions 1A, 2B and 4A.
 * Script skeleton, emotional premise, signature labels, and keep flags.
 * A keep flag may set hook to true. readsOut and layout are not in this file.
 */

export interface AgentLabelsFile {
  labels?: BreakdownLabels;
  keepFlags?: BreakdownKeepFlag[];
}

const SHAPE =
  '{"labels":{"beatOrder":{"<video id>":"<string>"},"premise":{"<video id>":"<string>"},"signature":{"<video id>":"<string>"}},"keepFlags":[{"name":"<name>","text":"<text>","kind":"measured" or "judgment","values":{"<video id>":true or false},"hook":true}]}';

/** One English sentence. The subject is the file path, or agentLabels on the MCP tool. */
export function agentLabelsError(subject: string): string {
  return `${subject} is not an agent labels file: give ${SHAPE}.\n`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function stringMap(raw: unknown): Record<string, string> | undefined {
  if (!isRecord(raw)) return undefined;
  const out: Record<string, string> = {};
  for (const [id, value] of Object.entries(raw)) {
    if (typeof value !== "string") return undefined;
    out[id] = value;
  }
  return out;
}

function keepFlag(raw: unknown): BreakdownKeepFlag | undefined {
  if (!isRecord(raw)) return undefined;
  const keys = Object.keys(raw);
  if (keys.some((key) => key !== "name" && key !== "text" && key !== "kind" && key !== "values" && key !== "hook")) return undefined;
  if (typeof raw.name !== "string" || typeof raw.text !== "string") return undefined;
  if (raw.kind !== "measured" && raw.kind !== "judgment") return undefined;
  if (!isRecord(raw.values)) return undefined;
  const values: Record<string, boolean> = {};
  for (const [id, value] of Object.entries(raw.values)) {
    if (typeof value !== "boolean") return undefined;
    values[id] = value;
  }
  if ("hook" in raw && raw.hook !== true) return undefined;
  return {
    name: raw.name,
    text: raw.text,
    kind: raw.kind,
    values,
    ...("hook" in raw ? { hook: true as const } : {}),
  };
}

/** The object on the CLI file and on break_down_channel. A string is the one error sentence. */
export function agentLabelsOrError(raw: unknown, subject: string): AgentLabelsFile | string {
  const bad = agentLabelsError(subject);
  if (!isRecord(raw)) return bad;
  if (Object.keys(raw).some((key) => key !== "labels" && key !== "keepFlags")) return bad;
  const out: AgentLabelsFile = {};
  if ("labels" in raw) {
    if (!isRecord(raw.labels)) return bad;
    if (Object.keys(raw.labels).some((key) => key !== "beatOrder" && key !== "premise" && key !== "signature")) return bad;
    const labels: BreakdownLabels = {};
    if ("beatOrder" in raw.labels) {
      const beatOrder = stringMap(raw.labels.beatOrder);
      if (!beatOrder) return bad;
      labels.beatOrder = beatOrder;
    }
    if ("premise" in raw.labels) {
      const premise = stringMap(raw.labels.premise);
      if (!premise) return bad;
      labels.premise = premise;
    }
    if ("signature" in raw.labels) {
      const signature = stringMap(raw.labels.signature);
      if (!signature) return bad;
      labels.signature = signature;
    }
    out.labels = labels;
  }
  if ("keepFlags" in raw) {
    if (!Array.isArray(raw.keepFlags)) return bad;
    const flags: BreakdownKeepFlag[] = [];
    for (const item of raw.keepFlags) {
      const flag = keepFlag(item);
      if (!flag) return bad;
      flags.push(flag);
    }
    out.keepFlags = flags;
  }
  return out;
}

/** Read the CLI file. A missing file, or a file that is not the shape, is the one sentence. */
export function readAgentLabels(file: string): AgentLabelsFile | string {
  try {
    return agentLabelsOrError(JSON.parse(readFileSync(file, "utf8")), file);
  } catch {
    return agentLabelsError(file);
  }
}
