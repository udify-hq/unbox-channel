// Fictional text only. Used by Evidence (design/specs/2026-12-21-report-one-fact-once.md, #251)
// and the extension's channel compare (design/specs/2026-12-21-extension-compare-mine-video.md, #253).
import assert from "node:assert/strict";
import { test } from "node:test";
import { markdownToHtml } from "../src/report/markdown-html.ts";

test("draws headings, paragraphs, lists, tables and links, and escapes the rest", () => {
  const md = [
    "# Channel teardown: [Fictional <Harbour>](https://www.youtube.com/@fictional-harbour)",
    "",
    "Read from a saved file. Long-form videos counted: 27.",
    "Median length: 14:47.",
    "",
    "## Most viewed",
    "",
    "| Title | Views |",
    "|---|---|",
    "| Building a crystal set | 31,000 |",
    "| A \\| pipe & more | 900 |",
    "",
    "- Strongest title pattern: [-ing word] a […]",
    "- Upload cadence: `Weekly`",
    "",
    "1. 2026-09-07 · 31,000 views",
    "2. 2026-07-27 · 19,400 views",
    "",
    "[bad](javascript:alert(1)) <script>x</script>",
  ].join("\n");
  const html = markdownToHtml(md);
  assert.match(html, /<h3>Channel teardown: <a href="https:\/\/www\.youtube\.com\/@fictional-harbour" target="_blank" rel="noopener">Fictional &lt;Harbour&gt;<\/a><\/h3>/);
  assert.match(html, /<p>Read from a saved file\. Long-form videos counted: 27\.<br>Median length: 14:47\.<\/p>/);
  assert.match(html, /<h4>Most viewed<\/h4>/);
  assert.match(html, /<table><thead><tr><th>Title<\/th><th>Views<\/th><\/tr><\/thead><tbody><tr><td>Building a crystal set<\/td><td>31,000<\/td><\/tr><tr><td>A \| pipe &amp; more<\/td><td>900<\/td><\/tr><\/tbody><\/table>/);
  assert.match(html, /<ul><li>Strongest title pattern: \[-ing word\] a \[…\]<\/li><li>Upload cadence: <code>Weekly<\/code><\/li><\/ul>/);
  assert.match(html, /<ol><li>2026-09-07 · 31,000 views<\/li><li>2026-07-27 · 19,400 views<\/li><\/ol>/);
  assert.doesNotMatch(html, /<script>|javascript:/);
  assert.match(html, /bad &lt;script&gt;x&lt;\/script&gt;/);
  assert.doesNotMatch(html, /\|---|^## |^# /m);
});

test("keeps a heading level offset and drops empty input", () => {
  assert.equal(markdownToHtml("", { headingOffset: 1 }), "");
  assert.equal(markdownToHtml("## Limits", { headingOffset: 1 }), "<h3>Limits</h3>");
});

test("links only to YouTube, so a title someone else wrote cannot add a link elsewhere", () => {
  const html = markdownToHtml("Video: [Fictional](https://www.youtube.com/watch?v=fict0000001) and [x](https://example.com/page)");
  assert.match(html, /<a href="https:\/\/www\.youtube\.com\/watch\?v=fict0000001"/);
  assert.doesNotMatch(html, /example\.com/);
  assert.match(html, / and x<\/p>/);
});
