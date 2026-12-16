import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { runExtensionBreakdown, snapshotBreakdownInput } from "../extension/run.ts";
import { runBreakdownCommand } from "../src/breakdown-run.ts";
import { unlock, unlockVi } from "../src/report/unlock.ts";
import type { ChannelSnapshot } from "../src/types.ts";
import { ensureExtensionBuild } from "./extension-build.ts";

const snapshot = JSON.parse(readFileSync("examples/channels/outliers-channel.json", "utf8")) as ChannelSnapshot;

describe("extension store packaging", { concurrency: 1 }, () => {
  it("keeps the CLI report and drops the org name from the extension report", async () => {
    const cliDir = mkdtempSync(join(tmpdir(), "unbox-store-cli-"));
    const extDir = mkdtempSync(join(tmpdir(), "unbox-store-ext-"));
    const previous = process.env.UNBOX_CACHE_DIR;
    try {
      process.env.UNBOX_CACHE_DIR = cliDir;
      const input = snapshotBreakdownInput(snapshot);
      const cli = await runBreakdownCommand(input);
      assert.ok(cli.reportPath);
      const cliHtml = readFileSync(cli.reportPath, "utf8");
      assert.match(cliHtml, /<a href="https:\/\/github\.com\/udify-hq\/unbox-channel" rel="noopener noreferrer">Unbox<\/a>/);
      assert.match(unlock("no-dates"), /Set YOUTUBE_API_KEY \(free\) to read exact dates: https:\/\/github\.com\/udify-hq\/unbox-channel#try-it/);
      assert.match(unlockVi("few-dated"), /https:\/\/github\.com\/udify-hq\/unbox-channel#try-it/);

      process.env.UNBOX_CACHE_DIR = extDir;
      const ext = await runExtensionBreakdown({
        snapshot,
        now: input.now,
        cache: false,
        imageFetcher: null,
        fetcher: input.fetcher,
        openBrowser: input.openBrowser,
      });
      assert.equal(ext.status, 0, ext.stderr);
      assert.equal(/udify/i.test(ext.html ?? ""), false);
      assert.equal(/udify/i.test(ext.markdown ?? ""), false);
      assert.equal(/udify/i.test(ext.json ?? ""), false);
      assert.notEqual(ext.html, cliHtml);
    } finally {
      if (previous === undefined) delete process.env.UNBOX_CACHE_DIR;
      else process.env.UNBOX_CACHE_DIR = previous;
      rmSync(cliDir, { recursive: true, force: true });
      rmSync(extDir, { recursive: true, force: true });
    }
  });

  it("ships the approved icons and no org name in the built extension", () => {
    ensureExtensionBuild();
    for (const size of [16, 32, 48, 128]) {
      const approved = readFileSync(`design/store/icon-${size}.png`);
      const built = readFileSync(`dist-extension/chromium/icon-${size}.png`);
      assert.equal(built.equals(approved), true, `icon-${size}.png`);
    }
    let found = "";
    try {
      found = execFileSync("grep", ["-ri", "udify", "dist-extension/chromium"], { encoding: "utf8" });
    } catch (err) {
      const failed = err as { status?: number; stdout?: string };
      if (failed.status !== 1) throw err;
      found = failed.stdout ?? "";
    }
    assert.equal(found.trim(), "");
  });

  it("publishes the privacy policy with the Pages actions", () => {
    const workflow = readFileSync(".github/workflows/pages.yml", "utf8");
    assert.match(workflow, /branches: \[main\]/);
    assert.match(workflow, /actions\/upload-pages-artifact/);
    assert.match(workflow, /actions\/deploy-pages/);
    assert.match(workflow, /design\/store\/privacy-policy\.html/);
    assert.match(workflow, /privacy\.html/);
    assert.equal(workflow.includes("docs/"), false);
    const policy = statSync("design/store/privacy-policy.html");
    assert.equal(policy.isFile(), true);
  });
});
