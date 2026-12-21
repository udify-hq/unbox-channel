/**
 * The engine's own Markdown, drawn as HTML: headings, paragraphs, lists, pipe tables, YouTube links and inline code.
 * Every other character is escaped, so titles and comments written by other people stay text.
 * Used for Evidence in the HTML report and for the extension's channel compare page.
 */

const escapeHtml = (text: string): string =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** Inline Markdown: `code` and [text](https://…). Anything else is plain, escaped text. */
function inline(text: string): string {
  const out: string[] = [];
  const pattern = /`([^`]+)`|\[([^\]]+)\]\(([^\s()]*(?:\([^\s()]*\)[^\s()]*)*)\)/g;
  let at = 0;
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    out.push(escapeHtml(text.slice(at, match.index)));
    if (match[1] !== undefined) out.push(`<code>${escapeHtml(match[1])}</code>`);
    // The engine links only to YouTube. Any other link (for example inside a title someone else wrote) stays as its visible text.
    else if (/^https:\/\/(?:(?:www|m)\.)?(?:youtube\.com|youtu\.be)\//.test(match[3]!)) out.push(`<a href="${escapeHtml(match[3]!)}" target="_blank" rel="noopener">${escapeHtml(match[2]!)}</a>`);
    else out.push(escapeHtml(match[2]!));
    at = match.index + match[0].length;
  }
  out.push(escapeHtml(text.slice(at)));
  return out.join("");
}

/** Split one table row on unescaped pipes; "\|" stays a pipe inside a cell. */
function cells(row: string): string[] {
  const body = row.trim().replace(/^\|/, "").replace(/\|$/, "");
  return body.split(/(?<!\\)\|/).map((cell) => cell.trim().replace(/\\\|/g, "|"));
}

const isTableRule = (line: string): boolean => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(line);

export function markdownToHtml(markdown: string, options: { headingOffset?: number } = {}): string {
  const offset = options.headingOffset ?? 2;
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let paragraph: string[] = [];
  const flush = (): void => {
    if (paragraph.length) out.push(`<p>${paragraph.map(inline).join("<br>")}</p>`);
    paragraph = [];
  };
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!;
    if (!line.trim()) {
      flush();
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      flush();
      const level = Math.min(6, heading[1]!.length + offset);
      out.push(`<h${level}>${inline(heading[2]!)}</h${level}>`);
      continue;
    }
    if (line.trim().startsWith("|") && i + 1 < lines.length && isTableRule(lines[i + 1]!)) {
      flush();
      const head = cells(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i]!.trim().startsWith("|")) rows.push(cells(lines[i++]!));
      i -= 1;
      out.push(
        `<div class="table-wrap"><table><thead><tr>${head.map((cell) => `<th>${inline(cell)}</th>`).join("")}</tr></thead><tbody>${rows
          .map((row) => `<tr>${row.map((cell) => `<td>${inline(cell)}</td>`).join("")}</tr>`)
          .join("")}</tbody></table></div>`,
      );
      continue;
    }
    const bullet = /^\s*[-*]\s+(.*)$/.exec(line);
    const numbered = /^\s*\d+\.\s+(.*)$/.exec(line);
    if (bullet || numbered) {
      flush();
      const tag = bullet ? "ul" : "ol";
      const match = bullet ? /^\s*[-*]\s+(.*)$/ : /^\s*\d+\.\s+(.*)$/;
      const items: string[] = [];
      while (i < lines.length) {
        const item = match.exec(lines[i]!);
        if (item) items.push(item[1]!);
        else if (lines[i]!.startsWith("  ") && lines[i]!.trim() && items.length) items[items.length - 1] += `\n${lines[i]!.trim()}`;
        else break;
        i += 1;
      }
      i -= 1;
      out.push(`<${tag}>${items.map((item) => `<li>${item.split("\n").map(inline).join("<br>")}</li>`).join("")}</${tag}>`);
      continue;
    }
    paragraph.push(line);
  }
  flush();
  return out.join("");
}
