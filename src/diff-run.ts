/**
 * `diff` command. Reads saved breakdown JSON and runs the title check.
 * With no --against, the newest breakdown JSON in the cache is the whole set.
 * A file with no long-form titles is refused. The selected ten are not a fallback.
 */

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { cacheDir } from "./ingest/cache.ts";
import { checkDraftTitles, renderTitleCheck, type TitleCheckBreakdown, type TitleCheckTrait } from "./signals/title-check.ts";

export interface DiffRunInput {
  titles: readonly string[];
  against: readonly string[];
  json?: boolean;
  directory?: string;
  write?: (text: string) => void;
  writeError?: (text: string) => void;
}

export interface DiffRun {
  status: 0 | 2;
  stdout: string;
  stderr: string;
}

function fail(input: DiffRunInput, error: string): DiffRun {
  input.writeError?.(error);
  return { status: 2, stdout: "", stderr: error };
}

function notBreakdown(file: string): string {
  return `${file} is not an Unbox breakdown. Give a breakdown JSON file (the path is printed when a breakdown is saved).\n`;
}

function noTitles(file: string): string {
  return `${file} has no long-form titles. Run breakdown again so the saved file includes them.\n`;
}

function latestBreakdown(directory: string): string | undefined {
  if (!existsSync(directory)) return undefined;
  const files = readdirSync(directory).filter((name) => name.endsWith(".json")).map((name) => join(directory, name));
  return files.sort((left, right) => statSync(right).mtimeMs - statSync(left).mtimeMs)[0];
}

function pair(value: unknown): [number, number] | undefined {
  if (!Array.isArray(value) || value.length !== 2) return undefined;
  const [left, right] = value;
  if (typeof left !== "number" || typeof right !== "number" || !Number.isFinite(left) || !Number.isFinite(right)) return undefined;
  return [left, right];
}

function parseTrait(value: unknown): TitleCheckTrait | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const trait = value as Record<string, unknown>;
  const top = pair(trait.top);
  const rest = pair(trait.rest);
  if (typeof trait.id !== "string" || typeof trait.label !== "string" || !top || !rest) return undefined;
  if (trait.pattern !== undefined && typeof trait.pattern !== "string") return undefined;
  return {
    id: trait.id,
    label: trait.label,
    top,
    rest,
    ...(typeof trait.pattern === "string" ? { pattern: trait.pattern } : {}),
  };
}

function loadBreakdown(file: string): { ok: true; breakdown: TitleCheckBreakdown } | { ok: false; error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, "utf8")) as unknown;
  } catch {
    return { ok: false, error: notBreakdown(file) };
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, error: notBreakdown(file) };
  const doc = raw as Record<string, unknown>;
  if (typeof doc.channelId !== "string") return { ok: false, error: notBreakdown(file) };
  if (!Array.isArray(doc.longFormTitles)) return { ok: false, error: noTitles(file) };
  const longFormTitles: { videoId: string; title: string }[] = [];
  for (const row of doc.longFormTitles) {
    if (!row || typeof row !== "object" || Array.isArray(row)) return { ok: false, error: notBreakdown(file) };
    const item = row as Record<string, unknown>;
    if (typeof item.videoId !== "string" || typeof item.title !== "string") return { ok: false, error: notBreakdown(file) };
    longFormTitles.push({ videoId: item.videoId, title: item.title });
  }
  const breakdown: TitleCheckBreakdown = {
    channelId: doc.channelId,
    longFormTitles,
    ...(typeof doc.channelTitle === "string" ? { channelTitle: doc.channelTitle } : {}),
    ...(typeof doc.channelHandle === "string" ? { channelHandle: doc.channelHandle } : {}),
  };
  if ("titleTraitsMoreCommon" in doc) {
    if (!Array.isArray(doc.titleTraitsMoreCommon)) return { ok: false, error: notBreakdown(file) };
    const traits: TitleCheckTrait[] = [];
    for (const trait of doc.titleTraitsMoreCommon) {
      const parsed = parseTrait(trait);
      if (!parsed) return { ok: false, error: notBreakdown(file) };
      traits.push(parsed);
    }
    breakdown.titleTraitsMoreCommon = traits;
  }
  if ("titleTraitsNotMeasured" in doc) {
    if (typeof doc.titleTraitsNotMeasured !== "string") return { ok: false, error: notBreakdown(file) };
    breakdown.titleTraitsNotMeasured = doc.titleTraitsNotMeasured;
  }
  return { ok: true, breakdown };
}

/** Run the title check. Exit 2 writes the error and no overlap sentence. Exit 0 is the check, including no overlap. */
export function runDiffCommand(input: DiffRunInput): DiffRun {
  if (input.titles.length === 0 || input.titles.some((title) => title.trim().length === 0)) {
    return fail(input, "--title needs a title.\n");
  }
  const folder = input.directory ?? join(cacheDir(), "breakdowns");
  const paths = input.against.length > 0 ? [...input.against] : [latestBreakdown(folder)].filter((file): file is string => file !== undefined);
  if (paths.length === 0) {
    return fail(input, "No breakdown found. Run unbox-channel breakdown --from <snapshot.json> first, or give --against <breakdown.json>.\n");
  }
  const breakdowns: TitleCheckBreakdown[] = [];
  const seen = new Set<string>();
  for (const file of paths) {
    const loaded = loadBreakdown(file);
    if (!loaded.ok) return fail(input, loaded.error);
    if (seen.has(loaded.breakdown.channelId)) {
      return fail(input, `The same channel was given more than once (${loaded.breakdown.channelId}). Give each channel once.\n`);
    }
    seen.add(loaded.breakdown.channelId);
    breakdowns.push(loaded.breakdown);
  }
  const result = checkDraftTitles(input.titles, breakdowns);
  const stdout = input.json ? `${JSON.stringify(result, null, 2)}\n` : renderTitleCheck(result, breakdowns);
  input.write?.(stdout);
  return { status: 0, stdout, stderr: "" };
}
