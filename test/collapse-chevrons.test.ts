// Fictional channels only. Collapse chevrons sit on the heading row, and the date-key note prints once.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { buildReport } from "../src/report/build.ts";
import { renderHtml } from "../src/report/html.ts";
import { teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot } from "../src/types.ts";

const NOW = Date.parse("2026-12-01T00:00:00Z");
const NOTE = "Set YOUTUBE_API_KEY (free) to read exact dates";
const NOTE_VI = "Đặt YOUTUBE_API_KEY (miễn phí) để đọc ngày chính xác";

const enOf = (html: string) => html.slice(html.indexOf('<div class="en"'), html.indexOf('<div class="vi"'));
const viOf = (html: string) => html.slice(html.indexOf('<div class="vi"'));

function about(block: string, heading: string): string {
  const at = block.indexOf(`<h2>${heading}</h2>`);
  assert.ok(at >= 0, heading);
  return block.slice(at, block.indexOf("</details>", at));
}

test("every report summary hides the native marker and lines the chevron up with the heading", () => {
  const snapshot = JSON.parse(readFileSync("examples/channels/outliers-channel.json", "utf8")) as ChannelSnapshot;
  const html = renderHtml(buildReport(teardownChannel(snapshot, { now: NOW })));
  const css = html.slice(html.indexOf("<style>"), html.indexOf("</style>"));
  assert.match(css, /summary\{[^}]*list-style:none/);
  assert.match(css, /summary::-webkit-details-marker\{display:none\}/);
  assert.match(css, /summary\{[^}]*display:flex/);
  assert.match(css, /summary\{[^}]*align-items:center/);
  assert.match(css, /summary\{[^}]*justify-content:space-between/);
  assert.match(css, /summary::after\{/);
  assert.match(css, /details\[open\]>summary::after\{[^}]*transform:rotate/);
  assert.match(css, /summary h2,summary h3\{margin:0/);
  const print = css.match(/@media print\{([\s\S]*?)\n\}/)?.[1] ?? "";
  assert.match(print, /summary::after\{display:none !important\}/);

  const panel = readFileSync("extension/panel.html", "utf8");
  assert.match(panel, /summary\s*\{[^}]*list-style:\s*none/);
  assert.match(panel, /summary::-webkit-details-marker\s*\{\s*display:\s*none/);
  assert.match(panel, /#download summary\s*\{[^}]*display:\s*(?:inline-)?flex/);
  assert.match(panel, /summary::after/);
});

test("About these numbers prints the date-key note once", () => {
  const snapshot = JSON.parse(readFileSync("examples/channels/no-dates-channel.json", "utf8")) as ChannelSnapshot;
  const html = renderHtml(buildReport(teardownChannel(snapshot, { now: NOW })));
  const english = about(enOf(html), "About these numbers");
  const vietnamese = about(viOf(html), "Về các con số");
  assert.equal(english.split(NOTE).length - 1, 1, english);
  assert.equal(vietnamese.split(NOTE_VI).length - 1, 1, vietnamese);
  assert.match(english, /<b>Cadence<\/b>:[^<]*Set YOUTUBE_API_KEY/);
  assert.doesNotMatch(english, /<li>Set YOUTUBE_API_KEY/);
});
