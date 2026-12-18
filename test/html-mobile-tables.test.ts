// Fictional channels only. HTML tables must stay inside a horizontal scroll wrap on a 390px phone.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";
import { chromium } from "playwright-core";
import { buildReport } from "../src/report/build.ts";
import { renderHtml } from "../src/report/html.ts";
import { renderMarkdown, teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot } from "../src/types.ts";

const NOW = Date.parse("2026-12-01T00:00:00Z");
const example = (name: string) => JSON.parse(readFileSync(`examples/channels/${name}.json`, "utf8")) as ChannelSnapshot;

const reportHtml = () => {
  const teardown = teardownChannel(example("outliers-channel"), { now: NOW });
  return renderHtml(buildReport(teardown), { markdown: renderMarkdown(teardown) });
};

const enOf = (html: string) => html.slice(html.indexOf('<div class="en"'), html.indexOf('<div class="vi"'));
const viOf = (html: string) => html.slice(html.indexOf('<div class="vi"'));

function assertTablesWrapped(html: string, label: string): void {
  const tables = html.match(/<table\b/g) ?? [];
  assert.ok(tables.length > 0, `${label} report has at least one table`);
  const wrapped = html.match(/<div class="table-wrap"><table\b/g) ?? [];
  assert.equal(wrapped.length, tables.length, `${label}: every table is inside .table-wrap`);
  assert.doesNotMatch(html, /(?<!<div class="table-wrap">)<table\b/, `${label}: no bare table`);
}

test("English and Vietnamese HTML wrap every table and include mobile overflow CSS", () => {
  const html = reportHtml();
  assertTablesWrapped(enOf(html), "English");
  assertTablesWrapped(viOf(html), "Vietnamese");
  assert.match(html, /\.table-wrap\{[^}]*overflow-x:\s*auto/);
  assert.match(html, /\.table-wrap\{[^}]*-webkit-overflow-scrolling:\s*touch/);
  assert.match(html, /\.table-wrap\{[^}]*max-width:\s*100%/);
  assert.match(html, /@media \(max-width: 600px\)/);
  const mobile = html.match(/@media \(max-width: 600px\)\{[\s\S]*?\n\}/)?.[0] ?? html.match(/@media \(max-width: 600px\)\{[^}]+\}/)?.[0] ?? "";
  assert.match(mobile, /padding/);
  assert.match(mobile, /pre/);
  assert.match(mobile, /table/);
  assert.match(mobile, /minmax\(\s*0\s*,\s*1fr\s*\)/);
  assert.match(mobile, /min-width:\s*0/);
});

test("at 390px with every details open, EN and VI reports do not overflow the page", { timeout: 60_000 }, async () => {
  const html = reportHtml();
  const dir = mkdtempSync(join(tmpdir(), "unbox-html-mobile-"));
  const file = join(dir, "report.html");
  writeFileSync(file, html);
  const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--no-sandbox"] });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(pathToFileURL(file).href);
    await page.evaluate(() => {
      for (const details of document.querySelectorAll("details")) details.open = true;
    });
    const measure = async () =>
      page.evaluate(() => {
        const cards = [...document.querySelectorAll(".col, .fig, .chart, pre")].filter((el) => (el as HTMLElement).offsetParent !== null);
        const cardRight = Math.max(0, ...cards.map((el) => el.getBoundingClientRect().right));
        return {
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          cardRight,
        };
      });
    const en = await measure();
    assert.ok(en.scrollWidth <= 390, `English scrollWidth ${en.scrollWidth} at ${en.innerWidth}px`);
    assert.ok(en.cardRight <= 390, `English card right ${en.cardRight} at ${en.innerWidth}px`);
    await page.locator('label[for="lang-vi"]').click();
    const vi = await measure();
    assert.ok(vi.scrollWidth <= 390, `Vietnamese scrollWidth ${vi.scrollWidth} at ${vi.innerWidth}px`);
    assert.ok(vi.cardRight <= 390, `Vietnamese card right ${vi.cardRight} at ${vi.innerWidth}px`);
  } finally {
    await browser.close();
  }
});
