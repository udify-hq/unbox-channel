// Fictional channel only (examples/channels/outliers-channel.json).
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { markdownOf } from "../extension/panel.ts";
import { htmlToMarkdown, reportMarkdown } from "../extension/report-markdown.ts";
import { loadSnapshot } from "../src/ingest/files.ts";
import { buildReport } from "../src/report/build.ts";
import { renderHtml } from "../src/report/html.ts";
import { renderMarkdown, teardownChannel } from "../src/teardown.ts";

const snapshot = loadSnapshot("examples/channels/outliers-channel.json");
const teardown = teardownChannel(snapshot, { now: Date.parse(snapshot.fetchedAt ?? "2026-11-30T00:00:00Z") });
const markdown = renderMarkdown(teardown);
const html = renderHtml(buildReport(teardown), { markdown, lang: "vi", surface: "extension" });

describe("the .md download follows the report the panel shows", () => {
  it("writes the Vietnamese report when the panel is in Vietnamese, with no CLI lines", () => {
    const vi = reportMarkdown(html, "vi");
    assert.match(vi, /^Unbox · mổ xẻ kênh · /);
    assert.match(vi, /\n## Tóm tắt\n/);
    assert.match(vi, /\n\| # \| Tiêu đề \| Lượt xem/);
    assert.doesNotMatch(vi, /## Summary|--drop|Channel teardown|●|<\w/);
    const en = reportMarkdown(html, "en");
    assert.match(en, /\n## In short\n/);
    assert.doesNotMatch(en, /Tóm tắt/);
  });

  it("keeps the engine's Markdown for a video report and for a report saved without language parts", () => {
    assert.equal(markdownOf({ html, markdown: "# Mổ xẻ video\n", video: "fict0000001" }, "vi"), "# Mổ xẻ video\n");
    assert.equal(markdownOf({ html: "<html><body><p>old</p></body></html>", markdown: "# Old\n" }, "vi"), "# Old\n");
    assert.match(markdownOf({ html, markdown }, "vi"), /## Tóm tắt/);
  });

  it("turns headings, lists, tables and links into Markdown", () => {
    const md = htmlToMarkdown('<h2>A &amp; B</h2><p>One <b>two</b> <a href="https://www.youtube.com/watch?v=fict0000001">three</a></p><ul><li>x</li><li>y</li></ul><table><tr><th>T</th><th>V</th></tr><tr><td>a|b</td><td>1</td></tr></table>');
    assert.equal(md, "## A & B\n\nOne **two** [three](https://www.youtube.com/watch?v=fict0000001)\n\n- x\n- y\n\n| T | V |\n|---|---|\n| a\\|b | 1 |\n");
  });
});

describe("one language switch in the panel", () => {
  it("hides the report's own switch inside the panel and keeps it in the full-report tab", async () => {
    const { inPanel } = await import("../extension/panel.ts");
    const shown = inPanel(html);
    assert.match(shown, /.lang-switch\{visibility:hidden !important\}<\/style><\/head>/);
    assert.match(html, /<div class="lang-switch">/);
    assert.doesNotMatch(html, /.lang-switch\{visibility:hidden !important\}/);
  });
});
