import { CHANNELS, INFLECTION, THUMBNAILS } from "./config.ts";
import { channelMarkdown } from "./channel-link.ts";
import { opportunityGaps, opportunityGapsMarkdown, type OpportunityGaps } from "./signals/opportunity-gaps.ts";
import { renderMarkdown, type ChannelTeardown } from "./teardown.ts";

/**
 * Several channels side by side (PRD R1, issue #9).
 * Pure: teardowns in, columns and "seen in N of M channels" out. Each channel is already
 * analysed on its own. A pattern is listed only when it passes that signal's own rule
 * in at least CHANNELS.minShared channels. No network and no model call.
 */

export type ChannelPatternKind = "title" | "frame" | "topic" | "top" | "thumbnail-family" | "inflection";

export interface ChannelColumn {
  channelId: string;
  /** What this channel shows. "Not measured" when that part could not be measured. */
  text: string;
  /** True when the pattern passes that signal's own rule on this channel. */
  passes: boolean;
}

export interface ChannelPattern {
  id: string;
  kind: ChannelPatternKind;
  label: string;
  columns: ChannelColumn[];
  seen: number;
  of: number;
  /** The summary row: "seen in N of M channels". */
  summary: string;
}

export interface ChannelsSideBySide {
  channels: ChannelTeardown[];
  patterns: ChannelPattern[];
  /** Present when two or more channels are compared. The first channel is the target. */
  opportunityGaps?: OpportunityGaps;
}

interface Hit {
  kind: ChannelPatternKind;
  label: string;
  text: string;
}

const KIND_ORDER: ChannelPatternKind[] = ["title", "frame", "topic", "top", "thumbnail-family", "inflection"];

const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");

/** Patterns that pass their own rule on this channel. */
function hits(t: ChannelTeardown): Map<string, Hit> {
  const out = new Map<string, Hit>();
  const add = (id: string, kind: ChannelPatternKind, label: string, text: string) => out.set(id, { kind, label, text });
  if (t.titleForms.measured) {
    for (const trait of t.titleForms.traits) add(`title:${trait.id}`, "title", trait.label, `${trait.seen} of ${t.titleForms.titles}`);
    for (const frame of t.titleForms.frames) add(`frame:${frame.pattern}`, "frame", `Title frame "${frame.pattern}"`, `${frame.titles.length} of ${t.titleForms.titles}`);
  }
  if (t.topics.measured) {
    for (const group of t.topics.groups) {
      const name = group.keywords.join(" · ");
      add(`topic:${name}`, "topic", `Topic group '${name}'`, `${group.videos.length} of ${t.videos}`);
    }
  }
  if (t.topVsRest.measured) {
    for (const trait of t.topVsRest.traits) {
      if (!trait.reported || trait.id.startsWith("thumb-family:")) continue;
      let id = `top:${trait.id}`;
      if (trait.id.startsWith("frame:")) {
        const matched = /^Title uses frame "(.*)"$/.exec(trait.label);
        const pattern = matched?.[1];
        if (!pattern) continue;
        id = `top-frame:${pattern}`;
      }
      const note = `more common among top videos (provisional)${trait.judgment ? " · judgment" : ""}`;
      add(id, "top", `${trait.label} · ${note}`, `${trait.top[0]} of ${trait.top[1]} top videos vs ${trait.rest[0]} of ${trait.rest[1]} others`);
    }
  }
  const family = t.thumbnails.families[0];
  if (t.thumbnails.measured && family && family.videos.length >= THUMBNAILS.familyChangeShare * t.thumbnails.read)
    add("thumbnail-family", "thumbnail-family", "Thumbnail family (same layout by perceptual hash)", `${family.videos.length} of ${t.thumbnails.read}`);
  if (t.inflection.found && t.inflection.rise !== undefined && t.inflection.position !== undefined)
    add("inflection", "inflection", `Inflection point${INFLECTION.provisional ? " (provisional)" : ""}`, `rose about ${t.inflection.rise.toFixed(1)}× at upload ${t.inflection.position} of ${t.inflection.of}`);
  return out;
}

/** A channel that does not pass: the count when this part measured it, otherwise "Not measured" or "not shown". */
function absent(t: ChannelTeardown, kind: ChannelPatternKind, id: string): { text: string; passes: false } {
  switch (kind) {
    case "title": {
      if (!t.titleForms.measured) return { text: "Not measured", passes: false };
      const trait = (t.titleForms.allTraitsForTopVsRest ?? []).find((x) => x.id === id.slice("title:".length));
      if (!trait) return { text: "Not measured", passes: false };
      return { text: `${trait.seen} of ${t.titleForms.titles}`, passes: false };
    }
    case "frame":
      return { text: t.titleForms.measured ? "not shown" : "Not measured", passes: false };
    case "topic":
      return { text: t.topics.measured ? "not shown" : "Not measured", passes: false };
    case "top":
      return { text: t.topVsRest.measured ? "not shown" : "Not measured", passes: false };
    case "thumbnail-family":
      return { text: t.thumbnails.measured ? "not shown" : "Not measured", passes: false };
    case "inflection":
      return { text: t.inflection.notMeasured ? "Not measured" : "not shown", passes: false };
    default: {
      const exhaustive: never = kind;
      return exhaustive;
    }
  }
}

export function compareChannels(channels: ChannelTeardown[]): ChannelsSideBySide {
  const found = channels.map(hits);
  const meta = new Map<string, Hit>();
  for (const map of found) for (const [id, hit] of map) if (!meta.has(id)) meta.set(id, hit);
  const patterns: ChannelPattern[] = [];
  for (const [id, hit] of meta) {
    const columns: ChannelColumn[] = channels.map((t, i) => {
      const pass = found[i]?.get(id);
      return pass ? { channelId: t.channel.id, text: pass.text, passes: true } : { channelId: t.channel.id, ...absent(t, hit.kind, id) };
    });
    const seen = columns.filter((c) => c.passes).length;
    if (seen < CHANNELS.minShared) continue;
    patterns.push({ id, kind: hit.kind, label: hit.label, columns, seen, of: channels.length, summary: `seen in ${seen} of ${channels.length} channels` });
  }
  patterns.sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.label.localeCompare(b.label) || a.id.localeCompare(b.id));
  return { channels, patterns, ...(channels.length >= 2 ? { opportunityGaps: opportunityGaps(channels) } : {}) };
}

function headers(channels: ChannelTeardown[]): string[] {
  return channels.map((c) => cell(channelMarkdown(c.channel)));
}

/** Side-by-side summary, then each channel's own teardown, unchanged. */
export function renderChannelsMarkdown(side: ChannelsSideBySide): string {
  const out = ["# Channels side by side", ""];
  if (side.patterns.length === 0) {
    out.push(`No pattern is seen in ${CHANNELS.minShared} or more of these channels.`);
  } else {
    const head = headers(side.channels);
    out.push(`| Pattern | ${head.join(" | ")} |`, `|---|${head.map(() => "---").join("|")}|`);
    for (const pattern of side.patterns) {
      out.push(`| ${cell(pattern.label)} | ${pattern.columns.map((c) => cell(c.text)).join(" | ")} |`);
      out.push(`| ${pattern.summary} |${" |".repeat(pattern.columns.length)}`);
    }
  }
  out.push("");
  if (side.opportunityGaps) out.push(opportunityGapsMarkdown(side.opportunityGaps, side.channels.length));
  for (const t of side.channels) out.push(renderMarkdown(t).trimEnd(), "");
  return out.join("\n").replace(/\n*$/, "\n");
}
