import { channelLabel } from "../channel-link.ts";
import { TITLE_FRAMES } from "../config.ts";
import { median, ratioShown } from "../stats.ts";
import { clock, type ChannelTeardown } from "../teardown.ts";
import { words } from "../text.ts";
import { cadenceWording } from "./channel-dna.ts";

/**
 * Opportunity Gaps for a multi-channel compare (issue #211).
 * Spec: design/specs/2026-12-19-opportunity-gaps.md.
 * Pure: teardowns already computed in, rows out. No network and no model call.
 * The first channel is the target. The others are peers.
 */

export type OpportunityGapKind = "topic" | "length" | "cadence" | "title";

export interface OpportunityGapRow {
  kind: OpportunityGapKind;
  peerChannelId: string;
  evidence: { en: string; vi: string };
}

export interface OpportunityGaps {
  target: { channelId: string; label: string };
  rows: OpportunityGapRow[];
  quiet: boolean;
  empty: { en: string; vi: string };
}

const EMPTY = {
  en: "No opportunity gap was measured between these channels.",
  vi: "Không đo được khoảng trống cơ hội nào giữa các kênh này.",
};

const TITLE_TRAIT = /^(number|question|you|caps-word|brackets|colon-or-dash|words-short|words-long)$/;

const KIND_ORDER: OpportunityGapKind[] = ["topic", "length", "cadence", "title"];

function titleWords(title: string): Set<string> {
  return new Set(words(title.toLowerCase()));
}

/** A target title covers the topic when it contains every keyword of the peer group. */
function targetCovers(target: ChannelTeardown, keywords: string[]): boolean {
  return target.longVideos.some((video) => {
    const found = titleWords(video.title);
    return keywords.every((keyword) => found.has(keyword.toLowerCase()));
  });
}

function highPerforming(group: ChannelTeardown["topics"]["groups"][number]): boolean {
  if (group.medianRatio !== undefined && group.medianRatio >= 1) return true;
  return (group.outperformers ?? 0) >= 1;
}

function peerName(peer: ChannelTeardown): string {
  return channelLabel(peer.channel);
}

function outperformerLengths(peer: ChannelTeardown): number[] {
  const lengths = new Map(peer.longVideos.map((video) => [video.id, video.durationSeconds]));
  const out: number[] = [];
  for (const video of peer.usualLevel.videos) {
    if (!video.outperformer) continue;
    const seconds = lengths.get(video.id);
    if (seconds !== undefined) out.push(seconds);
  }
  return out;
}

function traitSeen(channel: ChannelTeardown, id: string): number {
  const traits = channel.titleForms.allTraitsForTopVsRest ?? channel.titleForms.traits;
  return traits.find((trait) => trait.id === id)?.seen ?? 0;
}

function framePattern(label: string): string | undefined {
  return /^Title uses frame "(.*)"$/.exec(label)?.[1];
}

function topicRows(target: ChannelTeardown, peer: ChannelTeardown): OpportunityGapRow[] {
  if (!peer.topics.measured || target.longVideos.length === 0) return [];
  const rows: OpportunityGapRow[] = [];
  for (const group of peer.topics.groups) {
    if (!highPerforming(group) || targetCovers(target, group.keywords)) continue;
    const keywords = group.keywords.join(" · ");
    const seen = `seen in ${group.videos.length} of ${peer.videos}`;
    const seenVi = `có ở ${group.videos.length} trên ${peer.videos}`;
    const ratio =
      group.medianRatio !== undefined
        ? ` Median views are ${ratioShown(group.medianRatio).toFixed(1)}× that channel's usual level. Our estimate, not YouTube's numbers.`
        : "";
    const ratioVi =
      group.medianRatio !== undefined
        ? ` Lượt xem đứng giữa là ${ratioShown(group.medianRatio).toFixed(1)}× mức thường thấy của kênh đó. Đây là ước lượng, không phải số của YouTube.`
        : "";
    rows.push({
      kind: "topic",
      peerChannelId: peer.channel.id,
      evidence: {
        en: `${peerName(peer)} covers ${keywords}, ${seen}.${ratio} ${channelLabel(target.channel)} has no long-form title with those words.`,
        vi: `${peerName(peer)} có chủ đề ${keywords}, ${seenVi}.${ratioVi} ${channelLabel(target.channel)} chưa có tiêu đề video dài nào chứa các từ đó.`,
      },
    });
  }
  return rows;
}

function lengthRow(target: ChannelTeardown, peer: ChannelTeardown): OpportunityGapRow | undefined {
  const range = target.length.distribution;
  const lengths = outperformerLengths(peer);
  if (!range || lengths.length === 0) return undefined;
  const peerMedian = median(lengths);
  if (peerMedian === undefined) return undefined;
  const targetClock = clock(range.median);
  const peerClock = clock(peerMedian);
  if (targetClock === peerClock) return undefined;
  const targetRange = `${clock(range.q25)}–${clock(range.q75)}`;
  return {
    kind: "length",
    peerChannelId: peer.channel.id,
    evidence: {
      en: `${channelLabel(target.channel)}: most videos sit between ${targetRange}, median ${targetClock}. ${peerName(peer)} top videos: median length ${peerClock}. Correlation, not cause.`,
      vi: `${channelLabel(target.channel)}: phần lớn video dài từ ${targetRange}, mức đứng giữa ${targetClock}. Video nổi bật của ${peerName(peer)}: độ dài đứng giữa ${peerClock}. Đây là tương quan, không phải nguyên nhân.`,
    },
  };
}

function cadenceRow(target: ChannelTeardown, peer: ChannelTeardown): OpportunityGapRow | undefined {
  if (!target.cadence.measured || !peer.cadence.measured) return undefined;
  if (target.cadence.medianGapDays === undefined || peer.cadence.medianGapDays === undefined) return undefined;
  if (peer.usualLevel.outperformer.count < 1) return undefined;
  const targetWording = cadenceWording(target.cadence.medianGapDays);
  const peerWording = cadenceWording(peer.cadence.medianGapDays);
  if (targetWording === peerWording) return undefined;
  const targetDays = Math.round(target.cadence.medianGapDays);
  const peerDays = Math.round(peer.cadence.medianGapDays);
  return {
    kind: "cadence",
    peerChannelId: peer.channel.id,
    evidence: {
      en: `${channelLabel(target.channel)} uploads about every ${targetDays} days (${targetWording}). ${peerName(peer)} uploads about every ${peerDays} days (${peerWording}). Correlation, not cause.`,
      vi: `${channelLabel(target.channel)} đăng khoảng mỗi ${targetDays} ngày (${targetWording}). ${peerName(peer)} đăng khoảng mỗi ${peerDays} ngày (${peerWording}). Đây là tương quan, không phải nguyên nhân.`,
    },
  };
}

function titleRows(target: ChannelTeardown, peer: ChannelTeardown): OpportunityGapRow[] {
  if (!peer.topVsRest.measured) return [];
  const rows: OpportunityGapRow[] = [];
  for (const trait of peer.topVsRest.traits) {
    if (!trait.reported) continue;
    const seen = `seen in ${trait.top[0]} of ${trait.top[1]}`;
    const seenVi = `có ở ${trait.top[0]} trên ${trait.top[1]}`;
    if (TITLE_TRAIT.test(trait.id)) {
      if (traitSeen(target, trait.id) >= TITLE_FRAMES.minSeen) continue;
      rows.push({
        kind: "title",
        peerChannelId: peer.channel.id,
        evidence: {
          en: `${trait.label} is more common among ${peerName(peer)} top videos, ${seen} top videos. ${channelLabel(target.channel)} uses it in fewer than ${TITLE_FRAMES.minSeen} titles.`,
          vi: `${trait.label} gặp nhiều hơn ở video nổi bật của ${peerName(peer)}, ${seenVi} video nổi bật. ${channelLabel(target.channel)} dùng cách này trong dưới ${TITLE_FRAMES.minSeen} tiêu đề.`,
        },
      });
      continue;
    }
    const pattern = trait.id.startsWith("frame:") ? framePattern(trait.label) : undefined;
    if (!pattern) continue;
    if (target.titleForms.frames.some((frame) => frame.pattern === pattern)) continue;
    rows.push({
      kind: "title",
      peerChannelId: peer.channel.id,
      evidence: {
        en: `Title frame "${pattern}" is more common among ${peerName(peer)} top videos, ${seen} top videos. ${channelLabel(target.channel)} does not list that frame.`,
        vi: `Khung tiêu đề "${pattern}" gặp nhiều hơn ở video nổi bật của ${peerName(peer)}, ${seenVi} video nổi bật. ${channelLabel(target.channel)} không có khung đó.`,
      },
    });
  }
  return rows;
}

/** Gaps for the first channel against the peers. Fewer than two channels returns no rows. */
export function opportunityGaps(channels: ChannelTeardown[]): OpportunityGaps {
  const target = channels[0];
  const emptyTarget = { channelId: target?.channel.id ?? "", label: target ? channelLabel(target.channel) : "" };
  if (!target || channels.length < 2) {
    return { target: emptyTarget, rows: [], quiet: false, empty: EMPTY };
  }
  const rows: OpportunityGapRow[] = [];
  for (const peer of channels.slice(1)) {
    rows.push(...topicRows(target, peer));
    const length = lengthRow(target, peer);
    if (length) rows.push(length);
    const cadence = cadenceRow(target, peer);
    if (cadence) rows.push(cadence);
    rows.push(...titleRows(target, peer));
  }
  rows.sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.evidence.en.localeCompare(b.evidence.en));
  return { target: emptyTarget, rows, quiet: rows.length === 0, empty: EMPTY };
}

const cell = (text: string) => text.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");

/** English Markdown section. Empty when there is only one channel. */
export function opportunityGapsMarkdown(gaps: OpportunityGaps, channelCount: number): string {
  if (channelCount < 2) return "";
  const out = ["## Opportunity Gaps", ""];
  if (gaps.quiet) {
    out.push(gaps.empty.en, "");
    return out.join("\n");
  }
  out.push(`Target: ${gaps.target.label}. Correlation, not cause.`, "");
  out.push("| Gap | Evidence |", "|---|---|");
  for (const row of gaps.rows) out.push(`| ${row.kind} | ${cell(row.evidence.en)} |`);
  out.push("");
  return out.join("\n");
}

function esc(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** One language block. The details element starts open. */
export function renderOpportunityGapsHtml(gaps: OpportunityGaps, lang: "en" | "vi"): string {
  const vi = lang === "vi";
  const heading = vi ? "Khoảng trống cơ hội" : "Opportunity Gaps";
  if (gaps.quiet) {
    return `<details class="gaps" open><summary><h2>${heading}</h2></summary><p>${esc(vi ? gaps.empty.vi : gaps.empty.en)}</p></details>`;
  }
  const lead = vi
    ? `Kênh đang xét: ${gaps.target.label}. Đây là tương quan, không phải nguyên nhân.`
    : `Target: ${gaps.target.label}. Correlation, not cause.`;
  const head = vi ? "<tr><th>Khoảng trống</th><th>Bằng chứng</th></tr>" : "<tr><th>Gap</th><th>Evidence</th></tr>";
  const kindVi: Record<OpportunityGapKind, string> = { topic: "Chủ đề", length: "Độ dài", cadence: "Nhịp đăng", title: "Góc tiêu đề" };
  const body = gaps.rows
    .map((row) => `<tr><td>${esc(vi ? kindVi[row.kind] : row.kind)}</td><td>${esc(vi ? row.evidence.vi : row.evidence.en)}</td></tr>`)
    .join("");
  return `<details class="gaps" open><summary><h2>${heading}</h2></summary><p>${esc(lead)}</p><table>${head}${body}</table></details>`;
}

/** Combined compare page. English and Vietnamese. One channel does not use this page. */
export function renderCompareHtml(gaps: OpportunityGaps, lang: "en" | "vi" = "en"): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Unbox · Opportunity Gaps</title>
<style>
body{font:16px/1.45 system-ui,sans-serif;margin:24px;color:#1c1915;background:#f7f4ee}
table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ddd;padding:6px 10px;text-align:left;vertical-align:top}
.en,.vi{display:none}#lang-en:checked ~ .report .en,#lang-vi:checked ~ .report .vi{display:block}
</style>
</head>
<body>
<input type="radio" name="unbox-lang" id="lang-en"${lang === "en" ? " checked" : ""}>
<input type="radio" name="unbox-lang" id="lang-vi"${lang === "vi" ? " checked" : ""}>
<div class="lang-switch"><label for="lang-en">English</label><label for="lang-vi">Tiếng Việt</label></div>
<div class="report">
<div class="en" lang="en">${renderOpportunityGapsHtml(gaps, "en")}</div>
<div class="vi" lang="vi">${renderOpportunityGapsHtml(gaps, "vi")}</div>
</div>
</body>
</html>
`;
}
