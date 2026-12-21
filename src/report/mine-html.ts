/**
 * "Your channel" / "Kênh của bạn" in the HTML report (R9, amended 2026-12-21).
 * Drawn only from the MineComparison the breakdown already computed: no number is made here.
 * Rows with nothing measured are named in one line, not drawn.
 */
import type { MineComparison, MineRow, MineVerdict } from "../signals/mine.ts";
import { LINE_LABEL } from "./wording.ts";

const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const VERDICT_VI: Record<MineVerdict, string> = {
  "looks alike": "trông giống",
  "shares the system": "cùng hệ thống",
  differs: "khác",
  "inside the reference range": "nằm trong khoảng của kênh tham chiếu",
  "same name": "trùng tên",
};

const SIGNAL_VI: Record<string, string> = {
  name: "Tên kênh",
  cadence: "Khoảng cách giữa hai lần đăng (trung vị)",
  length: "Thời lượng (trung vị)",
  "title-frame": "Khung tiêu đề",
  "beat-order": "Thứ tự các đoạn",
  openings: "Cách mở đầu",
  "late-turn": "Điểm ngoặt cuối video",
};

function clock(seconds: number): string {
  const rounded = Math.round(seconds);
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor((rounded % 3600) / 60);
  const secs = String(rounded % 60).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${secs}` : `${minutes}:${secs}`;
}

function quotedPattern(range: string | undefined): string | undefined {
  return /^"(.+)", seen in /.exec(range ?? "")?.[1];
}

function labelVi(row: MineRow): string {
  if (row.signal === "title-trait") {
    const id = row.id.slice("mine:trait:".length);
    return Object.prototype.hasOwnProperty.call(LINE_LABEL, id) ? LINE_LABEL[id as keyof typeof LINE_LABEL] : "Đặc điểm tiêu đề";
  }
  return SIGNAL_VI[row.signal] ?? row.text;
}

/** The reference and the user cells, in Vietnamese, from the row's numbers. */
function cellsVi(row: MineRow, unit: "titles" | "videos"): [string, string] {
  const verdict = row.verdict ? ` · ${VERDICT_VI[row.verdict]}` : "";
  const noun = unit === "titles" ? "tiêu đề" : "video";
  if (row.signal === "name") return [row.referenceRange ?? "", `${row.verdict === "same name" ? row.referenceRange ?? "" : (row.userText ?? "").replace(/ · differs$/, "")}${verdict}`];
  if (row.signal === "cadence" && row.rangeLow !== undefined && row.rangeHigh !== undefined && row.userValue !== undefined) {
    return [`${Math.round(row.rangeLow)} đến ${Math.round(row.rangeHigh)} ngày`, `${Math.round(row.userValue)} ngày${verdict}`];
  }
  if (row.signal === "length" && row.rangeLow !== undefined && row.rangeHigh !== undefined && row.userValue !== undefined) {
    return [`${clock(row.rangeLow)} đến ${clock(row.rangeHigh)}`, `${clock(row.userValue)}${verdict}`];
  }
  const pattern = quotedPattern(row.referenceRange);
  const ref = row.referenceSeen !== undefined && row.referenceOf !== undefined ? `${pattern ? `"${pattern}", ` : ""}${row.referenceSeen} trên ${row.referenceOf} ${noun}` : "";
  const user = row.userSeen !== undefined && row.userOf !== undefined ? `${row.userSeen} trên ${row.userOf} ${noun}${verdict}` : "";
  return [ref, user];
}

function unitOf(row: MineRow): "titles" | "videos" {
  return /\btitles\b/.test(row.referenceRange ?? row.userText ?? "") ? "titles" : "videos";
}

function channelLink(mine: MineComparison): string {
  const name = mine.handle ? `${mine.title} (@${mine.handle.replace(/^@/, "")})` : mine.title;
  const href = mine.url ?? (mine.handle ? `https://www.youtube.com/@${mine.handle.replace(/^@/, "")}` : /^UC[\w-]{22}$/.test(mine.channelId) ? `https://www.youtube.com/channel/${mine.channelId}` : undefined);
  return href && /^https:\/\/(www\.)?youtube\.com\//.test(href) ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(name)}</a>` : esc(name);
}

function belowVi(sentence: string): string {
  const match = /^Not measured: (\d+) long-form videos?, (\d+) needed\./.exec(sentence);
  return match ? `Chưa đo: kênh của bạn có ${match[1]} video dài, cần ${match[2]}.` : "Chưa đo: kênh của bạn chưa đủ video dài để so.";
}

/** The section, or "" when no comparison was run. */
export function mineSection(mine: MineComparison | undefined, lang: "en" | "vi"): string {
  if (!mine) return "";
  const vi = lang === "vi";
  const heading = vi ? "Kênh của bạn" : "Your channel";
  const open = `<details class="section mine" id="mine-${lang}" open><summary><h2>${heading}</h2></summary>`;
  if (mine.rows.length === 0) {
    return `${open}<p>${channelLink(mine)}</p><p>${esc(vi ? belowVi(mine.notMeasured ?? "") : (mine.notMeasured ?? ""))}</p></details>`;
  }
  const shown = mine.rows.filter((row) => row.verdict !== undefined);
  const quiet = mine.rows.filter((row) => row.verdict === undefined);
  const head = vi ? "<tr><th>Hàng</th><th>Kênh này</th><th>Kênh của bạn</th></tr>" : "<tr><th>Row</th><th>This channel</th><th>Your channel</th></tr>";
  const rows = shown
    .map((row) => {
      if (vi) {
        const [ref, user] = cellsVi(row, unitOf(row));
        return `<tr><td>${esc(labelVi(row))}</td><td>${esc(ref)}</td><td>${esc(user)}</td></tr>`;
      }
      const label = row.signal === "name" ? "Channel name" : row.text;
      return `<tr><td>${esc(label)}</td><td>${esc(row.referenceRange ?? "")}</td><td>${esc(row.userText ?? "")}</td></tr>`;
    })
    .join("");
  const intro = vi
    ? "Mỗi hàng đặt kênh của bạn cạnh khoảng đo được ở kênh này. Đây không phải điểm số và không dự đoán lượt xem."
    : "Each row puts your channel next to the range measured on this channel. This is not a score and it does not predict views.";
  const quietNames = [...new Set(quiet.map((row) => (vi ? labelVi(row) : row.text)))];
  const quietLine = quietNames.length ? `<p class="small">${vi ? "Chưa đo ở đây" : "Not measured here"}: ${esc(quietNames.join(", "))}.</p>` : "";
  const table = rows ? `<div class="table-wrap"><table><thead>${head}</thead><tbody>${rows}</tbody></table></div>` : "";
  return `${open}<p>${channelLink(mine)}</p><p class="small">${intro}</p>${table}${quietLine}</details>`;
}
