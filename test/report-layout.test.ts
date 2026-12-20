// Fictional channels only. The three report blocks stack full width, with a quick-jump bar.
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";
import { chromium } from "playwright-core";
import { buildReport } from "../src/report/build.ts";
import { renderHtml } from "../src/report/html.ts";
import { buildBreakdown } from "../src/signals/breakdown.ts";
import { selectBreakdown } from "../src/signals/breakdown-selection.ts";
import { buildChannelBlueprint } from "../src/signals/channel-blueprint.ts";
import { buildNextVideoBlueprint } from "../src/signals/next-video-blueprint.ts";
import { buildNextVideoIdeas } from "../src/signals/next-video-ideas.ts";
import { renderMarkdown, teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const NOW = Date.parse("2026-12-01T00:00:00Z");

/** A fictional breakdown with several playbook cards, so the inner grid has something to place. */
function reportHtml(): string {
  const day = 86_400_000;
  const snapshot: ChannelSnapshot = {
    channel: { id: "UCfictionalLayout000001", title: "Fictional Layout Bench", handle: "fictional-layout-bench" },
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
        id: `layo${String(j).padStart(7, "0")}`,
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

const enOf = (html: string) => html.slice(html.indexOf('<div class="en"'), html.indexOf('<div class="vi"'));
const viOf = (html: string) => html.slice(html.indexOf('<div class="vi"'));

test("the three report blocks stack full width, with a quick-jump bar in English and Vietnamese", () => {
  const html = reportHtml();
  const english = enOf(html);
  const vietnamese = viOf(html);

  assert.doesNotMatch(html, /\.cols\{[^}]*repeat\(3/);
  assert.doesNotMatch(html, /\.cols\{[^}]*auto-fit/);
  assert.match(html, /\.cols\{display:grid;grid-template-columns:minmax\(0,1fr\)/);
  assert.match(html, /\.col-cards\{display:grid;grid-template-columns:repeat\(auto-fit,minmax\(320px,1fr\)\)/);
  assert.match(html, /@media print\{[\s\S]*\.jump,/);
  assert.match(html, /@media print\{[\s\S]*details\.line\{[^}]*break-inside:avoid/);

  assert.match(english, /<nav class="jump"/);
  assert.match(english, /href="#keep-en"[^>]*>What drives views</);
  assert.match(english, /href="#change-en"[^>]*>Channel playbook</);
  assert.match(english, /href="#next-en"[^>]*>Next Video Blueprint</);
  assert.match(english, /id="keep-en"/);
  assert.match(english, /id="change-en"/);
  assert.match(english, /id="next-en"/);
  assert.match(english, /class="col-cards"/);
  assert.match(english, /<details class="line" open>/);

  assert.match(vietnamese, /<nav class="jump"/);
  assert.match(vietnamese, /href="#keep-vi"[^>]*>Công thức kéo view</);
  assert.match(vietnamese, /href="#change-vi"[^>]*>Khuôn mẫu &amp; dấu ấn kênh</);
  assert.match(vietnamese, /href="#next-vi"[^>]*>Bản thiết kế video tiếp theo</);
  assert.match(vietnamese, /id="keep-vi"/);
  assert.match(vietnamese, /id="change-vi"/);
  assert.match(vietnamese, /id="next-vi"/);
});

test("desktop stacks the three blocks, a narrow screen uses one card column, and print hides the jump bar", { timeout: 60_000 }, async () => {
  const html = reportHtml();
  const dir = mkdtempSync(join(tmpdir(), "unbox-layout-"));
  const file = join(dir, "report.html");
  writeFileSync(file, html);
  const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--no-sandbox"] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(pathToFileURL(file).href);

    const desktop = await page.evaluate(() => {
      const keep = document.querySelector(".en #keep-en") as HTMLElement;
      const change = document.querySelector(".en #change-en") as HTMLElement;
      const next = document.querySelector(".en #next-en") as HTMLElement;
      const cards = [...document.querySelectorAll(".en #change-en .col-cards > details.line")] as HTMLElement[];
      const jump = document.querySelector(".en .jump") as HTMLElement;
      const first = cards[0]?.getBoundingClientRect();
      const second = cards[1]?.getBoundingClientRect();
      return {
        stacked: change.getBoundingClientRect().top >= keep.getBoundingClientRect().bottom - 1 && next.getBoundingClientRect().top >= change.getBoundingClientRect().bottom - 1,
        keepWidth: keep.getBoundingClientRect().width,
        changeWidth: change.getBoundingClientRect().width,
        sheetWidth: (document.querySelector(".en") as HTMLElement).getBoundingClientRect().width,
        cardCount: cards.length,
        sideBySide: Boolean(first && second && Math.abs(first.top - second.top) < 2 && second.left >= first.right - 1),
        cardShare: first ? first.width / change.getBoundingClientRect().width : 1,
        jumpVisible: getComputedStyle(jump).display !== "none",
        open: [...document.querySelectorAll(".en details.line")].every((node) => (node as HTMLDetailsElement).open),
      };
    });
    assert.equal(desktop.stacked, true);
    assert.ok(desktop.keepWidth > desktop.sheetWidth * 0.9, `section width ${desktop.keepWidth} of ${desktop.sheetWidth}`);
    assert.ok(desktop.cardCount >= 2, `playbook cards ${desktop.cardCount}`);
    assert.equal(desktop.sideBySide, true);
    assert.ok(desktop.cardShare < 0.7, `card share ${desktop.cardShare} of ${desktop.changeWidth}`);
    assert.equal(desktop.jumpVisible, true);
    assert.equal(desktop.open, true);

    await page.locator('.en .jump a[href="#change-en"]').click();
    assert.equal(await page.evaluate(() => location.hash), "#change-en");

    await page.setViewportSize({ width: 390, height: 800 });
    const narrow = await page.evaluate(() => {
      const grid = document.querySelector(".en #change-en .col-cards") as HTMLElement;
      const cards = [...grid.querySelectorAll(":scope > details.line")] as HTMLElement[];
      const first = cards[0].getBoundingClientRect();
      const second = cards[1].getBoundingClientRect();
      return {
        stacked: second.top >= first.bottom - 1,
        cardShare: first.width / grid.getBoundingClientRect().width,
      };
    });
    assert.equal(narrow.stacked, true);
    assert.ok(narrow.cardShare > 0.95, `narrow card share ${narrow.cardShare}`);

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.locator('label[for="lang-vi"]').click();
    await page.locator('.vi .jump a[href="#next-vi"]').click();
    assert.equal(await page.evaluate(() => location.hash), "#next-vi");
    const viOpen = await page.evaluate(() => [...document.querySelectorAll(".vi details")].every((node) => (node as HTMLDetailsElement).open));
    assert.equal(viOpen, true);

    await page.emulateMedia({ media: "print" });
    const printed = await page.evaluate(() => {
      const jump = document.querySelector(".vi .jump") as HTMLElement;
      const keep = document.querySelector(".vi #keep-vi") as HTMLElement;
      const sheet = document.querySelector(".vi") as HTMLElement;
      return {
        jumpHidden: getComputedStyle(jump).display === "none",
        fullWidth: keep.getBoundingClientRect().width > sheet.getBoundingClientRect().width * 0.9,
      };
    });
    assert.equal(printed.jumpHidden, true);
    assert.equal(printed.fullWidth, true);
  } finally {
    await browser.close();
  }
});
