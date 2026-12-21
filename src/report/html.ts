import { CHANNEL_TIER, INFLECTION, LENGTH, OUTPERFORMER, REPORT, THUMBNAILS, TOP_VS_REST, TOPICS, USUAL_LEVEL } from "../config.ts";
import { ratioShown } from "../stats.ts";
import { catchphraseMoreNote, catchphraseMoreNoteVi, type BreakdownResult } from "../signals/breakdown.ts";
import { EXTENSION_NO_IDEA, EXTENSION_NO_IDEA_VI, evidenceList, renderNextVideoIdeas, type NextVideoIdea, type NextVideoIdeas } from "../signals/next-video-ideas.ts";
import { allProductionPrompts, buildNextVideoBlueprint, type NextVideoBlueprint } from "../signals/next-video-blueprint.ts";
import { buildChannelBlueprint, channelBlueprintHasContent, type ChannelBlueprint } from "../signals/channel-blueprint.ts";
import { visualNoteVi } from "../signals/visual-style.ts";
import { channelLabel, channelPageUrl } from "../channel-link.ts";
import { channelDnaLines, shareIntents, shareSummary } from "../signals/channel-dna.ts";
import { inShort } from "../signals/in-short.ts";
import type { ScriptStructure } from "../signals/script-structure.ts";
import { renderWhatChangedHtml } from "../signals/snapshot-diff.ts";
import type { HookComparison, HookVideo } from "../signals/hook-comparison.ts";
import { viewerInsightView } from "../signals/viewer-insights.ts";
import { longFormCountLine, longFormCountLineVi, sourceReadLineVi, viewsDropNote, type ChannelTeardown, type VideoLine } from "../teardown.ts";
import { VERSION } from "../version.ts";
import { PAGE_SCRIPT } from "./page-script.ts";
import { watchUrl, type Figure, type Report, type ReportLine } from "./build.ts";
import { limitsVi } from "./limits-vi.ts";
import { fewVideoBulletsWithTopic, fewVideoMode, reportedTrait, rhythmVi, TEMPLATES_VI, topVersusVi, type FewVideoTopic } from "./headline.ts";
import { mineSection } from "./mine-html.ts";
import type { MineComparison } from "../signals/mine.ts";
import { markdownToHtml } from "./markdown-html.ts";
import { timelineSvg } from "./timeline-svg.ts";
import { unlockVi, withoutOrgLinks, type NotMeasuredCode } from "./unlock.ts";
import {
  cadenceBigVi,
  cadenceMissingVi,
  cadenceSmallVi,
  COL_VI,
  WEEKDAYS_VI,
  EMPTY_VI,
  esc,
  FOOTER_VI,
  lineText,
  printedLine,
  surfaceBadge,
  NEXT_VI,
  NOT_IN_THIS_VERSION_VI,
  ONE_CHANNEL_VI,
  partVi,
  reasonVi,
  traitContext,
  usualReasonVi,
  h3Phrase,
  lineLabel,
} from "./wording.ts";

/**
 * One self-contained HTML file: inline CSS and SVG, one inline script for the Channel DNA card,
 * and no external request. Both languages are in the file. CSS radios choose which one is visible
 * (spec: design/specs/2026-12-08-vietnamese-report.md). Lays out the Report; computes nothing.
 */

export { esc } from "./wording.ts";

export const FOOTER = "Counts from public data. Views ÷ usual level is an Unbox estimate · not YouTube data. Some labels may be tuned as we learn more. Patterns are correlations, not causes. No view or revenue prediction.";
const ESTIMATE = "Our estimate, not YouTube's numbers.";
const ESTIMATE_VI = "Ước tính của Unbox, không phải số của YouTube.";

const link = (href: string, text: string) => `<a href="${esc(href)}" rel="noopener noreferrer">${text}</a>`;
const channelAnchor = (channel: ChannelTeardown["channel"]) => {
  const label = esc(channelLabel(channel));
  const url = channelPageUrl(channel);
  return url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label}</a>` : label;
};

/** Same clock as src/teardown.ts, so a duration prints the same digits. */
const clock = (s: number) => {
  const r = Math.round(s);
  const h = Math.floor(r / 3600);
  const m = Math.floor((r % 3600) / 60);
  const sec = String(r % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
};

/** Same clock as the inflection Markdown, which stays minutes:seconds. */
const clockMinutes = (s: number) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, "0")}`;
const grouped = (n: number) => n.toLocaleString("en-US");
const about = (x: number) => Number(x.toPrecision(2)).toLocaleString("en-US");
const shorts = (n: number) => `${n} ${n === 1 ? "Short" : "Shorts"}`;

function dots([n, m]: [number, number], cls: string): string {
  const shown = Math.min(m, 20);
  const filled = Math.round((n / m) * shown);
  return `<span class="dots ${cls}" aria-hidden="true">${"●".repeat(filled)}<span class="off">${"●".repeat(shown - filled)}</span></span>`;
}

/** Titles, capped the way the English evidence list is capped, with the Vietnamese "and N more". */
function evidenceTitles(titles: string[]): string {
  const shown = titles.slice(0, REPORT.maxEvidence).map(esc).join("; ");
  const more = titles.length - REPORT.maxEvidence;
  return shown + (more > 0 ? ` và còn ${more} nữa` : "");
}

function noteVi(l: ReportLine, t: ChannelTeardown): string | undefined {
  if (!l.note) return undefined;
  if (l.id.startsWith("trait:")) {
    const id = l.id.slice("trait:".length);
    const trait = t.topVsRest.traits.find((x) => x.id === id);
    if (!trait) throw new Error(`no Vietnamese line for ${id}`);
    return `ở video đứng đầu, so với ${trait.rest[0]} trên ${trait.rest[1]} video còn lại · hay gặp hơn ở các video đứng đầu`;
  }
  if (l.note === "titles") return "tiêu đề";
  if (l.note === "thumbnails") return "thumbnail";
  if (l.note === "videos") return "video";
  throw new Error(`no Vietnamese note for ${l.id}`);
}

/** A breakdown line with no Vietnamese sentence gets a Vietnamese count, never the English sentence. A trait id still fails closed. */
function vietnameseWhenMissing(id: string, err: unknown, count: [number, number] | undefined): string {
  const breakdownLine = !id.startsWith("trait:") && id !== "frame" && id !== "thumb-family";
  if (breakdownLine && err instanceof Error && err.message.startsWith("no Vietnamese")) {
    return count ? `Có ở ${count[0]} trên ${count[1]} video đã đọc.` : "Đã thấy ở các video đã đọc.";
  }
  throw err;
}

/** A line's printed sentence and its note, in one language. The count is printed apart from it. */
function lineSentence(l: ReportLine, lang: "en" | "vi", t: ChannelTeardown): { text: string; note: string | undefined } {
  const vi = lang === "vi";
  let text = l.text;
  let note = l.note;
  if (vi) {
    try {
      text = lineText(l.id, l.text, t);
    } catch (err) {
      text = vietnameseWhenMissing(l.id, err, l.count);
    }
    if (l.note) {
      try {
        note = noteVi(l, t);
      } catch (err) {
        note = vietnameseWhenMissing(l.id, err, l.count);
      }
    }
  }
  if (l.count) {
    const [n, m] = l.count;
    text = text
      .replace(new RegExp(`\\s*\\(${n} of ${m}\\)`), "")
      .replace(new RegExp(`, in ${n} of the ${m} videos we read\\.?`), "")
      .replace(new RegExp(`, seen in ${n} of ${m}\\b[\\s\\S]*`), "")
      .trim();
  }
  return { text: printedLine(l.id, text, lang, t, l.note), note };
}

function line(l: ReportLine, cls: string, lang: "en" | "vi", t: ChannelTeardown, quotes: BreakdownResult["keep"][number]["quotes"] = []): string {
  const vi = lang === "vi";
  const { text, note } = lineSentence(l, lang, t);
  const count = l.count ? `${dots(l.count, cls)} <b>${l.count[0]} ${vi ? "trên" : "of"} ${l.count[1]}</b>${note ? ` <span class="note">${esc(note)}</span>` : ""}` : "";
  const mark = vi ? "video bứt phá" : "breakout (3× normal views)";
  const quoted = quotes.map((quote) => `<li>${esc(quote.text)} ${link(watchUrl(quote.videoId, quote.startSeconds), esc(`at ${clock(quote.startSeconds)}`))}</li>`).join("");
  const evidence =
    l.evidence
      .map((e) => `<li>${link(e.url, esc(e.title))}${e.ratio !== undefined ? ` · ${e.ratio.toFixed(1)}×${e.outperformer ? ` · ${mark}` : ""}` : ""}</li>`)
      .join("") + quoted + (l.more ? `<li>${vi ? "và còn" : "and"} ${l.more} ${vi ? "nữa" : "more"}</li>` : "");
  const tag = l.kind === "judgment" ? ` <span class="tag">${vi ? "nhận định" : "judgment"}</span>` : "";
  const surface = surfaceBadge(l.id, lang, l.note);
  const badge = surface ? `<span class="surface">${esc(surface)}</span>` : "";
  return `<details class="line" open><summary><span class="sum-body">${badge}<span class="text">${esc(text)}</span>${tag}<br>${count}</span></summary><ul class="evidence">${evidence}</ul></details>`;
}

function figure(f: Report["figures"][number], lang: "en" | "vi", r: Report): string {
  if ("notMeasured" in f) return "";
  const x = f as Figure;
  let big = x.big;
  let small = x.small;
  if (lang === "vi") {
    if (x.standIn === "uploads") small = "lần đăng một tháng";
    else if (x.standIn === "length") small = "độ dài thường gặp";
    else if (x.standIn === "top") small = `xem nhiều nhất: ${x.small.replace(/^most viewed: /, "")}`;
    else if (x.id === "cadence") {
      if (!x.cadence) throw new Error("no Vietnamese line for cadence");
      big = cadenceBigVi(x.big, x.cadence.gapDays);
      small = cadenceSmallVi(x.cadence);
    } else if (x.id === "usual-level") {
      const trend = r.teardown.inflection.found ? `, tăng quanh lần đăng ${r.teardown.inflection.position}` : "";
      small = `lượt xem thường của ${REPORT.usualLevelNewest} video mới nhất đã đo${trend}`;
    } else if (x.id === "highest-ratio") {
      const top = r.teardown.usualLevel.videos[0];
      if (!top) throw new Error("no Vietnamese line for highest-ratio");
      const mark = top.outperformer ? " · video bứt phá" : "";
      small = `tỷ lệ cao nhất: ${top.title}${mark}`;
    } else if (x.id === "transcripts-read") {
      if (!x.transcripts) throw new Error("no Vietnamese line for transcripts-read");
      big = `${x.transcripts.read} trên ${x.transcripts.of}`;
      small = "bản chép lời đã đọc cho phần phân tích";
    } else {
      const _never: never = x.id;
      return _never;
    }
  }
  return `<div class="fig${x.id === "highest-ratio" && !x.standIn ? " hot" : ""}"><div class="big">${esc(big)}</div><div class="small">${esc(small)}</div></div>`;
}

function column(title: string, sub: string, cls: string, body: string, id: string): string {
  const aside = sub ? `<p class="col-sub">${esc(sub)}</p>` : "";
  return `<details class="col ${cls}" id="${id}" open><summary><h2>${title}</h2></summary>${aside}${body}</details>`;
}

/** Links only to the sections the page shows. */
function jumpBar(lang: "en" | "vi", shown: { id: string; title: string }[]): string {
  if (shown.length < 2) return "";
  const label = lang === "vi" ? "Chuyển tới phần" : "Jump to section";
  return `<nav class="jump" aria-label="${label}">${shown.map((col) => `<a href="#${col.id}-${lang}">${esc(col.title)}</a>`).join("")}</nav>`;
}

function cardGrid(body: string): string {
  return `<div class="col-cards">${body}</div>`;
}

function headlineVi(r: Report): string {
  const t = r.teardown;
  switch (r.headline.template) {
    case "H2": {
      const inf = t.inflection;
      const where = `video thứ ${inf.position} trong ${inf.of} video dài có đủ số liệu${inf.date ? ` (${inf.date})` : ""}`;
      return TEMPLATES_VI.H2(inf.rise!.toFixed(1), where);
    }
    case "H3": {
      const x = reportedTrait(t);
      if (!x) throw new Error("no Vietnamese line for H3");
      return TEMPLATES_VI.H3(x.top[0], x.top[1], h3Phrase(x.id, traitContext(t, x.id)), x.rest[0], x.rest[1]);
    }
    case "H5": {
      const frame = r.change.find((l) => l.id === "frame");
      const pattern = frame ? frame.text.slice('Title frame "'.length, -1) : (t.titleForms.frames[0]?.pattern ?? "");
      const n = frame?.count?.[0] ?? t.titleForms.frames[0]?.titles.length ?? 0;
      const m = frame?.count?.[1] ?? t.titleForms.titles;
      return TEMPLATES_VI.H5(n, m, pattern);
    }
    case "H6":
      return TEMPLATES_VI.H6(t.videos, t.usualLevel.outperformer.count);
    case "H7":
      return TEMPLATES_VI.H7(r.headline.few !== undefined);
    case "H8": {
      const facts = r.headline.few;
      if (!facts) throw new Error("no Vietnamese line for H8");
      const bits: string[] = [];
      if (facts.gapDays !== undefined) bits.push(rhythmVi(facts));
      if (facts.top) bits.push(topVersusVi(facts.top, false));
      return bits.join(" ");
    }
    case "H1":
    case "H4":
      throw new Error(`no Vietnamese line for ${r.headline.template}`);
    default: {
      const _never: never = r.headline.template;
      return _never;
    }
  }
}

/** Keep a wide table scrolling inside its own box, so a phone page does not grow sideways. */
const wrapTable = (table: string) => `<div class="table-wrap">${table}</div>`;

const DATA_ROWS_SHOWN = 5;

/** The first rows stay in view; the whole table is one click away (spec 2026-12-21-report-one-fact-once, item 6). */
function dataBlock(r: Report, lang: "en" | "vi"): string {
  const vi = lang === "vi";
  const total = r.timeline.points.length;
  if (total === 0) return "";
  const top = `<div class="data-top"><p class="small">${total > DATA_ROWS_SHOWN ? (vi ? `${DATA_ROWS_SHOWN} video nhiều lượt xem nhất` : `${DATA_ROWS_SHOWN} most viewed videos`) : vi ? "Số liệu" : "Data"}</p>${dataTable(r, lang, DATA_ROWS_SHOWN)}</div>`;
  if (total <= DATA_ROWS_SHOWN) return top;
  return `${top}<details class="data"><summary class="small">${vi ? `Xem cả ${total} video` : `Show all ${total} videos`}</summary>${dataTable(r, lang)}</details>`;
}

function dataTable(r: Report, lang: "en" | "vi", limit?: number): string {
  const vi = lang === "vi";
  const head = vi
    ? "<tr><th>#</th><th>Tiêu đề</th><th>Lượt xem</th><th>Lượt xem thường</th><th>Tỷ lệ</th><th>Ngày</th></tr>"
    : "<tr><th>#</th><th>Title</th><th>Views</th><th>Normal views</th><th>Ratio</th><th>Date</th></tr>";
  const none = vi ? "không có tỷ lệ" : "no ratio";
  const na = vi ? "không có" : "n/a";
  const mark = vi ? "video bứt phá" : "breakout";
  // The short table shows the most viewed videos; the full one keeps upload order.
  const points = limit === undefined ? r.timeline.points : [...r.timeline.points].sort((a, b) => b.views - a.views || a.order - b.order).slice(0, limit);
  const rows = points
    .map(
      (p) =>
        `<tr><td>${p.order}</td><td>${esc(p.title)}</td><td>${grouped(p.views)}</td><td>${p.usualLevel !== undefined ? grouped(Math.round(p.usualLevel)) : none}</td><td>${p.ratio !== undefined ? `${p.ratio.toFixed(1)}×${p.outperformer ? ` ${mark}` : ""}` : ""}</td><td>${p.date ?? na}${r.teardown.usualLevel.videos.find((video) => video.id === p.id)?.earlyViews ? (vi ? " · view sớm" : " · early views") : ""}</td></tr>`,
    )
    .join("");
  return wrapTable(`<table><thead>${head}</thead><tbody>${rows}</tbody></table>`);
}

function videoRows(rows: VideoLine[]): string {
  return rows
    .map(
      (v) =>
        `<tr><td>${esc(v.title)}</td><td>${v.views !== undefined ? grouped(v.views) : "không có"}</td><td>${v.durationSeconds !== undefined ? clock(v.durationSeconds) : "không có"}</td><td>${v.publishedAt?.slice(0, 10) ?? "không có"}</td></tr>`,
    )
    .join("");
}

const videoHead = "<tr><th>Tiêu đề</th><th>Lượt xem</th><th>Thời lượng</th><th>Ngày</th></tr>";

function visualSentences(markdown: string | undefined, breakdown: BreakdownResult | undefined): string[] {
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const line of [...(breakdown?.notMeasured ?? []), ...(markdown ?? "").split("\n")]) {
    if (seen.has(line)) continue;
    if (!line.startsWith("Not measured: visual style.") && !line.startsWith("Preview images were not available")) continue;
    seen.add(line);
    lines.push(line);
  }
  return lines;
}

function visualNotes(lang: "en" | "vi", markdown: string | undefined, breakdown: BreakdownResult | undefined): string {
  return visualSentences(markdown, breakdown)
    .filter((line) => lang === "vi" || !(markdown ?? "").includes(line))
    .map((line) => `<p>${esc(lang === "vi" ? visualNoteVi(line) : line)}</p>`)
    .join("");
}

/** Vietnamese for the fixed per-video lines. Counts already in the English line stay as they are. */
function videoNoteVi(text: string): string {
  if (text === "Not measured: no transcript for the first 30 seconds.") return "Chưa đo được: không có bản chép lời cho 30 giây đầu";
  if (text === "Not measured: no topic word in the title.") return "Chưa đo được: tiêu đề không có từ chủ đề";
  if (text === "Not measured: thumbnail not read.") return "Chưa đo được: chưa đọc thumbnail";
  const words = /^(\d+) (word|words)(?:, (.*))?$/.exec(text);
  if (words) {
    const bits = [`${words[1]} từ`];
    const rest = words[3] ?? "";
    if (rest.includes("a question")) bits.push("câu hỏi");
    if (rest.includes("contains a number")) bits.push("có số");
    return bits.join(", ");
  }
  const hook = /^first 30 seconds: (\d+) (word|words)$/.exec(text);
  if (hook) return `30 giây đầu: ${hook[1]} từ`;
  const thumb = /^brightness ([^,]+), contrast (.+)$/.exec(text);
  if (thumb) return `độ sáng ${thumb[1]}, độ tương phản ${thumb[2]}`;
  return text;
}

function evidenceVi(t: ChannelTeardown, markdown?: string, breakdown?: BreakdownResult): string {
  const titleOf = new Map(t.longVideos.map((v) => [v.id, v.title] as const));
  const med = t.medianDurationSeconds !== undefined ? clock(t.medianDurationSeconds) : "chưa đo được";
  const drop = viewsDropNote(t);
  const out = [
    `<h3>Mổ xẻ kênh: ${channelAnchor(t.channel)}</h3>`,
    ...(t.confidence ? [`<p>${esc(t.confidence.vi)}</p>`] : []),
    ...(t.videoNotes?.length ? [`<h3>Từng video</h3><ul>${t.videoNotes.map((note) => `<li>${esc(note.title)}: ${esc(videoNoteVi(note.titleStructure))}. ${esc(videoNoteVi(note.hook))}. ${esc(videoNoteVi(note.topic))}. ${esc(videoNoteVi(note.thumbnail))}.</li>`).join("")}</ul>`] : []),
    fewVideoMode(t) && t.excluded.shorts > 0
      ? `<p>${esc(sourceReadLineVi(t.source))} ${esc(longFormCountLineVi(t.videos, t.excluded.shorts))}.</p>`
      : `<p>${esc(sourceReadLineVi(t.source))} Số video dài: ${t.videos} (để ngoài: ${shorts(t.excluded.shorts)}).</p>`,
    `<p>Thời lượng đứng giữa: ${med}.</p>`,
    `<h3>Nhiều lượt xem nhất</h3>${wrapTable(`<table><thead>${videoHead}</thead><tbody>${videoRows(t.mostViewed)}</tbody></table>`)}`,
    `<h3>Mới nhất</h3>${wrapTable(`<table><thead>${videoHead}</thead><tbody>${videoRows(t.newest)}</tbody></table>`)}`,
    ...(drop ? [`<p>${esc(drop.vi)}</p>`] : []),
    usualVi(t),
    titleFormsVi(t, titleOf),
    topicsVi(t),
    inflectionVi(t),
    lengthVi(t),
    cadenceBlockVi(t),
    thumbsVi(t, titleOf),
    topVsRestVi(t, titleOf),
  ];
  if (t.limits.length) out.push(`<h3>Giới hạn</h3><ul>${limitsVi(t).map((n) => `<li>${esc(n)}</li>`).join("")}</ul>`);
  const preview = visualNotes("vi", markdown, breakdown);
  if (preview) out.push(preview);
  out.push(`<p>Số đếm lấy từ dữ liệu công khai. ${ESTIMATE_VI}</p>`);
  return out.join("");
}

function usualLeadVi(t: ChannelTeardown): string {
  if (t.tier === "early") return "Lượt xem thường: lượt xem đứng giữa của các video dài khác.";
  if (t.tier === "small") return `Lượt xem thường: lượt xem đứng giữa của tối đa ${CHANNEL_TIER.smallWindow} video trước và ${CHANNEL_TIER.smallWindow} video sau, hoặc của các video khác khi video nằm gần đầu hoặc cuối.`;
  return `Lượt xem thường: lượt xem đứng giữa của tối đa ${USUAL_LEVEL.window} video trước và ${USUAL_LEVEL.window} video sau, theo thứ tự đăng.`;
}

function usualVi(t: ChannelTeardown): string {
  if (t.tier === "ultra") return "";
  const u = t.usualLevel;
  const head = "<h3>Lượt xem so với mức thường ngày của kênh</h3>";
  if (!u.measured) return `${head}<p>${ESTIMATE_VI} Chưa đo được: ${esc(usualReasonVi(t))}.</p>`;
  const tail = u.outperformer.count ? " (video bứt phá)" : "";
  const rows = u.videos
    .slice(0, t.top)
    .map(
      (v) =>
        `<tr><td>${esc(v.title)}</td><td>${grouped(v.views)}</td><td>${grouped(Math.round(v.usualLevel))}</td><td>${ratioShown(v.ratio).toFixed(1)}×</td><td>${v.outperformer ? "video bứt phá" : ""}</td><td>${v.publishedAt?.slice(0, 10) ?? "không có"}${v.earlyViews ? " · view sớm" : ""}</td></tr>`,
    )
    .join("");
  return `${head}<p>${ESTIMATE_VI} ${usualLeadVi(t)} Đo được ${u.measuredCount} trên ${t.videos} video dài.</p><p>${u.outperformer.count} trên ${u.measuredCount} video đã đo đạt từ ${OUTPERFORMER.ratio.toFixed(1)}× trở lên${tail}.</p>${wrapTable(`<table><thead><tr><th>Tiêu đề</th><th>Lượt xem</th><th>Lượt xem thường</th><th>Tỷ lệ</th><th>Nhãn</th><th>Ngày</th></tr></thead><tbody>${rows}</tbody></table>`)}`;
}

function titleFormsVi(t: ChannelTeardown, titleOf: Map<string, string>): string {
  const f = t.titleForms;
  const head = "<h3>Dạng tiêu đề</h3>";
  if (!f.measured) {
    const reason = f.notMeasured === "No long-form videos" ? "Không có video dài" : (f.notMeasured ?? "").replace(/\.$/, "");
    return `${head}<p>Chưa đo được: ${esc(reason)}.</p>`;
  }
  const out = [`${head}<p>Đo trên ${f.titles} tiêu đề của video dài.</p>`];
  if (f.notMeasured) {
    const reason = f.notMeasured === "Titles are not in English (language-dependent traits not measured)" ? "Tiêu đề không phải tiếng Anh (các dạng phụ thuộc ngôn ngữ chưa được đo)" : "một phần dạng tiêu đề chưa đo được";
    out.push(`<p>${esc(reason)}: chỉ đo số từ, chữ số, ngoặc và dấu ngăn cách.</p>`);
  }
  if (f.traits.length) {
    const rows = f.traits.map((x) => `<tr><td>${esc(lineLabel(x.id))}</td><td>${x.seen} trên ${f.titles}</td></tr>`).join("");
    out.push(wrapTable(`<table><thead><tr><th>Dạng</th><th>Thấy ở</th></tr></thead><tbody>${rows}</tbody></table>`));
  } else out.push("<p>Chưa thấy mẫu rõ.</p>");
  if (!f.frames.length) out.push(`<p>Không có khung tiêu đề lặp (${f.titles} tiêu đề).</p>`);
  else {
    const items = f.frames
      .map((fr) => `<li>&quot;${esc(fr.pattern)}&quot;: ${fr.titles.length} trên ${f.titles} tiêu đề. Bằng chứng: ${evidenceTitles(fr.titles.map((id) => titleOf.get(id) ?? id))}</li>`)
      .join("");
    out.push(`<p>Khung tiêu đề lặp:</p><ul>${items}</ul>`);
  }
  return out.join("");
}

function topicsVi(t: ChannelTeardown): string {
  const r = t.topics;
  const head = "<h3>Nhóm chủ đề</h3>";
  if (!r.measured) return `${head}<p>Chưa đo được: ${t.videos} video dài, cần ${TOPICS.minLongForm}.</p>`;
  if (!r.groups.length) return `${head}<p>Chưa thấy nhóm rõ: không từ khóa nào có trong ${TOPICS.minVideos} video trở lên.</p>`;
  const inGroups = t.videos - r.other;
  const rows = r.groups
    .map((g) => {
      const views = g.medianViews !== undefined ? grouped(Math.round(g.medianViews)) : "không có";
      const ratio = g.medianRatio !== undefined ? `${ratioShown(g.medianRatio).toFixed(1)}×` : `không có (${g.withRatio} video có tỷ lệ)`;
      const outs = g.outperformers !== undefined ? `${g.outperformers} trên ${g.withRatio}` : "không có";
      return `<tr><td>${esc(g.keywords.join(" · "))}</td><td>${g.videos.length}</td><td>${views}</td><td>${ratio}</td><td>${outs}</td></tr>`;
    })
    .join("");
  return `${head}<p>Nhóm theo từ khóa chung trong tiêu đề. ${t.videos} video dài: ${inGroups} video trong ${r.groups.length} nhóm, ${r.other} video còn lại.</p><p>Tỷ lệ đứng giữa: ${ESTIMATE_VI}</p>${wrapTable(`<table><thead><tr><th>Nhóm (từ khóa)</th><th>Video</th><th>Lượt xem đứng giữa</th><th>Tỷ lệ đứng giữa</th><th>video bứt phá</th></tr></thead><tbody>${rows}</tbody></table>`)}`;
}

function inflectionVi(t: ChannelTeardown): string {
  const r = t.inflection;
  const head = "<h3>Điểm bứt lên</h3>";
  if (r.notMeasured) return `${head}<p>Chưa đo được: không có mốc thời gian tham chiếu, nên không rõ video đã bao nhiêu ngày.</p>`;
  if (!r.found) {
    const reason = r.of < INFLECTION.minEligible ? `${r.of} video đủ điều kiện, cần ${INFLECTION.minEligible}.` : `mức thường ngày không tăng ${INFLECTION.minRise}× và giữ trong ${INFLECTION.heldFor} video (${r.of} video đủ điều kiện).`;
    return `${head}<p>Chưa thấy điểm chuyển rõ: ${reason}</p>`;
  }
  const where = `video thứ ${r.position} trong ${r.of} video dài có đủ số liệu${r.date ? ` (${r.date})` : r.dateBetween ? ` (giữa ${r.dateBetween[0]} và ${r.dateBetween[1]})` : ""}`;
  const out = [`${head}<p>${ESTIMATE_VI} Lượt xem thường tăng khoảng ${r.rise!.toFixed(1)}× quanh ${where} và giữ ở mức đó: khoảng ${about(r.before!)} lượt xem trước đó, khoảng ${about(r.after!)} sau đó.</p>`];
  if (r.otherRises.length) out.push(`<p>${r.otherRises.length} lần tăng khác cũng đạt quy tắc (lần đăng ${r.otherRises.join(", ")}).</p>`);
  const s = r.sides!;
  const changes = r.changes
    .map((c) => `<li>${esc(lineLabel(c.id, traitContext(t, c.id)))}: trước ${c.before[0]} trên ${c.before[1]}, sau ${c.after[0]} trên ${c.after[1]}${c.judgment ? " · nhận định" : ""}</li>`)
    .join("");
  const lenOf = (x: number | undefined) => (x === undefined ? "không có" : clockMinutes(x));
  const p = Math.round(INFLECTION.datedShareForCadence * 100);
  const gapOf = (x: number | undefined) => (x === undefined ? `không có (chưa tới ${p}% video bên đó có ngày)` : `${Math.round(x)} ngày`);
  out.push(`<p>Quanh điểm này (${s.beforeVideos} video trước, ${s.afterVideos} video sau; thấy quanh điểm này, chưa kiểm định; tương quan, không phải nguyên nhân):</p><ul>${changes}<li>Thời lượng đứng giữa: trước ${lenOf(s.lengthSeconds[0])}, sau ${lenOf(s.lengthSeconds[1])}</li><li>Khoảng cách giữa các lần đăng: trước ${gapOf(s.gapDays[0])}, sau ${gapOf(s.gapDays[1])}</li></ul>`);
  return out.join("");
}

function lengthVi(t: ChannelTeardown): string {
  const l = t.length;
  const head = "<h3>Thời lượng</h3>";
  if (!l.distribution) return `${head}<p>Chưa đo được: không video dài nào có thời lượng đã biết.</p>`;
  const d = l.distribution;
  const out = [`${head}<p>${l.videos} video dài. Ngắn nhất ${clock(d.shortest)}. Phần lớn nằm giữa ${clock(d.q25)} và ${clock(d.q75)}. Thời lượng đứng giữa ${clock(d.median)}. Dài nhất ${clock(d.longest)}.</p>`];
  if (l.notMeasured) {
    out.push(`<p>Chưa đo được: ${l.videos} video dài có thời lượng đã biết, cần ${LENGTH.minVideos} để chia giai đoạn và so video đứng đầu với phần còn lại.</p>`);
    return out.join("");
  }
  const heading = l.periodKind === "quarters" ? "Thời lượng đứng giữa theo từng quý" : "Thời lượng đứng giữa theo từng nhóm 10 video, theo thứ tự đăng (phần lớn video không có ngày nếu không có API key)";
  let start = 1;
  const rows = l.periods
    .map((p) => {
      const end = start + p.videos - 1;
      const label = l.periodKind === "quarters" ? p.label : `video ${start}–${end}${start === 1 ? " (cũ nhất)" : ""}`;
      start = end + 1;
      return `<tr><td>${esc(label)}</td><td>${p.videos}</td><td>${p.medianSeconds !== undefined ? clock(p.medianSeconds) : "không có"}</td></tr>`;
    })
    .join("");
  out.push(`<p>${heading}</p>${wrapTable(`<table><thead><tr><th>Giai đoạn</th><th>Video</th><th>Thời lượng đứng giữa</th></tr></thead><tbody>${rows}</tbody></table>`)}`);
  const tv = l.topVsRest;
  if (tv && tv.top && tv.rest) out.push(`<p>Thời lượng đứng giữa của các video đứng đầu (${tv.top}, video bứt phá): ${clock(tv.topMedianSeconds!)}; của các video còn lại (${tv.rest}): ${clock(tv.restMedianSeconds!)}.</p>`);
  return out.join("");
}

function thumbsVi(t: ChannelTeardown, titleOf: Map<string, string>): string {
  const p = t.thumbnails;
  const head = "<h3>Thumbnail</h3>";
  if (!p.measured) return `${head}<p>Chưa đo được: đọc được ${p.read} thumbnail, cần ${THUMBNAILS.minMeasured}.</p>`;
  const largest = p.families[0];
  const fam = largest ? `${largest.videos.length} trên ${p.read} thumbnail` : "không có";
  const out = [`${head}<p>Thumbnail đã đo: ${p.read} trên ${p.of}. Nhóm lớn nhất: ${fam}. Chữ lớn (ước tính): ${p.largeText} trên ${p.read}.</p>`];
  if (p.families.length) {
    const items = p.families
      .map((f) => `<li>Nhóm ${esc(f.id)} (cùng bố cục, perceptual hash): ${f.videos.length} trên ${p.read}. Bằng chứng: ${evidenceTitles(f.videos.map((id) => titleOf.get(id) ?? id))}</li>`)
      .join("");
    out.push(`<ul>${items}</ul>`);
  }
  if (!p.labelled) out.push("<p>Chưa gắn nhãn cho thumbnail.</p>");
  out.push(`<p>${p.traits.length} số đo thumbnail được so giữa video đứng đầu và phần còn lại.</p>`);
  return out.join("");
}

function topVsRestVi(t: ChannelTeardown, titleOf: Map<string, string>): string {
  const r = t.topVsRest;
  const head = "<h3>Video đứng đầu so với phần còn lại</h3>";
  if (!r.measured) {
    const reason = (r.notMeasured ?? "").includes("top videos and")
      ? `${r.top} video đứng đầu và ${r.rest} video còn lại, cần ${t.tier === "small" ? CHANNEL_TIER.smallMinTop : TOP_VS_REST.minTop} và ${t.tier === "small" ? CHANNEL_TIER.smallMinRest : TOP_VS_REST.minRest}.`
      : `${usualReasonVi(t)}.`;
    return `${head}<p>Chưa đo được: ${esc(reason)}</p>`;
  }
  const reported = r.traits.filter((x) => x.reported);
  const items = reported
    .map((tr) => {
      const label = lineLabel(tr.id, traitContext(t, tr.id));
      const evidence = tr.evidence.map((id) => titleOf.get(id) ?? id).map(esc).join("; ");
      return `<li>${esc(label)}: ${tr.top[0]} trên ${tr.top[1]} video đứng đầu, so với ${tr.rest[0]} trên ${tr.rest[1]} video còn lại · hay gặp hơn ở các video đứng đầu${tr.judgment ? " · nhận định" : ""}<br>Bằng chứng: ${evidence}</li>`;
    })
    .join("");
  const summary = reported.length
    ? `${r.tried} dạng đã thử, ${reported.length} dạng hay gặp hơn ở các video đứng đầu (đã chỉnh theo ${r.tried} lần thử, ${grouped(r.shuffles)} lần xáo).`
    : `Không dạng nào hay gặp hơn rõ ở các video đứng đầu (${r.tried} dạng đã thử).`;
  const quiet = r.noRatio ? `<p>${r.noRatio} video không có tỷ lệ và không được so.</p>` : "";
  return `${head}<p>Video đứng đầu: video bứt phá. Tương quan, không phải nguyên nhân. ${ESTIMATE_VI}</p><ul>${items}</ul><p>${summary}</p>${quiet}`;
}

/** A known line keeps its Vietnamese lead and its count. A line with no sentence keeps a Vietnamese count. */
function leadPhraseVi(line: ReportLine, t: ChannelTeardown, prefix: string, ofWord: string): string {
  try {
    const phrase = lineText(line.id, line.text, t);
    return `${prefix}${phrase}, ${line.count![0]}${ofWord}${line.count![1]}.`;
  } catch (err) {
    return vietnameseWhenMissing(line.id, err, line.count);
  }
}

function leadVi(r: Report): string[] {
  const out: string[] = [];
  const cad = r.figures.find((f) => f.id === "cadence" && !("notMeasured" in f) && !f.standIn);
  if (cad && !("notMeasured" in cad) && cad.cadence && r.teardown.firstUpload) {
    const [year, month] = r.teardown.firstUpload.slice(0, 7).split("-");
    const since = `${Number(month)}/${year}`;
    out.push(cad.big === "Daily" ? `Đăng gần như mỗi ngày (từ ${since}).` : `Đăng ${cadenceBigVi(cad.big, cad.cadence.gapDays)} (từ ${since}).`);
  }
  const keep = r.keep[0];
  if (keep?.count) out.push(leadPhraseVi(keep, r.teardown, keep.id === "title-you" ? "" : "Hay gặp hơn ở các video đứng đầu: ", " trên "));
  const change = r.change[0];
  if (change?.count) out.push(leadPhraseVi(change, r.teardown, "Điều làm kênh của bạn trông giống kênh này: ", " trên "));
  return out;
}

function cadenceBlockVi(t: ChannelTeardown): string {
  const c = t.cadence;
  const out = ["<h3>Nhịp đăng</h3>", "<p>Đếm từ ngày đăng công khai. Tương quan, không phải nguyên nhân.</p>"];
  if (c.firstUpload) out.push(`<p>Lần đăng đầu: ${esc(c.firstUpload.date)}, &quot;${esc(c.firstUpload.title)}&quot;.</p>`);
  else out.push("<p>Chưa đo được lần đăng đầu.</p>");
  if (c.olderLeftOut.shorts || c.olderLeftOut.unknownLength) out.push(`<p>Để ngoài, cũ hơn lần đăng đầu: ${c.olderLeftOut.shorts} video ngắn và ${c.olderLeftOut.unknownLength} video chưa rõ thời lượng.</p>`);
  if (c.channelAgeDays !== undefined && c.firstUpload) {
    const first = Date.parse(`${c.firstUpload.date}T00:00:00.000Z`);
    const snapshot = new Date(Math.round(first + c.channelAgeDays * 86_400_000)).toISOString().slice(0, 10);
    out.push(`<p>Tuổi kênh: ${Math.round(c.channelAgeDays)} ngày, từ ${esc(c.firstUpload.date)} đến ${snapshot}.</p>`);
  }
  if (!c.measured || c.medianGapDays === undefined || c.gaps === undefined || c.spanDays === undefined) {
    out.push(`<p>Chưa đo được. ${esc(cadenceMissingVi(t))}.</p>`);
    return out.join("");
  }
  const rate = c.videosPerMonth !== undefined ? `${ratioShown(c.videosPerMonth).toFixed(1)} lần đăng một tháng` : `${c.dated} video có ngày`;
  const counted = c.inSpan ?? c.dated;
  const datedPart = counted > c.dated ? ` (${c.dated} video có ngày chính xác)` : "";
  out.push(`<p>${rate}, ${counted} video dài${datedPart} trên ${ratioShown(c.spanDays).toFixed(1)} ngày, trong ${c.longForm} video dài.</p>`);
  const gap = Math.round(c.medianGapDays);
  out.push(`<p>Khoảng cách đứng giữa: ${gap} ngày, trên ${c.gaps} khoảng cách.</p>`);
  for (const day of c.weekdays ?? []) out.push(`<p>${WEEKDAYS_VI[day.day]}: ${day.seen} trên ${day.of} video.</p>`);
  if (c.quarters?.length) {
    const rows = c.quarters
      .map((quarter) => {
        const quiet = quarter.dated < LENGTH.minPerPeriod;
        const quarterRate = quiet ? "" : quarter.videosPerMonth !== undefined ? ratioShown(quarter.videosPerMonth).toFixed(1) : `${quarter.dated} video trên ${ratioShown(quarter.spanDays ?? 0).toFixed(1)} ngày`;
        const quarterGap = quiet || quarter.medianGapDays === undefined ? "" : String(Math.round(quarter.medianGapDays));
        const days = quiet ? "" : (quarter.weekdays ?? []).map((day) => `${WEEKDAYS_VI[day.day]} ${day.seen} trên ${day.of}`).join(", ");
        return `<tr><td>${esc(quarter.label)}</td><td>${quarter.dated}</td><td>${quarterRate}</td><td>${quarterGap}</td><td>${days}</td></tr>`;
      })
      .join("");
    out.push(wrapTable(`<table><thead><tr><th>Quý</th><th>Video có ngày</th><th>Lần đăng một tháng</th><th>Khoảng cách</th><th>Thứ</th></tr></thead><tbody>${rows}</tbody></table>`));
  }
  return out.join("");
}

function nextVi(text: string, r: Report): string {
  const known = NEXT_VI[text];
  if (known) return known;
  const hit = r.notMeasured.find((x) => x.unlock === text);
  if (hit) return unlockVi(hit.code, r.teardown);
  throw new Error(`no Vietnamese line for ${text}`);
}

/** Evidence starts closed: the page above already says each fact once (spec 2026-12-21-report-one-fact-once, item 7). */
function evidenceBlock(title: string, body: string): string {
  return `<details class="evidence-block"><summary><h2>${title}</h2></summary>${body}</details>`;
}

function viewerInsightsBlock(t: ChannelTeardown, lang: "en" | "vi"): string {
  const view = viewerInsightView(t.viewerInsights, lang);
  const groups = view.groups
    .map((group) => {
      const items = group.items
        .map((item) => {
          const excerpts = item.excerpts.length ? `<ul>${item.excerpts.map((excerpt) => `<li>${esc(excerpt)}</li>`).join("")}</ul>` : "";
          return `<li>${esc(item.line)}${excerpts}</li>`;
        })
        .join("");
      return `<h3>${esc(group.heading)}</h3><ul>${items}</ul>`;
    })
    .join("");
  const quiet = view.quiet ? `<p>${esc(view.quiet)}</p>` : "";
  return `<details class="section" open><summary><h2>${esc(view.heading)}</h2></summary><p>${esc(view.intro)}</p>${quiet}${groups}</details>`;
}

/** The page above already shows In short, Channel DNA and Viewer insights, so Evidence keeps one copy of each. */
function evidenceMarkdown(markdown: string): string {
  return ["In short", "Channel DNA"].reduce((text, heading) => withoutSection(text, heading), withoutViewerInsights(markdown));
}

function withoutSection(markdown: string, heading: string): string {
  const marker = `\n## ${heading}\n`;
  const start = markdown.indexOf(marker);
  if (start < 0) return markdown;
  const next = markdown.indexOf("\n## ", start + marker.length);
  return markdown.slice(0, start) + (next >= 0 ? markdown.slice(next) : "\n");
}

function withoutViewerInsights(markdown: string): string {
  const marker = "\n## Viewer insights\n";
  const start = markdown.indexOf(marker);
  if (start < 0) return markdown;
  const after = start + marker.length;
  const nextHeading = markdown.indexOf("\n## ", after);
  const counts = markdown.indexOf("\nCounts from public data", after);
  const end = nextHeading >= 0 ? nextHeading : counts >= 0 ? counts : markdown.length;
  return markdown.slice(0, start) + markdown.slice(end);
}

/**
 * Ideas for one HTML render. They sit beside `markdown` and `lang` and are not stored on the report,
 * so the saved report JSON does not gain a field. `breakdown` resolves the stand-apart text
 * `renderNextVideoIdeas` already prints.
 */
export interface NextVideoIdeasRender {
  ideas: NextVideoIdeas;
  breakdown: BreakdownResult;
}

/** The Markdown section, without the heading, the idea id, or the Kind line. */
function nextVideoIdeasBody(input: NextVideoIdeasRender): string {
  return renderNextVideoIdeas(input.ideas, input.breakdown)
    .split("\n")
    .filter((line) => line !== "## Next video ideas" && !/^### (?:Topic|Title angle|Hook|Keep)$/.test(line))
    .join("\n")
    .trim();
}

type Surface = "cli" | "extension";

function surfaceOf(opts: { surface?: Surface; orgLinks?: boolean }): Surface {
  if (opts.surface) return opts.surface;
  return opts.orgLinks === false ? "extension" : "cli";
}

const KEEP_FLAG_VI: Record<string, string> = {
  "Main question early": "Câu hỏi chính xuất hiện sớm",
  "Late turn": "Bước ngoặt muộn",
};

function ideaLineVi(line: string, idea: NextVideoIdea, breakdown: BreakdownResult, teardown: ChannelTeardown): string {
  const question = /^A next video can answer a viewer question about (.+) \((\d+) comments\)\.$/.exec(line);
  if (question) return `Video tiếp theo có thể trả lời câu hỏi của người xem về ${question[1]} (${question[2]} bình luận).`;
  if (line === "A next video can stay with the topic words already in these titles, and use a new example.") {
    return "Video tiếp theo có thể giữ các từ chủ đề đã có trong các tiêu đề này, và dùng một ví dụ mới.";
  }
  if (line === "A next title can keep a similar word count, and ask a question or add a number only when that fits the video.") {
    return "Tiêu đề tiếp theo có thể giữ số từ tương tự, và chỉ hỏi hoặc thêm một số khi điều đó hợp với video.";
  }
  if (line === "A next opening can say the point in the first 30 seconds, in the channel's own words.") {
    return "Mở đầu tiếp theo có thể nói ý chính trong 30 giây đầu, bằng lời của chính kênh.";
  }
  const group = /^Group '(.+)': (\d+) videos, median ([\d.]+×) the usual level(?: \((\d+) with a ratio\))?\. Unbox estimate · not YouTube data\.$/.exec(line);
  if (group) {
    const ratioNote = group[4] ? ` (${group[4]} có tỷ lệ)` : "";
    return `Nhóm '${group[1]}': ${group[2]} video, trung vị ${group[3]} mức thường ngày${ratioNote}. ${ESTIMATE_VI}`;
  }
  const above = /^Videos on (.+) sit above this channel's usual level more often \((\d+) of (\d+)\)\. Unbox estimate · not YouTube data\.$/.exec(line);
  if (above) return `Video về ${above[1]} thường nằm trên mức thường ngày của kênh này hơn (${above[2]} trên ${above[3]}). ${ESTIMATE_VI}`;
  const shortCompare = /^(.+), seen in (\d+) of (\d+) top videos vs (\d+) of (\d+) others\. Unbox estimate · not YouTube data(?: \(provisional\))?\.?$/.exec(line);
  if (shortCompare) {
    return `${shortCompare[1]}: có ở ${shortCompare[2]} trên ${shortCompare[3]} video đứng đầu, so với ${shortCompare[4]} trên ${shortCompare[5]} video còn lại. ${ESTIMATE_VI}`;
  }
  const compared = /^(.+): (\d+) of (\d+) top videos vs (\d+) of (\d+) others · more common among top videos \(provisional\)( · judgment)?\.$/.exec(line);
  if (compared) {
    const traitId = idea.pointsTo.find((point) => point.type === "top-vs-rest")?.traitId;
    let label = compared[1]!;
    if (traitId) {
      try {
        label = lineLabel(traitId, traitContext(teardown, traitId));
      } catch {
        label = compared[1]!;
      }
    }
    const judgment = compared[6] ? " · đánh giá" : "";
    return `${label}: có ở ${compared[2]} trên ${compared[3]} video đứng đầu, so với ${compared[4]} trên ${compared[5]} video còn lại · phổ biến hơn ở video đứng đầu${judgment}.`;
  }
  const keep = idea.pointsTo.find((point) => point.type === "keep");
  if (keep && keep.type === "keep") {
    const stored = breakdown.keep.find((item) => item.id === keep.lineId);
    if (stored) {
      try {
        const text = lineText(stored.id, stored.text, teardown);
        if (stored.id === "title-you") return `${text}, ${stored.seen} trên ${stored.of}.`;
        const flag = /^(.+), in (\d+) of the (\d+) videos we read\.?$/.exec(stored.text);
        if (flag) return `${KEEP_FLAG_VI[flag[1]!] ?? flag[1]}, có ở ${flag[2]} trên ${flag[3]} video đã đọc.`;
        return text;
      } catch {
        return `Có ở ${stored.seen} trên ${stored.of} video đã đọc.`;
      }
    }
  }
  const you = /^Titles talk to the viewer as "you" \((\d+) of (\d+)\)$/.exec(line);
  if (you) return `Tiêu đề nói thẳng với người xem ("you"), ${you[1]} trên ${you[2]}.`;
  const flagLine = /^(.+), in (\d+) of the (\d+) videos we read\.?$/.exec(line);
  if (flagLine) return `${KEEP_FLAG_VI[flagLine[1]!] ?? flagLine[1]}, có ở ${flagLine[2]} trên ${flagLine[3]} video đã đọc.`;
  const seenLine = /^(.+), seen in (\d+) of (\d+) (?:readable videos|titles|videos)(?: \(provisional\))?\.?$/.exec(line);
  if (seenLine) return `${KEEP_FLAG_VI[seenLine[1]!] ?? seenLine[1]}, có ở ${seenLine[2]} trên ${seenLine[3]}.`;
  return line
    .replace(/Unbox estimate · not YouTube data(?: \(provisional\))?/g, ESTIMATE_VI)
    .replace(/\(provisional\)/g, "")
    .replace(/\bprovisional\b/g, "");
}

function ideaDirectionVi(idea: NextVideoIdea, breakdown: BreakdownResult, teardown: ChannelTeardown): string {
  if (idea.sentence !== undefined) {
    const text = idea.sentence.endsWith(".") ? idea.sentence : `${idea.sentence}.`;
    return `Hướng đi (đánh giá): ${text}`;
  }
  // The idea's own line is printed just above as a bullet, so the direction does not repeat it.
  const fact = idea.lines.length === 0 ? ` ${ideaLineVi("a pattern already measured on this channel", idea, breakdown, teardown).replace(/\.$/, "")}.` : "";
  switch (idea.kind) {
    case "topic":
      return `Mẫu ở các video đứng đầu: một chủ đề chung.${fact}`;
    case "title":
      return `Mẫu ở các video đứng đầu: một góc tiêu đề chung.${fact}`;
    case "hook":
      return `Mẫu ở các video đứng đầu: một kiểu mở đầu chung.${fact}`;
    case "keep":
      return `Mẫu lặp lại ở các video đã đọc: một thói quen chung.${fact}`;
    default: {
      const never: never = idea.kind;
      return never;
    }
  }
}

function emptyIdeaVi(empty: string, teardown: ChannelTeardown): string {
  let text = empty
    .replace(/^No idea with enough evidence\./, "Chưa có ý tưởng đủ bằng chứng.")
    .replace(
      "No topic or title trait is more common among top videos, and no keep line has recurrence medium or high.",
      "Không có chủ đề hay dạng tiêu đề nào phổ biến hơn ở video đứng đầu, và không có dòng giữ nào đạt mức lặp trung bình hoặc cao.",
    )
    .replace(/More channels, or the same breakdown with --more \d+, would add evidence\./, "Thêm kênh, hoặc chạy lại phân tích với --more 10, sẽ có thêm bằng chứng.")
    .replace(
      /Not measured:\s*(\d+) top videos? and (\d+) others, (\d+) and (\d+) needed\./,
      "Chưa đo được: $1 video đứng đầu và $2 video còn lại, cần $3 và $4.",
    )
    .replace(/Not measured:\s*(\d+) long-form videos?, (\d+) needed\./, "Chưa đo được: $1 video dài, cần $2.");
  if (!teardown.usualLevel.measured && /Not measured:/.test(text)) {
    try {
      text = text.replace(/Not measured:\s*.+?(?=(?: Thêm kênh|$))/, `Chưa đo được: ${usualReasonVi(teardown)}. `);
    } catch {
      text = text.replace(/Not measured:\s*/g, "Chưa đo được: ");
    }
  }
  return text.replace(/Not measured:\s*/g, "Chưa đo được: ").replace(/\s+/g, " ").trim();
}

function ideasTextVi(input: NextVideoIdeasRender, surface: Surface, teardown: ChannelTeardown): string {
  const lines = ["Gợi ý dựa trên những gì kênh đang làm: là hướng đi, không phải tiêu đề."];
  if (input.ideas.ideas.length === 0) {
    if (surface === "extension") lines.push(EXTENSION_NO_IDEA_VI);
    else {
      lines.push(emptyIdeaVi(input.ideas.empty ?? "No idea with enough evidence.", teardown));
    }
    return withCatchphraseNote(lines.join("\n"), input.breakdown, "vi");
  }
  for (const idea of input.ideas.ideas) {
    const room = idea.evidence.length > 0 ? 2 : 3;
    for (const line of idea.lines.slice(0, room)) lines.push(`- ${ideaLineVi(line, idea, input.breakdown, teardown)}`);
    if (idea.evidence.length > 0) {
      lines.push(`- Bằng chứng: ${evidenceList(idea.evidence.filter((item) => item.videoId !== ""), "vi")}.`);
    }
    lines.push(ideaDirectionVi(idea, input.breakdown, teardown));
  }
  const found = input.breakdown.notToCopy.some((item) => item.id.startsWith("catchphrase-") || item.id.startsWith("signature-") || item.id.startsWith("layout-"));
  if (input.breakdown.transcriptsNotMeasured === undefined && !found) lines.push("Không thấy yếu tố nhận dạng.");
  return withCatchphraseNote(lines.join("\n"), input.breakdown, "vi");
}

function ideasText(input: NextVideoIdeasRender, lang: "en" | "vi", surface: Surface, teardown: ChannelTeardown): string {
  if (lang === "vi") return ideasTextVi(input, surface, teardown);
  const body = nextVideoIdeasBody(input);
  const english = surface === "extension" && (/No idea with enough evidence/.test(body) || /--more \d+/.test(body)) ? EXTENSION_NO_IDEA : body;
  return withCatchphraseNote(english, input.breakdown, "en");
}

/** The empty-ideas Vietnamese rewrite drops later lines, so the left-out note is added after that rewrite. */
function withCatchphraseNote(body: string, breakdown: BreakdownResult, lang: "en" | "vi"): string {
  const leftOut = breakdown.catchphrasesLeftOut;
  if (leftOut === undefined) return body;
  const note = lang === "vi" ? catchphraseMoreNoteVi(leftOut) : catchphraseMoreNote(leftOut);
  if (body.includes(note)) return body;
  return body === "" ? note : `${body}\n${note}`;
}

/**
 * An idea's evidence line names videos as `"Title" (id)`. In the HTML each title links to its public video
 * and the id is not printed. A line that does not parse stays plain text.
 */
function evidenceLineHtml(line: string): string | undefined {
  const head = /^- (Evidence|Bằng chứng): (.*)\.$/.exec(line);
  if (!head) return undefined;
  const items: string[] = [];
  const item = /"(.+?)" \(([A-Za-z0-9_-]+)\)(?:; |$)/gy;
  const body = head[2] ?? "";
  let match: RegExpExecArray | null;
  while (item.lastIndex < body.length && (match = item.exec(body))) items.push(link(watchUrl(match[2] ?? ""), esc(match[1] ?? "")));
  if (items.length === 0 || item.lastIndex !== body.length) return undefined;
  return `- ${head[1]}: ${items.join("; ")}.`;
}

function ideasProse(text: string): string {
  return text
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => `<p>${evidenceLineHtml(line) ?? esc(line)}</p>`)
    .join("");
}

function playbookLines(r: Report, breakdown: BreakdownResult | undefined): ReportLine[] {
  const lines = [...r.change];
  if (!breakdown) return lines;
  const seen = new Set(lines.map((line) => line.id));
  for (const item of [...breakdown.change, ...breakdown.notToCopy]) {
    if (seen.has(item.id)) continue;
    lines.push({
      id: item.id,
      text: item.text,
      count: [item.seen, item.of],
      note: item.ofWhat,
      kind: item.kind === "measured" ? "measured" : "judgment",
      evidence: item.evidence.slice(0, REPORT.maxEvidence).map((entry) => ({ videoId: entry.videoId, title: entry.title, url: watchUrl(entry.videoId, entry.startSeconds) })),
      ...(item.evidence.length > REPORT.maxEvidence ? { more: item.evidence.length - REPORT.maxEvidence } : {}),
    });
  }
  return lines;
}

/** A sentence that names a command-line flag says it in words on the HTML page (item 5). Markdown keeps the flag. */
function wordFlags(text: string, lang: "en" | "vi"): string {
  return lang === "vi"
    ? text
        .replace(/chạy lại phân tích với --more \d+/g, "phân tích thêm video")
        .replace(/Đưa một file bản chép lời: unbox video <id> --transcript file\.srt/g, "Đưa một file bản chép lời cho lệnh video.")
    : text
        .replace(/the same breakdown with --more \d+/g, "a breakdown of more videos")
        .replace(/Give a transcript file: unbox video <id> --transcript file\.srt/g, "Give the video command a transcript file.");
}

/** The empty ideas text without its intro line, as one sentence for "About these numbers". */
function ideasProseReason(text: string): string {
  return text
    .split("\n")
    .filter((line) => !/^(?:Ideas come from what this channel already does|Gợi ý dựa trên những gì kênh đang làm)/.test(line))
    .map((line) => line.replace(/^-\s*/, "").trim())
    .filter(Boolean)
    .join(" ");
}

/** Which facts the cards of "This channel" already carry. */
function cardTopics(r: Report): ShownTopics {
  const topics: ShownTopics = new Set();
  for (const f of r.figures) {
    if ("notMeasured" in f) continue;
    if (f.id === "cadence") topics.add("cadence");
    if (f.id === "highest-ratio") topics.add("top");
    if (f.id === "usual-level" && f.standIn === "length") topics.add("length");
  }
  return topics;
}

/** Channel DNA lines with what each is about, in channelDnaLines order. */
function dnaItems(r: Report, lang: "en" | "vi"): { topic: FewVideoTopic | "drop"; text: string }[] {
  const dna = r.teardown.channelDna ?? {};
  const topics: (FewVideoTopic | "drop")[] = [];
  if (dna.titlePattern) topics.push("frame");
  if (dna.length) topics.push("length");
  if (dna.breakout) topics.push("top");
  if (dna.cadence) topics.push("cadence");
  if (dna.viewsDrop) topics.push("drop");
  return channelDnaLines(dna, lang).map((text, index) => ({ topic: topics[index] ?? "drop", text }));
}

/** The bullets of "This channel": Channel DNA, then what we can already tell, each topic once and none a card already shows. */
function thisChannelBullets(r: Report, lang: "en" | "vi"): { topics: ShownTopics; lines: string[] } {
  const topics = cardTopics(r);
  const lines: string[] = [];
  const few = fewVideoBulletsWithTopic(r.teardown).map((row) => ({ topic: row.topic, text: lang === "vi" ? row.vi : row.en }));
  for (const item of [...dnaItems(r, lang), ...few]) {
    if (item.topic !== "drop" && topics.has(item.topic)) continue;
    if (item.topic !== "drop") topics.add(item.topic);
    lines.push(item.text);
  }
  return { topics, lines };
}

function shownTopics(r: Report): ShownTopics {
  return thisChannelBullets(r, "en").topics;
}

/** Channel DNA, what we can already tell and the key figures, as one block (item 2). */
function thisChannelBlock(r: Report, lang: "en" | "vi", showEstimate: boolean): string {
  const vi = lang === "vi";
  const { lines } = thisChannelBullets(r, lang);
  const figs = r.figures.map((f) => figure(f, lang, r)).join("");
  return `<section class="this-channel" id="this-channel-${lang}"><h2>${vi ? "Kênh này" : "This channel"}</h2>
${figs ? `<div class="figs">${figs}</div>` : ""}
${showEstimate ? `<p class="est">${vi ? ESTIMATE_VI : ESTIMATE}</p>` : ""}
${lines.length ? `<ul>${lines.map((line) => `<li>${esc(line)}</li>`).join("")}</ul>` : ""}
</section>`;
}

/** One "Download / Share" menu at the top (item 1). The Channel DNA text for Copy summary and the card image rides along, hidden. */
function reportMenu(r: Report, lang: "en" | "vi", surface: Surface): string {
  // The extension's panel and its full-report tab have their own Download menu, so the report there carries no menu.
  if (surface === "extension") return "";
  const vi = lang === "vi";
  const items: string[] = [];
  items.push(`<button type="button" data-print-pdf>${vi ? "Tải PDF" : "Download PDF"}</button>`);
  const lines = channelDnaLines(r.teardown.channelDna ?? {}, lang);
  let hiddenText = "";
  if (lines.length > 0) {
    const summary = shareSummary(r.teardown.channelDna ?? {}, lang);
    items.push(`<button type="button" data-dna-copy>${vi ? "Sao chép tóm tắt" : "Copy summary"}</button>`, `<button type="button" data-dna-download>${vi ? "Tải ảnh thẻ" : "Download card image"}</button>`);
    const page = channelPageUrl(r.channel);
    if (page) {
      const links = shareIntents(summary, page);
      items.push(
        `<a href="${esc(links.x)}" target="_blank" rel="noopener noreferrer">${vi ? "Chia sẻ lên X" : "Share to X"}</a>`,
        `<a href="${esc(links.facebook)}" target="_blank" rel="noopener noreferrer">${vi ? "Chia sẻ lên Facebook" : "Share to Facebook"}</a>`,
        `<a href="${esc(links.linkedin)}" target="_blank" rel="noopener noreferrer">${vi ? "Chia sẻ lên LinkedIn" : "Share to LinkedIn"}</a>`,
      );
    }
    hiddenText = `<pre class="dna-summary" hidden>${esc(summary)}</pre><ul class="dna-lines" hidden>${lines.map((line) => `<li>${esc(line)}</li>`).join("")}</ul>`;
  }
  if (items.length === 0) return "";
  return `<div class="top-row"><details class="report-menu"><summary>${vi ? "Tải về / Chia sẻ" : "Download / Share"}</summary><div class="menu-items">${items.join("\n")}</div>${hiddenText}</details></div>\n`;
}

function sheet(r: Report, lang: "en" | "vi", opts: { markdown?: string; nextVideoIdeas?: NextVideoIdeasRender; orgLinks?: boolean; surface?: Surface; mine?: MineComparison } = {}): string {
  const vi = lang === "vi";
  const surface = surfaceOf(opts);
  const h = r.headline;
  const count = vi
    ? longFormCountLineVi(r.videos, r.teardown.excluded.shorts)
    : longFormCountLine(r.videos, r.teardown.excluded.shorts);
  const meta = vi
    ? `Unbox · mổ xẻ kênh · ${channelAnchor(r.channel)} · ${esc(count)}${r.readDate ? ` · đọc ${esc(r.readDate)}` : ""}`
    : `Unbox channel breakdown · ${channelAnchor(r.channel)} · ${esc(count)}${r.readDate ? ` · read ${esc(r.readDate)}` : ""}`;
  const quoteById = new Map((opts.nextVideoIdeas?.breakdown.keep ?? []).map((item) => [item.id, item.quotes]));
  const keepBody = r.keep.length ? cardGrid(r.keep.map((l) => line(l, "keep", lang, r.teardown, quoteById.get(l.id) ?? [])).join("")) : `<p class="empty">${vi ? EMPTY_VI.keep : "No clear pattern among top videos yet."}</p>`;
  const playbook = playbookLines(r, opts.nextVideoIdeas?.breakdown);
  const changeBody = playbook.length ? cardGrid(playbook.map((l) => line(l, "change", lang, r.teardown)).join("")) : `<p class="empty">${vi ? EMPTY_VI.change : "No playbook pattern yet."}</p>`;
  const blueprint = opts.nextVideoIdeas
    ? (opts.nextVideoIdeas.breakdown.nextVideoBlueprint ?? buildNextVideoBlueprint({ teardown: r.teardown, ideas: opts.nextVideoIdeas.ideas, breakdown: opts.nextVideoIdeas.breakdown }))
    : undefined;
  const builtPlan = opts.nextVideoIdeas
    ? (opts.nextVideoIdeas.breakdown.channelBlueprint ?? buildChannelBlueprint({ teardown: r.teardown, ideas: opts.nextVideoIdeas.ideas, breakdown: opts.nextVideoIdeas.breakdown }))
    : undefined;
  const channelPlan = builtPlan && channelBlueprintHasContent(builtPlan) ? builtPlan : undefined;
  const shown = shownTopics(r);
  const dnaEn = channelDnaLines(r.teardown.channelDna ?? {}, "en");
  const ideasEmpty = opts.nextVideoIdeas !== undefined && opts.nextVideoIdeas.ideas.ideas.length === 0;
  const blueprintBody = blueprint ? nextBlueprintBody(blueprint, lang) : "";
  const nextBody = opts.nextVideoIdeas && !(ideasEmpty && blueprintBody === "") ? `${ideasProse(wordFlags(ideasText(opts.nextVideoIdeas, lang, surface, r.teardown), lang))}${blueprintBody}` : "";
  const channelBody = channelPlan ? channelBlueprintPanel(channelPlan, lang, shown, dnaEn) : "";
  const cols = vi
    ? COL_VI
    : {
        keep: { title: "What drives views", sub: "" },
        change: { title: "Channel playbook", sub: "Patterns this channel repeats across its titles, thumbnails, length, and topics." },
        next: { title: "Next video patterns", sub: "" },
        channel: { title: "Channel blueprint", sub: "" },
      };
  // A section with nothing measured is not drawn; its reason joins "About these numbers" (item 4).
  const emptyNext = !opts.nextVideoIdeas
    ? vi
      ? "hiện sau khi phân tích kênh"
      : "appears after a channel breakdown"
    : ideasProseReason(wordFlags(ideasText(opts.nextVideoIdeas, lang, surface, r.teardown), lang));
  const emptyChannel = !opts.nextVideoIdeas ? (vi ? "hiện sau khi phân tích kênh" : "appears after a channel breakdown") : vi ? "chưa có số đo cho bản thiết kế kênh" : "no measure for a channel blueprint yet";
  const sections = [
    { id: "keep", col: cols.keep, body: r.keep.length ? keepBody : "", empty: vi ? EMPTY_VI.keep : "No clear pattern among top videos yet." },
    { id: "change", col: cols.change, body: playbook.length ? changeBody : "", empty: vi ? EMPTY_VI.change : "No playbook pattern yet." },
    { id: "next", col: cols.next, body: nextBody, empty: emptyNext },
    { id: "channel", col: cols.channel, body: channelBody, empty: emptyChannel },
  ];
  const drawn = sections.filter((section) => section.body !== "");
  const hidden = sections.filter((section) => section.body === "").map((section) => ({ part: section.col.title, why: section.empty }));
  // The estimate label prints once, in "This channel" when a ratio shows there, else under Opening hooks.
  const ratioAbove = h.estimate || r.figures.some((f) => !("notMeasured" in f) && f.estimate) || (r.fewVideo ?? []).some((row) => row.en.includes("the median views of"));
  const lineLabels = thisChannelBullets(r, lang).lines.some((text) => text.includes(vi ? ESTIMATE_VI : ESTIMATE));
  const showEstimate = ratioAbove && !lineLabels;
  const hooks = hookBlock(r.teardown.hookComparison, lang, ratioAbove || lineLabels);
  const hookNote = r.teardown.hookComparison?.note && !r.teardown.hookComparison.measured ? (vi ? r.teardown.hookComparison.note.vi : r.teardown.hookComparison.note.en) : undefined;
  if (hookNote) hidden.push({ part: vi ? "Mở đầu video" : "Opening hooks", why: hookNote });
  const script = r.teardown.scriptStructure;
  const scriptNote = script && script.readable > 0 && !script.measured && script.notMeasured ? (vi ? script.notMeasured.vi : script.notMeasured.en) : undefined;
  if (scriptNote) hidden.push({ part: vi ? "Cấu trúc kịch bản" : "Script structure", why: scriptNote });
  const viewers = viewerInsightView(r.teardown.viewerInsights, lang);
  if (viewers.groups.length === 0) hidden.push({ part: viewers.heading, why: viewers.quiet ?? (vi ? "chưa đọc bình luận" : "no comments were read") });
  const tidy = (text: string) => text.replace(/^(?:Not measured:\s*|Chưa đo được:\s*)+/i, "").replace(/\.+$/, "");
  const printedActions = new Set<string>();
  const notMeasured = r.notMeasured
    .filter((n) => !(surface === "extension" && (n.code === "needs-agent" || n.part === "What thumbnails show")))
    .map((n) => {
      const part = vi ? partVi(n.part) : n.part;
      const why = tidy(vi ? reasonVi(n.part, n.code as NotMeasuredCode, r.teardown) : n.reason);
      const unlockText = vi ? unlockVi(n.code, r.teardown) : n.unlock;
      const drop = n.code === "calibration" || unlockText.startsWith("Nothing for you to do") || unlockText.startsWith("Không có việc") || (surface === "extension" && /agent|Claude Code|unbox /i.test(unlockText));
      const dated = n.part === "Cadence" || /date/.test(n.reason);
      const action = drop ? (dated && n.code !== "few-dated" && n.code !== "no-dates" ? (vi ? "Cần khoảng 20 video có ngày đăng." : "Needs about 20 videos with a date.") : "") : unlockText;
      if (action) {
        printedActions.add(action);
        printedActions.add(n.unlock);
      }
      if (why.includes("YOUTUBE_API_KEY")) printedActions.add(n.unlock);
      return `<li><b>${esc(part)}</b>: ${esc(why)}.${action ? ` ${esc(wordFlags(action, lang))}` : ""}</li>`;
    })
    .join("");
  const hiddenNotes = hidden
    .filter((item) => !r.notMeasured.some((n) => (vi ? partVi(n.part) : n.part) === item.part))
    .map((item) => `<li><b>${esc(item.part)}</b>: ${esc(tidy(item.why))}.</li>`)
    .join("");
  // Commands stay in the Markdown and on the command line; the HTML page names no flag (item 5).
  const steps = r.next
    .filter((n) => !printedActions.has(n.text))
    .map((n) => `<li>${esc(wordFlags(vi ? nextVi(n.text, r) : n.text, lang))}</li>`)
    .join("");
  const transcriptGap = r.figures.find((f) => f.id === "transcripts-read" && "notMeasured" in f);
  const transcriptNote =
    transcriptGap && "notMeasured" in transcriptGap
      ? `<li><b>${vi ? "Bản chép lời" : "Transcripts"}</b>: ${vi ? "chưa đọc bản chép lời" : esc(transcriptGap.notMeasured)}.</li>`
      : "";
  const shownLater = opts.nextVideoIdeas ? r.notInThisVersion.filter((item) => item !== "next video ideas") : r.notInThisVersion;
  const later = vi ? shownLater.map((item) => NOT_IN_THIS_VERSION_VI[item] ?? "phần này chưa có câu tiếng Việt") : shownLater;
  const headlineText = vi ? headlineVi(r) : h.text;
  const brand = opts.orgLinks === false ? "Unbox" : link("https://github.com/udify-hq/unbox-channel", "Unbox");
  const badge = r.teardown.confidence ? `<p class="confidence">${esc(vi ? r.teardown.confidence.vi : r.teardown.confidence.en)}</p>` : "";
  const evidence = vi
    ? evidenceBlock("Bằng chứng", evidenceVi(r.teardown, opts.markdown, opts.nextVideoIdeas?.breakdown))
    : opts.markdown
      ? evidenceBlock("Evidence", `<div class="evidence-body">${markdownToHtml(evidenceMarkdown(opts.markdown), { headingOffset: 2 })}${visualNotes("en", opts.markdown, opts.nextVideoIdeas?.breakdown)}</div>`)
      : visualNotes("en", opts.markdown, opts.nextVideoIdeas?.breakdown);
  const html = `${reportMenu(r, lang, surface)}<p class="meta">${meta}</p>
${badge}
<h1>${esc(headlineText)}</h1>
${inShortCard(r, lang)}
${renderWhatChangedHtml(r.teardown.whatChanged, lang)}
${thisChannelBlock(r, lang, showEstimate)}
<div class="chart">${timelineSvg(r.timeline, lang)}
${dataBlock(r, lang)}
</div>
${jumpBar(lang, drawn.map((section) => ({ id: section.id, title: section.col.title })))}
${drawn.length ? `<div class="cols">\n${drawn.map((section) => column(section.col.title, section.col.sub, section.id, section.body, `${section.id}-${lang}`)).join("\n")}\n</div>` : ""}
${mineSection(opts.mine, lang)}
${r.oneChannel ? `<p class="small">${vi ? ONE_CHANNEL_VI : "These are this channel's patterns, which may be its own style. Add 2–4 channels of the same niche to see what they share."}</p>` : ""}
${hookNote ? "" : hooks}
${scriptNote || channelPlan?.system.some((part) => part.id === "script") ? "" : scriptBlock(r.teardown.scriptStructure, lang)}
${viewers.groups.length ? viewerInsightsBlock(r.teardown, lang) : ""}
${evidence}
<details class="section about" open><summary><h2>${vi ? "Về các con số" : "About these numbers"}</h2></summary><ul>${notMeasured}${hiddenNotes}${transcriptNote}${steps}</ul></details>
<footer><p>${vi ? FOOTER_VI : FOOTER}</p><p>${vi ? "Dùng để tham khảo cấu trúc kênh và tối ưu nội dung gốc của bạn." : "For studying channel structure and optimizing your own original videos."}</p>${later.length ? `<p>${vi ? "Bản này chưa có" : "Not in this version yet"}: ${later.map(esc).join(", ")}.</p>` : ""}<p>${vi ? "Làm bằng" : "Made with"} ${brand} ${esc(VERSION)}.</p></footer>`;
  return html.replace(/ \(provisional\)(?=<\/)/g, "");
}

function hookVideo(video: HookVideo, lang: "en" | "vi"): string {
  const views = video.views.toLocaleString("en-US");
  const ratio = video.ratio !== undefined ? `, ${ratioShown(video.ratio).toFixed(1)}× ${lang === "vi" ? "mức thường ngày" : "the usual level"}` : "";
  const viewsText = lang === "vi" ? `${views} lượt xem` : `${views} views`;
  const estimated = video.estimatedFromWordCount ? `<p class="small">${lang === "vi" ? "Ước tính từ số từ." : "Estimated from word count."}</p>` : "";
  return `<article class="hook-video"><h4>${esc(video.title)}</h4><p class="small">${esc(viewsText)}${esc(ratio)}</p><blockquote>${esc(video.quote)}</blockquote>${estimated}</article>`;
}

/** Script structure (spec 2026-12-21-patterns-summary-script-structure, part C). Absent when the teardown has none. */
function scriptBlock(part: ScriptStructure | undefined, lang: "en" | "vi"): string {
  if (!part || part.readable === 0) return "";
  const vi = lang === "vi";
  const head = `<details class="hooks" open><summary><h2>${vi ? "Cấu trúc kịch bản" : "Script structure"}</h2></summary>`;
  if (!part.measured) return `${head}<p>${esc(vi ? part.notMeasured!.vi : part.notMeasured!.en)}</p></details>`;
  const lines = part.lines.map((line) => `<li>${esc(vi ? line.vi : line.en)}</li>`).join("");
  const compared = part.comparison.length
    ? `<p>${vi ? "So video đứng đầu với video thấp nhất, xếp theo lượt xem so với mức thường ngày." : "Top vs bottom videos, ranked by views relative to the usual level."}</p><ul>${part.comparison.map((line) => `<li>${esc(vi ? line.vi : line.en)}</li>`).join("")}</ul>`
    : "";
  return `${head}<p>${vi ? `Đo trên ${part.readable} bản chép lời đọc được.` : `Measured on ${part.readable} readable transcripts.`}</p><ul>${lines}</ul>${compared}<p class="small">${vi ? "Tương quan, không phải nguyên nhân." : "Correlation, not cause."}</p></details>`;
}

function hookBlock(comparison: HookComparison | undefined, lang: "en" | "vi", labelShownAbove: boolean): string {
  if (comparison?.note && !comparison.measured) {
    const vi = lang === "vi";
    return `<details class="hooks" open><summary><h2>${vi ? "Mở đầu video" : "Opening hooks"}</h2></summary>
<p>${esc(vi ? comparison.note.vi : comparison.note.en)}</p>
</details>`;
  }
  if (!comparison?.measured) return "";
  const vi = lang === "vi";
  const estimate = comparison.estimate && !labelShownAbove ? `<p class="est">${esc(vi ? comparison.estimate.vi : comparison.estimate.en)}</p>` : "";
  return `<details class="hooks" open><summary><h2>${vi ? "Mở đầu video" : "Opening hooks"}</h2></summary>
<p>${esc(vi ? comparison.heading.vi : comparison.heading.en)}</p>
<p class="hook-callout">${esc(vi ? comparison.callout.vi : comparison.callout.en)}</p>
<div class="hook-cols">
<section><h3>${vi ? "Nhóm cao" : "Top"}</h3>${comparison.top.map((video) => hookVideo(video, lang)).join("")}</section>
<section><h3>${vi ? "Nhóm thấp" : "Bottom"}</h3>${comparison.bottom.map((video) => hookVideo(video, lang)).join("")}</section>
</div>
${estimate}
<p class="small">${vi ? "Tương quan, không phải nguyên nhân." : "Correlation, not cause."}</p>
</details>`;
}

/** The facts "This channel" already prints. The channel blueprint does not repeat them. */
type ShownTopics = Set<FewVideoTopic | "drop">;

function channelBlueprintPanel(plan: ChannelBlueprint, lang: "en" | "vi", shown: ShownTopics, dnaEn: string[]): string {
  const vi = lang === "vi";
  const repeated = (line: { en: string }) => dnaEn.includes(line.en) || (shown.has("frame") && line.en.startsWith("Format seen in titles:"));
  const ownParts = plan.system.filter((part) => !((part.id === "titles" && shown.has("frame")) || (part.id === "length" && shown.has("length")) || (part.id === "cadence" && shown.has("cadence"))));
  const positionLines = plan.positioning.filter((line) => !repeated(line));
  const position = positionLines.map((line) => `<li>${esc(vi ? line.vi : line.en)}</li>`).join("");
  const system = ownParts.map((part) => `<li><strong>${esc(vi ? part.label.vi : part.label.en)}:</strong> ${esc(vi ? part.text.vi : part.text.en)}</li>`).join("");
  const roadmap = plan.roadmap.length
    ? `<ol>${plan.roadmap.map((slot) => `<li>${esc(slot.workingTitle)} — ${esc(vi ? slot.why.vi : slot.why.en)}</li>`).join("")}</ol>`
    : `<p>${vi ? "Chưa có ô mở kênh đủ bằng chứng đã đo." : "No launch slot had enough measured evidence."}</p>`;
  const copy = vi ? "Sao chép prompt bản thiết kế kênh A→Z" : "Copy A-to-Z Channel Blueprint Prompt";
  const prompt = vi ? plan.prompt.vi : plan.prompt.en;
  const cards = [
    position ? `<article class="blueprint-card"><h3>${vi ? "Định vị" : "Positioning"}</h3><ul>${position}</ul></article>` : "",
    system ? `<article class="blueprint-card"><h3>${vi ? "Hệ sản xuất" : "Production system"}</h3><ul>${system}</ul></article>` : "",
    `<article class="blueprint-card"><h3>${vi ? "Chuỗi video mở kênh" : "Launch sequence"}</h3>${roadmap}</article>`,
  ].join("\n");
  return `${cardGrid(cards)}
${promptBox(copy, `channel-prompt-${lang}`, prompt, lang)}`;
}

/** A prompt to copy: the button stays in view, the text is one click away. */
function promptBox(label: string, id: string, text: string, lang: "en" | "vi"): string {
  return `<div class="prompt-box"><p class="blueprint-actions"><button type="button" data-blueprint-copy data-copy-target="${id}">${label}</button></p>
<details><summary class="small">${lang === "vi" ? "Xem prompt" : "Show the prompt"}</summary><pre class="prompt-text" id="${id}">${esc(text)}</pre></details></div>`;
}

function nextBlueprintBody(blueprint: NextVideoBlueprint, lang: "en" | "vi"): string {
  if (blueprint.ideas.length === 0) return "";
  const vi = lang === "vi";
  const copyAll = vi ? "Sao chép prompt sản xuất video" : "Copy Video Production Prompt";
  const copy = vi ? "Sao chép" : "Copy";
  const ideas = blueprint.ideas
    .map((idea, index) => {
      const titles = idea.titles
        .map(
          (title, titleIndex) =>
            `<li><span>${esc(title)}</span> <button type="button" data-blueprint-copy data-copy-target="title-${lang}-${index}-${titleIndex}">${copy}</button><pre class="blueprint-copy" hidden id="title-${lang}-${index}-${titleIndex}">${esc(title)}</pre></li>`,
        )
        .join("");
      const prompts = idea.prompts
        .map(
          (prompt, promptIndex) =>
            `<article class="blueprint-prompt"><h4>${esc(vi ? prompt.label.vi : prompt.label.en)}</h4><p>${esc(vi ? prompt.text.vi : prompt.text.en)}</p><button type="button" data-blueprint-copy data-copy-target="prompt-${lang}-${index}-${promptIndex}">${copy}</button><pre class="blueprint-copy" hidden id="prompt-${lang}-${index}-${promptIndex}">${esc(vi ? prompt.text.vi : prompt.text.en)}</pre></article>`,
        )
        .join("");
      const opening = idea.opening ? `<p>${esc(vi ? idea.opening.vi : idea.opening.en)}</p>` : "";
      const length = idea.length ? `<p>${esc(vi ? idea.length.vi : idea.length.en)}</p>` : "";
      return `<section class="blueprint-idea"><h3>${vi ? `Ý ${index + 1}` : `Idea ${index + 1}`}</h3><p class="small">${esc(vi ? idea.patternNote.vi : idea.patternNote.en)}</p><ul class="blueprint-titles">${titles}</ul>${opening}${length}${prompts}</section>`;
    })
    .join("");
  return `${promptBox(copyAll, `all-${lang}`, allProductionPrompts(blueprint, lang), lang)}
${cardGrid(ideas)}`;
}

/** The three "In short" lines (spec 2026-12-21-patterns-summary-script-structure, part B). Not on the share card. */
function inShortCard(r: Report, lang: "en" | "vi"): string {
  const first = r.keep.find((l) => l.count !== undefined);
  const keep = first?.count ? { en: lineSentence(first, "en", r.teardown).text, vi: lineSentence(first, "vi", r.teardown).text, count: first.count } : undefined;
  const lines = inShort(r.teardown, keep).map((line) => (lang === "vi" ? line.vi : line.en));
  return `<section class="in-short"><h2>${lang === "vi" ? "Tóm tắt" : "In short"}</h2><ul>${lines.map((line) => `<li>${esc(line)}</li>`).join("")}</ul></section>`;
}

const CSS = `
:root{--bg:#f6f4ef;--ink:#1c2433;--muted:#5c6578;--hot:#e8175d;--keep:#1b7a45;--card:#fff;--cardink:#1c2433;--line:#e6dfd6;--link:#1d4fa8;--shadow:0 1px 2px rgba(28,36,51,.04),0 12px 32px rgba(28,36,51,.06)}
html{color-scheme:light}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
summary{list-style:none;display:flex;align-items:center;justify-content:space-between;gap:10px;cursor:pointer;user-select:none}
summary::-webkit-details-marker{display:none}
summary::marker{content:""}
summary h2,summary h3{margin:0;flex:1;min-width:0}
summary .sum-body{flex:1;min-width:0}
summary::after{content:"";flex:none;width:8px;height:8px;margin-top:-3px;border-right:2px solid var(--muted);border-bottom:2px solid var(--muted);transform:rotate(45deg);transition:transform 0.16s ease}
details[open]>summary::after{transform:rotate(-135deg);margin-top:3px}
summary:hover{color:var(--ink)}
summary:hover::after{border-color:var(--ink)}
summary:focus-visible{outline:2px solid var(--ink);outline-offset:3px;border-radius:4px}
.en,.vi{max-width:1080px;margin:0 auto;padding:8px 32px 72px}
.top-row{display:flex;justify-content:flex-end;margin:-30px 0 0;min-height:30px}
.report-menu{position:relative;font-size:14px}.report-menu>summary{border:1px solid var(--line);border-radius:999px;padding:5px 12px;background:#fff;gap:8px}
.report-menu .menu-items{position:absolute;right:0;z-index:2;display:flex;flex-direction:column;align-items:stretch;gap:6px;min-width:220px;margin-top:6px;padding:10px;background:#fff;border:1px solid var(--line);border-radius:12px;box-shadow:var(--shadow)}
.menu-items button,.menu-items a{font:inherit;font-size:14px;text-align:left;border:0;background:none;padding:4px 6px;color:var(--ink);text-decoration:none;cursor:pointer;border-radius:6px}
.menu-items button:hover,.menu-items a:hover{background:var(--bg)}
.dna-lines{display:none}
.this-channel{margin:22px 0 8px}.this-channel h2{margin:0;font-size:22px;letter-spacing:-.02em}.this-channel .figs{margin:14px 0 10px}.this-channel ul{margin:8px 0 0;padding-left:1.2em}.this-channel li{margin:0 0 6px}
.data-top{margin:10px 0 0}.data-top>p{margin:0 0 4px}details.data{margin:8px 0 0}
.evidence-body h3{font-size:20px;margin:16px 0 8px}.evidence-body h4{font-size:16px;margin:14px 0 6px}
.in-short{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:16px 20px 14px;margin:18px 0 8px;box-shadow:var(--shadow)}
.in-short h2{margin:0;font-size:22px;letter-spacing:-.02em}.in-short ul{margin:12px 0 0;padding-left:1.2em}.in-short li{margin:0 0 6px}
.dna-summary{display:none}
.blueprint-idea{margin:0;padding:12px 14px;border:1px solid var(--line);border-radius:12px}
.blueprint-card{margin:0;padding:12px 14px;border:1px solid var(--line);border-radius:12px}
.blueprint-card h3{margin:0 0 8px;font-size:16px}
.blueprint-card ul,.blueprint-card ol{margin:0;padding-left:1.2em}
.blueprint-titles{margin:8px 0;padding-left:1.2em}.blueprint-titles li{margin:0 0 6px}
.blueprint-prompt{margin:10px 0}.blueprint-prompt h4{margin:0 0 4px;font-size:15px}
.col button{font:inherit;font-size:13px;border:1px solid var(--line);border-radius:999px;padding:4px 10px;background:#fff;color:var(--ink);cursor:pointer}
.blueprint-copy{display:none}
.prompt-box{margin:12px 0;border:1px solid var(--line);border-radius:10px;background:#faf9f6;padding:8px 12px 12px}.prompt-box .blueprint-actions{margin:0 0 8px}.prompt-text{margin:0;max-height:260px;overflow:auto;white-space:pre-wrap;word-break:break-word;font:13px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--ink)}
.changed{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:16px 20px 14px;margin:12px 0 18px;box-shadow:var(--shadow)}
.changed h2{display:inline;margin:0;font-size:22px;letter-spacing:-.02em}
.changed ul{margin:12px 0 0;padding-left:1.2em}.changed li{margin:0 0 6px}
.hooks{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:16px 20px 14px;margin:18px 0;box-shadow:var(--shadow)}
.hooks h2{display:inline;margin:0;font-size:22px;letter-spacing:-.02em}
.hook-cols{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin:12px 0}
.hook-video{margin:0 0 12px}.hook-video h4{margin:0 0 4px;font-size:16px}
.hook-video blockquote{margin:6px 0 0;padding:0;color:#3d4658}
.lang-switch{max-width:1080px;margin:0 auto;padding:28px 32px 0;display:flex;gap:18px;font-size:15px}
.lang-switch label{cursor:pointer;color:var(--muted)}
input[name="unbox-lang"]{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
#lang-en:checked ~ .lang-switch label[for="lang-en"],#lang-vi:checked ~ .lang-switch label[for="lang-vi"]{font-weight:700;text-decoration:underline;text-underline-offset:3px;color:var(--ink)}
#lang-en:checked ~ .report .vi{display:none}
#lang-vi:checked ~ .report .en{display:none}
.meta{color:var(--muted);font-size:13.5px;margin:18px 0 0}.confidence{display:inline-block;margin:12px 0 0;padding:3px 12px;border-radius:999px;background:#e7eefc;color:#1d4fa8;font-size:13px;font-weight:700}.badge{background:var(--hot);color:#fff;border-radius:999px;padding:3px 12px;font-weight:700;font-size:13px;margin-right:10px}
h1{font-size:42px;line-height:1.12;letter-spacing:-.025em;font-weight:700;margin:12px 0 10px;color:var(--ink)}.est{color:var(--muted);font-size:12.5px}
.figs{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px;margin:28px 0 22px}
.fig{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:18px 20px 16px;box-shadow:var(--shadow)}
.fig.hot{border:2px solid var(--hot);padding:17px 19px 15px}.fig.hot .big{color:var(--hot)}
.big{font-size:36px;font-weight:700;letter-spacing:-.03em;line-height:1.1}.big.muted{color:var(--muted);font-size:22px;letter-spacing:0}.small{color:var(--muted);font-size:14px;line-height:1.45}
.chart{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:12px 18px 14px;margin:8px 0 22px;box-shadow:var(--shadow)}.chart svg{width:100%;height:auto;display:block}
.jump{display:flex;flex-wrap:wrap;gap:8px 14px;margin:8px 0 14px}
.jump a{color:var(--link);font-size:14px;text-decoration:none}
.jump a:hover,.jump a:focus-visible{text-decoration:underline;text-underline-offset:3px}
.cols{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;margin:8px 0 18px}
.col{background:var(--card);color:var(--cardink);border-radius:16px;padding:20px 22px 18px;border:1px solid var(--line);box-shadow:var(--shadow);scroll-margin-top:12px}
.col-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:12px 16px;align-items:start}
.col-cards>details.line{margin:0}
.col.keep{border:2px solid var(--keep)}.col.change{border:2px solid var(--hot)}
.col>summary{margin:0 0 10px}.col h2{margin:0;font-size:22px;letter-spacing:-.02em}.col-sub{color:var(--muted);font-size:13.5px;margin:0 0 12px}.surface{display:inline-block;margin-right:6px;padding:0 7px;border:1px solid var(--line);border-radius:999px;font-size:12px;color:var(--muted);vertical-align:1px}
.dots{letter-spacing:2px;overflow-wrap:anywhere}.dots.keep{color:var(--keep)}.dots.change{color:var(--hot)}.dots .off{color:#ddd8e4}.note{color:var(--muted);font-size:13px}.tag{font-size:12px;border:1px solid #c5cad6;border-radius:4px;padding:0 4px;color:var(--muted)}
details.line{margin:12px 0}details.line .sum-body{flex:1;min-width:0}
ul.evidence{font-size:14px;margin:8px 0 0;padding-left:18px}
details.evidence-block{margin:32px 0 8px}details.evidence-block>summary h2{display:inline;margin:0;font-size:26px;letter-spacing:-.02em}
details.evidence-block[open]>summary{margin-bottom:12px}
.col a,a{color:var(--link)}code{background:#f6f4ef;color:var(--ink);border-radius:8px;padding:8px 10px;display:block;margin:8px 0 12px;font-size:13.5px;line-height:1.45}
.empty{color:var(--muted)}.section{margin:36px 0 8px}.section>summary{margin:0 0 12px}.section h2{font-size:26px;letter-spacing:-.02em;margin:0}.section pre,details.evidence-block pre{white-space:pre-wrap;font:13.5px/1.55 ui-monospace,Menlo,monospace;color:#3d4658;margin:12px 0 0}
.gaps{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:16px 20px 14px;margin:18px 0;box-shadow:var(--shadow)}
.gaps h2{display:inline;margin:0;font-size:22px;letter-spacing:-.02em}
.table-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch;max-width:100%}
table{border-collapse:collapse;font-size:14px;width:100%}td,th{border-bottom:1px solid var(--line);padding:6px 10px;text-align:left;vertical-align:top}th{color:var(--muted);font-weight:600}
footer{color:var(--muted);font-size:13px;line-height:1.5;margin-top:48px;padding-top:18px;border-top:1px solid var(--line)}
@media (max-width: 600px){
.en,.vi{padding:8px 16px 56px}
.lang-switch{padding:20px 16px 0}
h1{font-size:28px;line-height:1.2}
.figs,.hook-cols,.col-cards{grid-template-columns:minmax(0,1fr)}
.chart,.fig,.col,.dna,.hooks,.changed,.table-wrap,pre{max-width:100%;min-width:0}
pre{overflow-x:auto}
table{max-width:none}
}
@media print{
.prompt-text{max-height:none;overflow:visible}
body{background:#fff;color:#000;print-color-adjust:exact;-webkit-print-color-adjust:exact;font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans","DejaVu Sans",sans-serif}
details,details>*{display:block !important}
summary::after{display:none !important}
.lang-switch,.jump,.top-row,.blueprint-actions,button{display:none !important}
.cols{grid-template-columns:minmax(0,1fr)}
.col-cards{grid-template-columns:repeat(auto-fit,minmax(320px,1fr))}
.chart,.fig,.this-channel,.hooks,.changed,.blueprint-idea,.blueprint-card,.blueprint-prompt,.hook-video,details.line{box-shadow:none;break-inside:avoid}
.col{box-shadow:none}
.chart{background:#fff}
.en,.vi{max-width:none;padding:0}
#lang-en:checked ~ .report .vi{display:none !important}
#lang-vi:checked ~ .report .en{display:none !important}
}
`;

export function renderHtml(r: Report, opts: { markdown?: string; lang?: "en" | "vi"; nextVideoIdeas?: NextVideoIdeasRender; orgLinks?: boolean; surface?: "cli" | "extension"; mine?: MineComparison } = {}): string {
  const lang = opts.lang ?? "en";
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="Unbox ${esc(VERSION)}">
<title>Unbox · ${esc(channelLabel(r.channel))}</title>
<style>${CSS}</style>
</head>
<body>
<input type="radio" name="unbox-lang" id="lang-en"${lang === "en" ? " checked" : ""}>
<input type="radio" name="unbox-lang" id="lang-vi"${lang === "vi" ? " checked" : ""}>
<div class="lang-switch"><label for="lang-en">English</label><label for="lang-vi">Tiếng Việt</label></div>
<div class="report">
<div class="en" lang="en">${sheet(r, "en", opts)}</div>
<div class="vi" lang="vi">${sheet(r, "vi", opts)}</div>
</div>
<script>${PAGE_SCRIPT}</script>
</body>
</html>
`;
  return opts.orgLinks === false ? withoutOrgLinks(html) : html;
}

/**
 * One channel's headline and Keep lines in Vietnamese, as plain HTML for the side-by-side page.
 * The same sentences as the full report; nothing is computed here.
 */
export function channelSummaryVi(r: Report): string {
  const t = r.teardown;
  const items = r.keep.map((l) => {
    let text = l.text;
    try {
      text = lineText(l.id, l.text, t);
    } catch (err) {
      text = vietnameseWhenMissing(l.id, err, l.count);
    }
    if (l.count) {
      const [n, m] = l.count;
      text = text.replace(new RegExp(`\\s*\\(${n} of ${m}\\)`), "").replace(new RegExp(`, seen in ${n} of ${m}\\b[\\s\\S]*`), "").trim();
    }
    const count = l.count ? ` <b>${l.count[0]} trên ${l.count[1]}</b>` : "";
    return `<li>${esc(printedLine(l.id, text, "vi", t, l.note))}${count}</li>`;
  });
  return [`<p><b>${esc(headlineVi(r))}</b></p>`, items.length ? `<ul>${items.join("")}</ul>` : "<p>Chưa thấy mẫu rõ.</p>"].join("\n");
}
