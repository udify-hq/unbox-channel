import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { chromium } from "playwright-core";
import { runBreakdownCommand } from "../src/breakdown-run.ts";
import type { ChannelSnapshot } from "../src/types.ts";
import { reportFromSnapshot, snapshotBreakdownInput } from "../extension/run.ts";
import { ensureExtensionBuild } from "./extension-build.ts";

const snapshot = JSON.parse(readFileSync("examples/channels/outliers-channel.json", "utf8")) as ChannelSnapshot;

async function cliReport(): Promise<{ html: string; markdown: string; json: string }> {
  const previous = process.env.UNBOX_CACHE_DIR;
  process.env.UNBOX_CACHE_DIR = mkdtempSync(join(tmpdir(), "unbox-extension-cli-parity-"));
  try {
    const run = await runBreakdownCommand(snapshotBreakdownInput(snapshot));
    assert.ok(run.reportPath);
    const jsonLine = run.stderr.split("\n").find((line) => line.startsWith("Breakdown: "));
    assert.ok(jsonLine);
    return {
      html: readFileSync(run.reportPath, "utf8"),
      markdown: run.stdout,
      json: readFileSync(jsonLine.slice("Breakdown: ".length), "utf8"),
    };
  } finally {
    if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
    else process.env.UNBOX_CACHE_DIR = previous;
  }
}

describe("extension report parity", { concurrency: 1 }, () => {
  it("matches the HTML, Markdown and JSON that breakdown --from writes for the same snapshot", { timeout: 180_000 }, async () => {
    const cli = await cliReport();
    const extension = await reportFromSnapshot(snapshot);
    assert.equal(extension.html, cli.html);
    assert.equal(extension.markdown, cli.markdown);
    assert.equal(extension.json, cli.json);
    assert.equal(extension.html.includes("Next Video Blueprint"), true);
    assert.equal(extension.html.includes("<img"), false);
    assert.equal(extension.html.includes("i.ytimg.com"), false);
    assert.equal(extension.markdown.includes("## Your channel"), false);
  });

  it("matches again when a headless browser runs the bundled engine", { timeout: 180_000 }, async () => {
    ensureExtensionBuild();
    const nodeReport = await reportFromSnapshot(snapshot);
    const bundle = readFileSync("dist-extension/test-bundle.js");
    const pageHtml = `<!DOCTYPE html><script type="application/json" id="snap">${JSON.stringify(snapshot).replaceAll("<", "\\u003c")}</script><pre id="out"></pre><script type="module">
      import { reportFromSnapshot } from "/test-bundle.js";
      const snapshot = JSON.parse(document.getElementById("snap").textContent);
      try {
        const result = await reportFromSnapshot(snapshot);
        document.documentElement.dataset.done = "1";
        document.getElementById("out").textContent = JSON.stringify(result);
      } catch (err) {
        document.documentElement.dataset.done = "error";
        document.getElementById("out").textContent = err && err.stack ? err.stack : String(err);
      }
    </script>`;
    const server = createServer((req, res) => {
      if (req.url === "/test-bundle.js") {
        res.setHeader("content-type", "text/javascript");
        res.end(bundle);
        return;
      }
      res.setHeader("content-type", "text/html");
      res.end(pageHtml);
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("no port");
    const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--no-sandbox"] });
    try {
      const page = await browser.newPage();
      const errors: string[] = [];
      page.on("pageerror", (err) => errors.push(String(err)));
      await page.goto(`http://127.0.0.1:${address.port}/`);
      await page.waitForFunction(() => document.documentElement.dataset.done, null, { timeout: 120_000 });
      const done = await page.evaluate(() => document.documentElement.dataset.done);
      const text = await page.locator("#out").innerText();
      assert.equal(errors.join("\n"), "");
      assert.equal(done, "1", text);
      const browserReport = JSON.parse(text) as { html: string; markdown: string; json: string };
      assert.equal(browserReport.html, nodeReport.html);
      assert.equal(browserReport.markdown, nodeReport.markdown);
      assert.equal(browserReport.json, nodeReport.json);
    } finally {
      await browser.close();
      await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
    }
  });
});
