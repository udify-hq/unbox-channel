// Fictional channels only. The full-report tab carries its own Download menu: .md, .json, .pdf and .html.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, it } from "node:test";
import { chromium } from "playwright-core";
import { buildReport } from "../src/report/build.ts";
import { renderHtml } from "../src/report/html.ts";
import { renderMarkdown, teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot } from "../src/types.ts";
import { withDownloadMenu } from "../extension/full-report.ts";

const NOW = Date.parse("2026-12-01T00:00:00Z");

function files() {
  const snapshot = JSON.parse(readFileSync("examples/channels/outliers-channel.json", "utf8")) as ChannelSnapshot;
  const teardown = teardownChannel(snapshot, { now: NOW });
  const html = renderHtml(buildReport(teardown), { markdown: renderMarkdown(teardown), surface: "extension" });
  // A line that would close an inline script if it were not escaped.
  const markdown = `${renderMarkdown(teardown)}\nFictional note </script><b>not markup</b>\n`;
  return { html, markdown, json: JSON.stringify({ channel: "fictional", note: "</script>" }) };
}

describe("full report download menu", () => {
  it("adds a closed Download menu with .md, .json, .pdf and .html, hidden when printed", () => {
    const page = withDownloadMenu(files());
    assert.match(page, /<details class="unbox-dl">/);
    assert.doesNotMatch(page, /<details class="unbox-dl"[^>]*\sopen/);
    for (const kind of ["md", "json", "pdf", "html"]) assert.match(page, new RegExp(`data-unbox-file="${kind}">\\.${kind}<`));
    assert.match(page, /@media print\{\.unbox-dl\{display:none !important\}\}/);
    assert.equal(page.match(/<\/script>/gi)?.length, (files().html.match(/<\/script>/gi)?.length ?? 0) + 2);
  });

  it("downloads each file from the full report page and prints for .pdf", { timeout: 60_000 }, async () => {
    const input = files();
    const dir = mkdtempSync(join(tmpdir(), "unbox-full-dl-"));
    const file = join(dir, "report.html");
    writeFileSync(file, withDownloadMenu(input));
    const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--no-sandbox"] });
    try {
      const page = await (await browser.newContext({ acceptDownloads: true })).newPage();
      await page.goto(pathToFileURL(file).href);
      const read = async (kind: string): Promise<{ name: string; body: string }> => {
        await page.locator(".unbox-dl summary").click();
        const [download] = await Promise.all([page.waitForEvent("download"), page.locator(`[data-unbox-file="${kind}"]`).click()]);
        const path = await download.path();
        return { name: download.suggestedFilename(), body: readFileSync(path, "utf8") };
      };
      const md = await read("md");
      assert.equal(md.name, "unbox-breakdown.md");
      assert.equal(md.body, input.markdown);
      assert.equal(await page.locator(".unbox-dl").evaluate((node) => (node as HTMLDetailsElement).open), false);
      const json = await read("json");
      assert.equal(json.name, "unbox-breakdown.json");
      assert.equal(json.body, input.json);

      await page.locator('label[for="lang-vi"]').click();
      const html = await read("html");
      assert.equal(html.name, "unbox-breakdown.html");
      assert.match(html.body, /id="lang-vi" checked/);
      assert.doesNotMatch(html.body, /id="lang-en" checked/);
      assert.equal(html.body.includes("unbox-dl"), false);

      await page.evaluate(() => {
        window.print = () => {
          document.documentElement.dataset.printed = "1";
        };
      });
      await page.locator(".unbox-dl summary").click();
      await page.locator('[data-unbox-file="pdf"]').click();
      assert.equal(await page.locator("html").getAttribute("data-printed"), "1");
      await page.emulateMedia({ media: "print" });
      assert.equal(await page.locator(".unbox-dl").evaluate((node) => getComputedStyle(node).display), "none");
    } finally {
      await browser.close();
    }
  });

  it("adds .html to the panel menu and gives the full-report tab the menu", () => {
    const panel = readFileSync("extension/panel.html", "utf8");
    const source = readFileSync("extension/panel.ts", "utf8");
    assert.match(panel, /id="html">\.html</);
    assert.match(source, /\$\{reportFileBase\(saved\)\}\.html/);
    assert.match(source, /withDownloadMenu\(/);
  });
});
