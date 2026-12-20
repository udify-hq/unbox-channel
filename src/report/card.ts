import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { channelLabel } from "../channel-link.ts";
import { REPORT } from "../config.ts";
import type { Report } from "./build.ts";
import { printedLine } from "./wording.ts";

/**
 * The share card (PRD R8, spec: design/specs/2026-12-07-html-report.md, section 6): what the user learned and their
 * own angle, never a rating of the reference channel. `buildCard` takes only the fields allowed on the card, so the
 * renderers cannot show anything else. The card is drawn by Unbox from text; it holds no YouTube image.
 */

export const CARD_FOOTER = "Counts from public data · patterns, not causes · not a rating of any channel";
export const ANGLE_MAX = 120;

export interface Card {
  title: string;
  keep: string[];
  change: string[];
  angle?: string;
  footer: string;
  mark: string;
}

const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export function buildCard(r: Report, opts: { angle?: string; showName?: boolean } = {}): Card {
  // Keep lines on the card come only from the transcript breakdown (counts over videos read). Lines that rest on the
  // outperformer grouping ("more common among top videos") never go on the card.
  const keep = r.keep.filter((l) => !l.id.startsWith("trait:") && l.count).map((l) => `${printedLine(l.id, l.text, "en", r.teardown, l.note)} · ${l.count![0]} of ${l.count![1]}`);
  const change = r.change.filter((l) => l.count).map((l) => `${printedLine(l.id, l.text, "en", r.teardown, l.note)} · ${l.count![0]} of ${l.count![1]}`);
  const angle = opts.angle?.replace(/\s+/g, " ").trim();
  return {
    title: opts.showName ? `What I learned from ${channelLabel(r.channel)}` : "What I learned from a channel in my niche",
    keep: keep.slice(0, REPORT.maxLines),
    change: change.slice(0, REPORT.maxLines),
    ...(angle ? { angle: cut(angle, ANGLE_MAX) } : {}),
    footer: CARD_FOOTER,
    mark: "Made with Unbox",
  };
}

/** The text version, for pasting. */
export function cardText(c: Card): string {
  const out = [c.title, ""];
  out.push("What drives views:", ...(c.keep.length ? c.keep.map((k) => `- ${k}`) : ["- run a breakdown first"]), "");
  if (c.change.length) out.push("Channel playbook:", ...c.change.map((k) => `- ${k}`), "");
  if (c.angle) out.push(`My angle: ${c.angle}`, "");
  out.push(c.footer, c.mark);
  return out.join("\n") + "\n";
}

const W = 1200;
const H = 630;
const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);

/** Greedy word wrap with a fixed average glyph width (0.5 em), so the layout is the same on every machine. */
function wrap(s: string, size: number, width: number): string[] {
  const per = Math.max(8, Math.floor(width / (size * 0.5)));
  const lines: string[] = [];
  let cur = "";
  for (const w of s.split(" ")) {
    if (cur && (cur + " " + w).length > per) {
      lines.push(cur);
      cur = w;
    } else cur = cur ? `${cur} ${w}` : w;
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Height of the wrapped lines in one column, including the gap after each item. */
function columnBody(items: string[]): number {
  if (!items.length) return 30;
  let height = 0;
  for (const it of items) {
    const lines = wrap(it.replace(/ · (\d+) of (\d+)$/, "\u00a0·\u00a0$1\u00a0of\u00a0$2"), 22, 480).slice(0, 2);
    height += lines.length * 30 + 12;
  }
  return height;
}

export function renderCardSvg(c: Card): string {
  const F = "Inter, sans-serif";
  const ink = "#1c2433";
  const muted = "#5c6578";
  const keep = "#1b7a45";
  const hot = "#e8175d";
  const titleLines = wrap(c.title, 46, W - 120).slice(0, 2);
  const angleLines = c.angle ? wrap(`My angle: ${c.angle}`, 24, W - 120).slice(0, 2) : [];
  const cardH = 92 + Math.max(columnBody(c.keep), columnBody(c.change));
  const contentH = titleLines.length * 56 + 28 + cardH + (angleLines.length ? 28 + angleLines.length * 32 : 0);
  const y0 = Math.max(56, Math.round((H - 64 - contentH) / 2));
  const out: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`, `<rect width="${W}" height="${H}" fill="#f6f4ef"/>`];
  let y = y0 + 36;
  for (const l of titleLines) {
    out.push(`<text x="60" y="${y}" font-family="${F}" font-size="46" font-weight="600" fill="${ink}">${esc(l)}</text>`);
    y += 56;
  }
  const top = y + 20;
  const card = (x: number, stroke: string) => {
    out.push(`<rect x="${x}" y="${top}" width="528" height="${cardH}" rx="18" fill="#ffffff" stroke="${stroke}" stroke-width="2"/>`);
  };
  card(48, keep);
  card(624, hot);
  const col = (x: number, head: string, items: string[], empty: string) => {
    let yy = top + 48;
    out.push(`<text x="${x}" y="${yy}" font-family="${F}" font-size="28" font-weight="600" fill="${ink}">${esc(head)}</text>`);
    yy += 44;
    if (!items.length) out.push(`<text x="${x}" y="${yy}" font-family="${F}" font-size="22" fill="${muted}">${esc(empty)}</text>`);
    for (const it of items) {
      // Keep "· N of M" together on one line.
      for (const l of wrap(it.replace(/ · (\d+) of (\d+)$/, "\u00a0·\u00a0$1\u00a0of\u00a0$2"), 22, 480).slice(0, 2)) {
        out.push(`<text x="${x}" y="${yy}" font-family="${F}" font-size="22" fill="${ink}">${esc(l)}</text>`);
        yy += 30;
      }
      yy += 12;
    }
  };
  col(76, "What drives views", c.keep, "Run a breakdown first");
  col(652, "Channel playbook", c.change, "Nothing found yet");
  if (angleLines.length) {
    let ay = top + cardH + 44;
    for (const l of angleLines) {
      out.push(`<text x="60" y="${ay}" font-family="${F}" font-size="24" font-weight="600" fill="#8a5a12">${esc(l)}</text>`);
      ay += 32;
    }
  }
  out.push(`<text x="60" y="${H - 32}" font-family="${F}" font-size="18" fill="${muted}">${esc(c.footer)}</text>`);
  out.push(`<text x="${W - 60}" y="${H - 32}" text-anchor="end" font-family="${F}" font-size="18" fill="${muted}">${esc(c.mark)}</text>`);
  out.push("</svg>");
  return out.join("");
}

let ready: Promise<typeof import("@resvg/resvg-wasm")> | undefined;
const require = createRequire(import.meta.url);

/** PNG from the SVG, rendered on this machine with resvg and the bundled Inter font (SIL OFL, see NOTICE). */
export async function renderCardPng(svg: string): Promise<Uint8Array> {
  const mod = await (ready ??= (async () => {
    const m = await import("@resvg/resvg-wasm");
    await m.initWasm(readFileSync(require.resolve("@resvg/resvg-wasm/index_bg.wasm")));
    return m;
  })());
  const font = new Uint8Array(readFileSync(new URL("../../assets/fonts/Inter-SemiBold.ttf", import.meta.url)));
  const r = new mod.Resvg(svg, { font: { fontBuffers: [font], defaultFontFamily: "Inter", sansSerifFamily: "Inter" }, fitTo: { mode: "original" } });
  return r.render().asPng();
}
