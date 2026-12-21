/**
 * The .md download, written from the HTML report in the language the panel shows, so the file says
 * what the report says: the same sections, in the same order, with no CLI lines.
 * The report HTML is Unbox's own, so a small converter is enough. Nothing is computed here.
 */

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: " ", apos: "'" };

function decode(text: string): string {
  return text.replace(/&(#\d+|#x[\da-f]+|\w+);/gi, (all, name: string) => {
    if (ENTITIES[name] !== undefined) return ENTITIES[name]!;
    if (/^#x/i.test(name)) return String.fromCodePoint(parseInt(name.slice(2), 16));
    if (/^#\d/.test(name)) return String.fromCodePoint(Number(name.slice(1)));
    return all;
  });
}

/** The inside of the first element that opens with `open`, nested elements of the same tag included. */
export function innerOf(html: string, open: RegExp, tag = "div"): string | undefined {
  const start = html.search(open);
  if (start === -1) return undefined;
  const from = html.indexOf(">", start) + 1;
  const pattern = new RegExp(`<${tag}\\b|</${tag}>`, "gi");
  pattern.lastIndex = from;
  let depth = 1;
  for (let m = pattern.exec(html); m; m = pattern.exec(html)) {
    depth += m[0].startsWith("</") ? -1 : 1;
    if (depth === 0) return html.slice(from, m.index);
  }
  return html.slice(from);
}

function inline(html: string): string {
  return decode(
    html
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<a\b[^>]*href="(https?:[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_all, href: string, text: string) => {
        const label = text.replace(/<[^>]+>/g, "").trim();
        return label ? `[${label}](${decode(href)})` : "";
      })
      .replace(/<(b|strong)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_all, _tag, text: string) => {
        const inner = text.replace(/<[^>]+>/g, "").trim();
        return inner ? `**${inner}**` : "";
      })
      .replace(/<[^>]+>/g, ""),
  )
    .replace(/\s+/g, " ")
    .trim();
}

function table(html: string): string {
  const rows = [...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((row) => ({
    head: /<th\b/i.test(row[1]!),
    cells: [...row[1]!.matchAll(/<t([hd])\b[^>]*>([\s\S]*?)<\/t\1>/gi)].map((cell) => inline(cell[2]!).replace(/\|/g, "\\|")),
  }));
  if (rows.length === 0) return "";
  const width = Math.max(...rows.map((row) => row.cells.length));
  const line = (cells: string[]) => `| ${[...cells, ...Array(width - cells.length).fill("")].join(" | ")} |`;
  const out: string[] = [];
  const [first, ...rest] = rows;
  out.push(line(first!.cells), `|${Array(width).fill("---").join("|")}|`);
  for (const row of rest) out.push(line(row.cells));
  return `\n\n${out.join("\n")}\n\n`;
}

export function htmlToMarkdown(html: string): string {
  let text = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|svg|button|template|textarea|noscript|nav)\b[\s\S]*?<\/\1>/gi, "")
    // Hidden copies, the surface badge (the line repeats it) and the dot meter (the count follows it).
    .replace(/<pre\b[^>]*\shidden\b[^>]*>[\s\S]*?<\/pre>/gi, "")
    .replace(/<span class="surface">[^<]*<\/span>/gi, "")
    .replace(/<span class="dots[^"]*"[^>]*>[^<]*(?:<span class="off">[^<]*<\/span>)?<\/span>/gi, "")
    .replace(/<(input|img|meta|link)\b[^>]*>/gi, "")
    .replace(/<label\b[\s\S]*?<\/label>/gi, "")
    .replace(/<table\b[\s\S]*?<\/table>/gi, (all) => table(all));
  text = text
    .replace(/<summary\b[^>]*>([\s\S]*?)<\/summary>/gi, (_all, inner: string) => {
      const heading = /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/i.exec(inner);
      if (heading) return `\n\n${"#".repeat(Number(heading[1]))} ${inline(heading[2]!)}\n\n`;
      const said = inline(inner);
      return said ? `\n\n**${said.replace(/\*\*/g, "")}**\n\n` : "\n\n";
    })
    .replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_all, level: string, inner: string) => `\n\n${"#".repeat(Number(level))} ${inline(inner)}\n\n`)
    .replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_all, inner: string) => `\n- ${inline(inner)}\n`)
    .replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi, (_all, inner: string) => `\n\n\`\`\`\n${decode(inner.replace(/<[^>]+>/g, "")).trim()}\n\`\`\`\n\n`)
    .replace(/<(p|div|section|details|ul|ol|figure|figcaption|footer|header|blockquote)\b[^>]*>/gi, "\n\n")
    .replace(/<\/(p|div|section|details|ul|ol|figure|figcaption|footer|header|blockquote)>/gi, "\n\n");
  // What is left is inline markup inside a paragraph.
  const blocks = text.split(/\n{2,}/).map((block) => {
    if (/^\s*(#{1,6} |\| |```|- |\*\*)/.test(block) || block.includes("\n- ")) {
      return block
        .split("\n")
        .map((line) => (/^\s*(\||```)/.test(line) ? line.trim() : line.startsWith("- ") ? `- ${inline(line.slice(2))}` : inline(line)))
        .filter((line, i, all) => line !== "" || (i > 0 && all[i - 1] !== ""))
        .join("\n")
        .trim();
    }
    return inline(block);
  });
  // List items of one list sit on consecutive lines.
  return `${blocks.filter((block) => block !== "").join("\n\n").trim().replace(/^(- .*)\n\n(?=- )/gm, "$1\n")}\n`;
}

/** The report in one language as Markdown. A page with a single language (compare, video) is converted whole. */
export function reportMarkdown(html: string, lang: "en" | "vi"): string {
  const part = innerOf(html, new RegExp(`<div class="${lang}" lang="${lang}">`)) ?? innerOf(html, /<body\b[^>]*>/i, "body") ?? html;
  return htmlToMarkdown(part);
}
