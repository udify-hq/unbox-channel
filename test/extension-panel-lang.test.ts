// UX review 2026-12-21: the panel speaks Vietnamese, follows the browser language, and remembers the choice.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { applyPanelText, PANEL_LANG_KEY, PANEL_TEXT, panelText, pickPanelLang } from "../extension/panel-i18n.ts";
import { doneSummary, panelStep, plainRunError } from "../extension/panel.ts";

const keysIn = (html: string): string[] => [...html.matchAll(/data-i18n="([a-zA-Z]+)"/g)].map((m) => m[1]);

describe("panel language", () => {
  it("follows a saved choice first, then the browser language, then English", () => {
    assert.equal(pickPanelLang(undefined, "vi-VN"), "vi");
    assert.equal(pickPanelLang(undefined, "vi"), "vi");
    assert.equal(pickPanelLang(undefined, "en-US"), "en");
    assert.equal(pickPanelLang(undefined, undefined), "en");
    assert.equal(pickPanelLang("en", "vi-VN"), "en");
    assert.equal(pickPanelLang("vi", "en-US"), "vi");
    assert.equal(pickPanelLang("fr", "vi-VN"), "vi");
    assert.equal(PANEL_LANG_KEY, "panelLang");
  });

  it("has every panel sentence in both languages", () => {
    const html = readFileSync("extension/panel.html", "utf8");
    const keys = keysIn(html);
    assert.ok(keys.length >= 20, `only ${keys.length} marked elements`);
    assert.deepEqual(Object.keys(PANEL_TEXT.vi).sort(), Object.keys(PANEL_TEXT.en).sort());
    for (const key of keys) {
      assert.equal(typeof PANEL_TEXT.en[key as keyof typeof PANEL_TEXT.en], "string", key);
      assert.equal(typeof PANEL_TEXT.vi[key as keyof typeof PANEL_TEXT.vi], "string", key);
    }
    // The English text in the file is the English table, so the panel reads right before the script runs.
    for (const match of html.matchAll(/data-i18n="([a-zA-Z]+)"[^>]*>([^<]*)</g)) {
      assert.equal(match[2], PANEL_TEXT.en[match[1] as keyof typeof PANEL_TEXT.en], match[1]);
    }
    assert.equal(panelText("vi", "run"), "Phân tích kênh này");
  });

  it("writes the marked elements in the chosen language", () => {
    const nodes = [{ dataset: { i18n: "run" }, textContent: "" }, { dataset: { i18n: "cancel" }, textContent: "" }];
    const doc = { querySelectorAll: () => nodes, documentElement: { lang: "en" } } as unknown as Document;
    applyPanelText(doc, "vi");
    assert.equal(nodes[0].textContent, "Phân tích kênh này");
    assert.equal(nodes[1].textContent, "Hủy");
    assert.equal((doc.documentElement as HTMLElement).lang, "vi");
    applyPanelText(doc, "en");
    assert.equal(nodes[0].textContent, "Break down this channel");
  });

  it("writes the details button in the chosen language, closed or open", () => {
    const details = { textContent: "Show details", expanded: "false", getAttribute: () => details.expanded };
    const doc = { querySelectorAll: () => [], querySelector: (sel: string) => (sel === "#details" ? details : null), documentElement: { lang: "en" } } as unknown as Document;
    applyPanelText(doc, "vi");
    assert.equal(details.textContent, PANEL_TEXT.vi.showDetails);
    details.expanded = "true";
    applyPanelText(doc, "vi");
    assert.equal(details.textContent, PANEL_TEXT.vi.hideDetails);
  });

  it("names the steps and the plain errors in Vietnamese", () => {
    assert.equal(panelStep("Read transcript 3 of 10.\n", "vi")?.label, "Đang đọc phụ đề · 3 trên 10");
    assert.equal(panelStep("Reading channel 2 of 2: @fictional-meadow", "vi")?.label, "Đang đọc kênh @fictional-meadow · 2 trên 2");
    assert.equal(panelStep("Read preview frames 1 of 4\n", "vi")?.label, "Đang đọc khung hình xem trước · 1 trên 4");
    assert.equal(panelStep("Reading the upload history\n", "vi")?.label, "Đang đọc lịch sử tải lên");
    assert.equal(panelStep("Read video 2 of 40\n", "vi")?.label, "Đang đọc trang video · 2 trên 40");
    assert.equal(plainRunError("Failed to fetch\n", "vi"), "YouTube không phản hồi. Hãy kiểm tra kết nối rồi thử lại.");
    assert.equal(plainRunError("asked for a verification\n", "vi"), "YouTube yêu cầu xác minh nhanh. Hãy mở YouTube trong một tab rồi thử lại.");
  });

  it("writes the done line in the panel language", () => {
    assert.equal(doneSummary("en", "@fictional", 4, 2), "✓ @fictional · 4 videos · 2 min");
    assert.equal(doneSummary("vi", "@fictional", 4, 2), "✓ @fictional · 4 video · 2 phút");
    assert.equal(doneSummary("en", "@fictional", undefined, 1), "✓ @fictional · 1 min");
  });
});
