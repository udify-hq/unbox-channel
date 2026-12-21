// Fictional channels only. Copy summary and PDF export on the HTML report and the extension panel.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, it } from "node:test";
import { chromium, type Browser, type Frame, type Page } from "playwright-core";
import { buildReport } from "../src/report/build.ts";
import { renderHtml } from "../src/report/html.ts";
import { buildBreakdown } from "../src/signals/breakdown.ts";
import { selectBreakdown } from "../src/signals/breakdown-selection.ts";
import { shareSummary, channelDna } from "../src/signals/channel-dna.ts";
import { buildChannelBlueprint } from "../src/signals/channel-blueprint.ts";
import { buildNextVideoBlueprint } from "../src/signals/next-video-blueprint.ts";
import { buildNextVideoIdeas } from "../src/signals/next-video-ideas.ts";
import { renderMarkdown, teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";
import { ensureExtensionBuild } from "./extension-build.ts";

const NOW = Date.parse("2026-12-01T00:00:00Z");
const example = (name: string) => JSON.parse(readFileSync(`examples/channels/${name}.json`, "utf8")) as ChannelSnapshot;

function reportHtml(): string {
  const teardown = teardownChannel(example("outliers-channel"), { now: NOW });
  return renderHtml(buildReport(teardown), { markdown: renderMarkdown(teardown) });
}

/** A fictional breakdown whose HTML report carries every copy button. */
function blueprintHtml(): string {
  const day = 86_400_000;
  const snapshot: ChannelSnapshot = {
    channel: { id: "UCfictionalBlueprint0001", title: "Fictional Blueprint Bench", handle: "fictional-blueprint-bench" },
    source: "file",
    fetchedAt: new Date(NOW).toISOString(),
    videos: Array.from({ length: 8 }, (_, i): Video => {
      const j = 7 - i;
      const segments = [
        { startSeconds: 0, text: j >= 5 ? "Why does this kettle click before the water boils?" : "Hey everyone, welcome back to the bench." },
        { startSeconds: 8, text: "Today the repair starts with the part that failed first." },
        { startSeconds: 16, text: "By the end you will see which screw holds the cover." },
        { startSeconds: 40, text: "The bench lamp stays on while the solder cools." },
      ];
      return {
        id: `blue${String(j).padStart(7, "0")}`,
        title: `Fixing the kettle ${j}`,
        durationSeconds: 480 + j * 30,
        views: j >= 5 ? 20_000 - j : 1_000 + j,
        publishedAt: new Date(NOW - (40 + 7 * i) * day).toISOString(),
        transcriptSegments: segments,
        transcript: segments.map((segment) => segment.text).join(" "),
        transcriptSource: "file",
        comments: ["How do I replace the kettle switch?", "How do I replace the kettle switch on an older model?"],
      };
    }),
  };
  const teardown = teardownChannel(snapshot, { now: NOW });
  const breakdown = buildBreakdown(snapshot, selectBreakdown(snapshot), {
    videos: snapshot.videos.map((video) => ({ videoId: video.id, segments: video.transcriptSegments ?? [] })),
  });
  const ideas = buildNextVideoIdeas(teardown, breakdown, {});
  breakdown.nextVideoIdeas = ideas;
  breakdown.nextVideoBlueprint = buildNextVideoBlueprint({ teardown, ideas, breakdown, snapshot });
  breakdown.channelBlueprint = buildChannelBlueprint({ teardown, ideas, breakdown, snapshot });
  return renderHtml(buildReport(teardown), { markdown: renderMarkdown(teardown), nextVideoIdeas: { ideas, breakdown } });
}

function summaries() {
  const teardown = teardownChannel(example("outliers-channel"), { now: NOW });
  const dna = channelDna(teardown);
  return { en: shareSummary(dna, "en"), vi: shareSummary(dna, "vi") };
}

function reportScript(html: string): string {
  const start = html.indexOf("<script>");
  const end = html.indexOf("</script>");
  assert.ok(start >= 0 && end > start);
  return html.slice(start + "<script>".length, end);
}

/**
 * The CSP Chrome gives report.html, the extension's sandbox page, without the sandbox directive,
 * which a meta tag cannot carry. The iframe's sandbox attribute stands in for it.
 * Manifest V3 refuses a script hash in extension_pages, so the built manifest must not have one.
 */
function reportPagePolicy(): string {
  const built = JSON.parse(readFileSync("dist-extension/chromium/manifest.json", "utf8")) as {
    sandbox?: { pages?: string[] };
    content_security_policy?: { extension_pages?: string; sandbox?: string };
  };
  assert.deepEqual(built.sandbox?.pages, ["report.html"]);
  assert.equal(/sha256-/.test(built.content_security_policy?.extension_pages ?? ""), false);
  const policy = built.content_security_policy?.sandbox ?? "";
  return policy
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part && !part.startsWith("sandbox"))
    .join("; ");
}

/** Download / Share is a closed menu at the top; open it, as a reader would, before clicking what is inside. */
async function openMenus(target: Page | Frame): Promise<void> {
  await target.evaluate(() => {
    for (const menu of document.querySelectorAll("details.report-menu")) (menu as HTMLDetailsElement).open = true;
  });
}

async function withReport(run: (page: Page, file: string) => Promise<void>): Promise<void> {
  const html = reportHtml();
  const dir = mkdtempSync(join(tmpdir(), "unbox-copy-"));
  const file = join(dir, "report.html");
  writeFileSync(file, html);
  const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--no-sandbox"] });
  try {
    const context = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"] });
    const page = await context.newPage();
    await page.goto(pathToFileURL(file).href);
    await openMenus(page);
    await run(page, file);
  } finally {
    await browser.close();
  }
}

describe("copy summary", { concurrency: 1 }, () => {
  it("copies the English plain-text summary and says Copied for about two seconds", { timeout: 60_000 }, async () => {
    const expected = summaries().en;
    assert.equal(expected.includes("<"), false);
    await withReport(async (page) => {
      await page.locator(".en [data-dna-copy]").click();
      await page.waitForFunction(() => document.querySelector(".en [data-dna-copy]")?.textContent === "Copied");
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), expected);
      await page.waitForTimeout(1700);
      assert.equal(await page.locator(".en [data-dna-copy]").textContent(), "Copied");
      await page.waitForTimeout(600);
      assert.equal(await page.locator(".en [data-dna-copy]").textContent(), "Copy summary");
    });
  });

  it("copies the Vietnamese plain-text summary and says Đã sao chép", { timeout: 60_000 }, async () => {
    const expected = summaries().vi;
    assert.match(expected, /DNA kênh/);
    assert.equal(expected.includes("<"), false);
    await withReport(async (page) => {
      await page.locator('label[for="lang-vi"]').click();
      await page.locator(".vi [data-dna-copy]").click();
      await page.waitForFunction(() => document.querySelector(".vi [data-dna-copy]")?.textContent === "Đã sao chép");
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), expected);
    });
  });

  it("falls back to a temporary textarea when the clipboard API is missing or rejects", { timeout: 60_000 }, async () => {
    const expected = summaries().en;
    const html = reportHtml();
    const script = reportScript(html);
    assert.match(script, /writeText/);
    assert.match(script, /execCommand\("copy"\)/);
    assert.match(script, /textarea/);
    assert.match(script, /setSelectionRange|select\(/);

    const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--no-sandbox"] });
    try {
      const context = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"] });
      const page = await context.newPage();
      await page.addInitScript(() => {
        Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
      });
      const dir = mkdtempSync(join(tmpdir(), "unbox-copy-fallback-"));
      const file = join(dir, "report.html");
      writeFileSync(file, html);
      await page.goto(pathToFileURL(file).href);
      await openMenus(page);
      await page.locator(".en [data-dna-copy]").click();
      await page.waitForFunction(() => document.querySelector(".en [data-dna-copy]")?.textContent === "Copied");
      const reader = await context.newPage();
      await reader.goto("https://example.com");
      assert.equal(await reader.evaluate(() => navigator.clipboard.readText()), expected);

      const rejecting = await context.newPage();
      await rejecting.goto(pathToFileURL(file).href);
      await openMenus(rejecting);
      await rejecting.evaluate(() => {
        navigator.clipboard.writeText = () => Promise.reject(new Error("denied"));
      });
      await rejecting.locator('label[for="lang-vi"]').click();
      await rejecting.locator(".vi [data-dna-copy]").click();
      await rejecting.waitForFunction(() => document.querySelector(".vi [data-dna-copy]")?.textContent === "Đã sao chép");
      await reader.goto("https://example.com");
      assert.equal(await reader.evaluate(() => navigator.clipboard.readText()), summaries().vi);
    } finally {
      await browser.close();
    }
  });

  it("says the copy failed when the clipboard API is missing and the fallback fails", { timeout: 60_000 }, async () => {
    await withReport(async (page) => {
      await page.evaluate(() => {
        Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
        document.execCommand = () => false;
      });
      await page.locator(".en [data-dna-copy]").click();
      await page.waitForTimeout(100);
      assert.equal(await page.locator(".en [data-dna-copy]").textContent(), "Could not copy");
    });
  });

  it("says the copy failed when both the clipboard API and the fallback fail", { timeout: 60_000 }, async () => {
    await withReport(async (page) => {
      await page.evaluate(() => {
        navigator.clipboard.writeText = () => Promise.reject(new Error("denied"));
        document.execCommand = () => false;
      });
      await page.locator(".en [data-dna-copy]").click();
      await page.waitForTimeout(100);
      assert.equal(await page.locator(".en [data-dna-copy]").textContent(), "Could not copy");
      await page.locator('label[for="lang-vi"]').click();
      await page.evaluate(() => {
        navigator.clipboard.writeText = () => Promise.reject(new Error("denied"));
        document.execCommand = () => false;
      });
      await page.locator(".vi [data-dna-copy]").click();
      await page.waitForTimeout(100);
      assert.equal(await page.locator(".vi [data-dna-copy]").textContent(), "Không sao chép được");
    });
  });

  it("lets the extension's report page run the report copy script under its sandbox CSP", { timeout: 60_000 }, async () => {
    ensureExtensionBuild();
    const html = reportHtml();
    const csp = reportPagePolicy();
    assert.match(csp, /script-src 'self' 'unsafe-inline'/);
    assert.equal(reportScript(html).length > 0, true);

    const browser: Browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--no-sandbox"] });
    try {
      const context = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"] });
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("console", (msg) => {
        if (msg.type() === "error") errors.push(msg.text());
      });
      await page.goto("https://example.com");
      await page.evaluate(() => navigator.clipboard.writeText("seed-before-copy"));
      await page.setContent(`<!DOCTYPE html>
<meta http-equiv="Content-Security-Policy" content="${csp.replaceAll('"', "&quot;")}">
<iframe id="report" sandbox="allow-scripts allow-downloads allow-popups allow-popups-to-escape-sandbox"></iframe>`);
      await page.evaluate((report) => {
        (document.getElementById("report") as HTMLIFrameElement).srcdoc = report;
      }, html);
      const frame = page.frames().find((item) => item !== page.mainFrame());
      assert.ok(frame);
      // The srcdoc may still be loading, so click the menu as a reader would; the locator waits for it.
      await frame.locator(".en details.report-menu > summary").click();
      await frame.locator(".en [data-dna-copy]").click();
      await frame.waitForFunction(() => document.querySelector(".en [data-dna-copy]")?.textContent === "Copied");
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), summaries().en);
      assert.equal(errors.some((line) => /Content Security Policy|inline script/i.test(line)), false, errors.join("\n"));
    } finally {
      await browser.close();
    }
  });
});

describe("PDF export", { concurrency: 1 }, () => {
  it("offers Download PDF and Tải PDF on the HTML report and prints the active language", { timeout: 60_000 }, async () => {
    const html = reportHtml();
    const english = html.split('<div class="vi"')[0] ?? "";
    const vietnamese = html.split('<div class="vi"')[1] ?? "";
    assert.match(english, /data-print-pdf[^>]*>Download PDF</);
    assert.match(vietnamese, /data-print-pdf[^>]*>Tải PDF</);
    assert.match(reportScript(html), /window\.print\(/);
    assert.match(reportScript(html), /data-print-pdf/);

    const print = html.match(/@media print\{([\s\S]*?)\n\}/)?.[1] ?? "";
    assert.match(print, /print-color-adjust:\s*exact/);
    assert.match(print, /break-inside:\s*avoid/);
    assert.match(print, /\.lang-switch/);
    assert.match(print, /\.top-row,[^{]*button\{display:none !important\}/);
    assert.match(print, /details,details>\*\{display:block !important\}/);
    assert.match(print, /#lang-en:checked ~ \.report \.vi\{display:none !important\}/);
    assert.match(print, /#lang-vi:checked ~ \.report \.en\{display:none !important\}/);
    assert.match(print, /Noto Sans|DejaVu Sans/);

    await withReport(async (page) => {
      await page.evaluate(() => {
        window.print = () => {
          document.documentElement.dataset.printed = "1";
        };
      });
      await page.locator(".en [data-print-pdf]").click();
      assert.equal(await page.locator("html").getAttribute("data-printed"), "1");
      await page.emulateMedia({ media: "print" });
      const enPrint = await page.evaluate(() => {
        const vi = document.querySelector(".vi") as HTMLElement | null;
        const lang = document.querySelector(".lang-switch") as HTMLElement | null;
        const button = document.querySelector(".en [data-print-pdf]") as HTMLElement | null;
        const closed = document.querySelector(".en details.evidence-block, .en details.section") as HTMLDetailsElement | null;
        if (closed) closed.open = false;
        return {
          viHidden: !vi || getComputedStyle(vi).display === "none",
          langHidden: !lang || getComputedStyle(lang).display === "none",
          buttonHidden: !button || getComputedStyle(button).display === "none",
          detailsShown: !closed || getComputedStyle(closed).display !== "none",
          bodyFont: getComputedStyle(document.body).fontFamily,
        };
      });
      assert.equal(enPrint.viHidden, true);
      assert.equal(enPrint.langHidden, true);
      assert.equal(enPrint.buttonHidden, true);
      assert.equal(enPrint.detailsShown, true);
      assert.match(enPrint.bodyFont, /Noto Sans|DejaVu Sans|Segoe UI|system-ui/);

      await page.emulateMedia({ media: "screen" });
      await page.locator('label[for="lang-vi"]').click();
      await page.evaluate(() => {
        window.print = () => {
          document.documentElement.dataset.printed = "vi";
        };
      });
      await page.locator(".vi [data-print-pdf]").click();
      assert.equal(await page.locator("html").getAttribute("data-printed"), "vi");
      await page.emulateMedia({ media: "print" });
      const viPrint = await page.evaluate(() => {
        const en = document.querySelector(".en") as HTMLElement | null;
        const heading = document.querySelector(".vi h1") as HTMLElement | null;
        return {
          enHidden: !en || getComputedStyle(en).display === "none",
          heading: heading?.textContent ?? "",
        };
      });
      assert.equal(viPrint.enHidden, true);
      assert.ok(viPrint.heading.length > 0);
    });
  });

  it("leaves the Download PDF button out of the extension report, whose panel menu has .pdf", () => {
    const teardown = teardownChannel(example("outliers-channel"), { now: NOW });
    const extension = renderHtml(buildReport(teardown), { markdown: renderMarkdown(teardown), surface: "extension" });
    assert.doesNotMatch(extension, /<button[^>]*data-print-pdf/);
    assert.equal(extension.includes('class="report-actions"'), false);
    assert.match(reportHtml(), /data-print-pdf/);
  });

  it("adds a PDF item to the extension download menu and prints a full report window", () => {
    const panel = readFileSync("extension/panel.html", "utf8");
    const source = readFileSync("extension/panel.ts", "utf8");
    assert.match(panel, /id="pdf"/);
    assert.match(panel, /id="pdf">\.pdf</);
    assert.equal(/Download PDF|Tải PDF/.test(panel + source), false);
    assert.match(source, /#pdf/);
    assert.match(source, /print\(/);
    assert.equal(panel.includes(">.md<"), true);
    assert.equal(panel.includes(">.json<"), true);
    const reference = readFileSync("docs/reference.md", "utf8");
    assert.match(reference, /PDF/);
    assert.equal(/udify/i.test(panel + source), false);
  });
});

async function clickCopyButtons(page: Page, lang: "en" | "vi"): Promise<number> {
  const sheet = lang === "vi" ? ".vi" : ".en";
  const copied = lang === "vi" ? "Đã sao chép" : "Copied";
  const nextButtons = page.locator(`${sheet} [data-dna-copy], ${sheet} #next-${lang} [data-blueprint-copy]`);
  const channelButtons = page.locator(`${sheet} #channel-${lang} [data-blueprint-copy]`);
  let clicked = 0;
  const copyOne = async (button: ReturnType<Page["locator"]>) => {
    const target = await button.getAttribute("data-copy-target");
    const expected = target
      ? ((await page.locator(`#${target}`).textContent()) ?? "")
      : ((await page.locator(`${sheet} details.report-menu .dna-summary`).textContent()) ?? "");
    assert.ok(expected.length > 0);
    await button.click();
    await page.waitForFunction(
      ({ selector, label }) => document.querySelector(selector)?.textContent === label,
      { selector: target ? `${sheet} [data-copy-target="${target}"]` : `${sheet} [data-dna-copy]`, label: copied },
    );
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), expected);
    clicked += 1;
  };
  const nextCount = await nextButtons.count();
  for (let i = 0; i < nextCount; i++) await copyOne(nextButtons.nth(i));
  const channelCount = await channelButtons.count();
  for (let i = 0; i < channelCount; i++) await copyOne(channelButtons.nth(i));
  return clicked;
}

describe("every copy button", { concurrency: 1 }, () => {
  it("copies the summary, titles, prompts and channel blueprint in English and Vietnamese", { timeout: 90_000 }, async () => {
    const html = blueprintHtml();
    assert.match(html, /data-blueprint-copy/);
    assert.match(html, /Copy Video Production Prompt/);
    assert.match(html, /Sao chép prompt sản xuất video/);
    assert.match(html, /Copy A-to-Z Channel Blueprint Prompt/);
    const dir = mkdtempSync(join(tmpdir(), "unbox-copy-all-"));
    const file = join(dir, "report.html");
    writeFileSync(file, html);
    const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--no-sandbox"] });
    try {
      const context = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"] });
      const page = await context.newPage();
      await page.goto(pathToFileURL(file).href);
      await openMenus(page);
      const english = await clickCopyButtons(page, "en");
      assert.ok(english >= 6, `expected every English copy button, clicked ${english}`);
      await page.locator('label[for="lang-vi"]').click();
      const vietnamese = await clickCopyButtons(page, "vi");
      assert.equal(vietnamese, english);
    } finally {
      await browser.close();
    }
  });

  it("copies from the sandboxed report through the panel when the iframe cannot use the clipboard", { timeout: 90_000 }, async () => {
    ensureExtensionBuild();
    const html = blueprintHtml();
    const csp = reportPagePolicy();
    const panel = readFileSync("extension/panel.ts", "utf8");
    assert.match(panel, /unbox-report-copy/);
    assert.match(panel, /clipboard\.writeText/);
    assert.match(readFileSync("dist-extension/chromium/panel.js", "utf8"), /unbox-report-copy/);

    const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--no-sandbox"] });
    try {
      const context = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"] });
      const page = await context.newPage();
      await page.goto("https://example.com");
      await page.evaluate(() => navigator.clipboard.writeText("seed-before-copy"));
      await page.setContent(`<!DOCTYPE html>
<meta http-equiv="Content-Security-Policy" content="${csp.replaceAll('"', "&quot;")}">
<iframe id="report" sandbox="allow-scripts allow-downloads allow-popups allow-popups-to-escape-sandbox"></iframe>`);
      await page.evaluate(() => {
        const frame = document.getElementById("report") as HTMLIFrameElement;
        window.addEventListener("message", (event) => {
          const data = event.data as { type?: string; id?: string; text?: string };
          if (!data || data.type !== "unbox-report-copy" || typeof data.text !== "string" || typeof data.id !== "string") return;
          if (event.source !== frame.contentWindow) return;
          void navigator.clipboard.writeText(data.text).then(
            () => frame.contentWindow?.postMessage({ type: "unbox-report-copy-result", id: data.id, ok: true }, "*"),
            () => frame.contentWindow?.postMessage({ type: "unbox-report-copy-result", id: data.id, ok: false }, "*"),
          );
        });
      });
      await page.evaluate((report) => {
        (document.getElementById("report") as HTMLIFrameElement).srcdoc = report;
      }, html);
      await page.frameLocator("#report").locator(".en [data-dna-copy]").waitFor({ state: "attached" });
      const frame = page.frames().find((item) => item !== page.mainFrame());
      if (frame) await openMenus(frame);
      assert.ok(frame);
      await frame.evaluate(() => {
        Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
        document.execCommand = () => false;
      });
      const button = frame.locator(".en [data-blueprint-copy]").first();
      const target = await button.getAttribute("data-copy-target");
      assert.ok(target);
      const expected = (await frame.locator(`#${target}`).textContent()) ?? "";
      await button.click();
      await frame.waitForFunction(() => document.querySelector(".en [data-blueprint-copy]")?.textContent === "Copied");
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), expected);

      await frame.locator(".en [data-dna-copy]").click();
      await frame.waitForFunction(() => document.querySelector(".en [data-dna-copy]")?.textContent === "Copied");
      const summary = (await frame.locator(".en details.report-menu .dna-summary").textContent()) ?? "";
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), summary);
    } finally {
      await browser.close();
    }
  });
});
