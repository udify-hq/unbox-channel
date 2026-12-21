// Fictional channels only. Loads the built extension into Chrome, the way a store reviewer does.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, it } from "node:test";
import { chromium, type BrowserContext } from "playwright-core";
import { buildReport } from "../src/report/build.ts";
import { renderHtml } from "../src/report/html.ts";
import { channelDna, shareSummary } from "../src/signals/channel-dna.ts";
import { renderMarkdown, teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot } from "../src/types.ts";
import { ensureExtensionBuild } from "./extension-build.ts";

const NOW = Date.parse("2026-12-01T00:00:00Z");
const EXT = resolve("dist-extension/chromium");

function fictionalTeardown() {
  const snapshot = JSON.parse(readFileSync("examples/channels/outliers-channel.json", "utf8")) as ChannelSnapshot;
  return teardownChannel(snapshot, { now: NOW });
}

async function withExtension(run: (context: BrowserContext, id: string) => Promise<void>): Promise<void> {
  ensureExtensionBuild();
  const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "unbox-ext-")), {
    channel: "chrome",
    headless: true,
    args: [
      "--no-sandbox",
      `--disable-extensions-except=${EXT}`,
      `--load-extension=${EXT}`,
      // Branded Chrome ignores --load-extension unless this feature is off. Chrome for Testing loads it either way.
      "--disable-features=DisableLoadExtensionCommandLineSwitch",
    ],
  });
  try {
    let worker = context.serviceWorkers()[0];
    // Chrome starts the worker only when the whole manifest is valid. An invalid manifest means no worker.
    worker ??= await context.waitForEvent("serviceworker", { timeout: 15_000 }).catch(() => undefined);
    assert.ok(worker, "Chrome did not load the built extension (no service worker started)");
    await run(context, new URL(worker.url()).host);
  } finally {
    await context.close();
  }
}

describe("built extension in Chrome", { concurrency: 1 }, () => {
  it("loads, so the toolbar button and side panel exist", { timeout: 90_000 }, async () => {
    await withExtension(async (context, id) => {
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("pageerror", (err) => errors.push(err.message));
      await page.goto(`chrome-extension://${id}/panel.html`);
      await page.locator("#run").waitFor();
      assert.equal(await page.locator("#run").isDisabled(), false);
      await page.goto(`chrome-extension://${id}/options.html`);
      await page.locator("body").waitFor();
      assert.deepEqual(errors, []);
    });
  });

  it("runs the saved report's copy script inside the side panel", { timeout: 90_000 }, async () => {
    const teardown = fictionalTeardown();
    const html = renderHtml(buildReport(teardown), { markdown: renderMarkdown(teardown) });
    const expected = shareSummary(channelDna(teardown), "en");
    await withExtension(async (context, id) => {
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("console", (msg) => {
        if (msg.type() === "error") errors.push(msg.text());
      });
      await page.goto(`chrome-extension://${id}/panel.html`);
      await page.evaluate(
        (report) => (globalThis as unknown as { chrome: { storage: { local: { set(v: unknown): Promise<void> } } } }).chrome.storage.local.set({ savedReport: report }),
        { html, markdown: "# Fictional", json: "{}", channel: "@fictional-outliers" },
      );
      await page.reload();
      const frame = page.frameLocator("#report");
      await frame.locator(".en [data-dna-copy]").click();
      await frame.locator(".en [data-dna-copy]", { hasText: "Copied" }).waitFor({ timeout: 10_000 });
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), expected);
      assert.equal(errors.some((line) => /Content Security Policy|inline script/i.test(line)), false, errors.join("\n"));
    });
  });

  it("opens See full report in a tab where the report's script runs", { timeout: 90_000 }, async () => {
    const teardown = fictionalTeardown();
    const html = renderHtml(buildReport(teardown), { markdown: renderMarkdown(teardown) });
    await withExtension(async (context, id) => {
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
      const page = await context.newPage();
      await page.goto(`chrome-extension://${id}/panel.html`);
      await page.evaluate(
        (report) => (globalThis as unknown as { chrome: { storage: { local: { set(v: unknown): Promise<void> } } } }).chrome.storage.local.set({ savedReport: report }),
        { html, markdown: "# Fictional", json: "{}", channel: "@fictional-outliers" },
      );
      await page.reload();
      await page.frameLocator("#report").locator(".en [data-dna-copy]").waitFor();
      const [tab] = await Promise.all([context.waitForEvent("page"), page.locator("#open").click()]);
      await tab.locator(".en [data-dna-copy]").click();
      await tab.locator(".en [data-dna-copy]", { hasText: "Copied" }).waitFor({ timeout: 10_000 });
    });
  });
});
