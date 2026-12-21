// Fictional channels only. Spec: design/specs/2026-12-21-report-one-fact-once.md (#251).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { before, describe, it } from "node:test";
import { reportFromSnapshot } from "../extension/run.ts";

const snapshot = JSON.parse(readFileSync(new URL("../examples/channels/outliers-channel.json", import.meta.url), "utf8"));

/** One language's sheet. */
function sheet(html: string, lang: "en" | "vi"): string {
  const start = html.indexOf(`<div class="${lang}" lang="${lang}">`);
  assert.notEqual(start, -1, `no ${lang} sheet`);
  const end = lang === "en" ? html.indexOf('<div class="vi" lang="vi">') : html.indexOf("<script>", start);
  return html.slice(start, end);
}

/** Drop the inside of every closed <details> (its summary stays), innermost first. */
function withoutClosed(html: string): string {
  let out = html;
  for (;;) {
    const next = out.replace(/<details(?![^>]*\sopen)[^>]*>(\s*<summary[^>]*>[\s\S]*?<\/summary>)?((?:(?!<details)[\s\S])*?)<\/details>/, (_m, summary: string | undefined) => `<closed>${summary ?? ""}</closed>`);
    if (next === out) return out.replace(/<\/?closed>/g, "");
    out = next;
  }
}

/** The text a reader sees without opening anything: no chart labels, no hidden copies, no closed sections. */
function visibleText(html: string, lang: "en" | "vi"): string {
  return withoutClosed(sheet(html, lang))
    .replace(/<svg[\s\S]*?<\/svg>/g, " ")
    .replace(/<(pre|div|p|span)[^>]*\shidden[^>]*>[\s\S]*?<\/\1>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&times;/g, "×")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
}

const count = (text: string, needle: string | RegExp): number => (typeof needle === "string" ? text.split(needle).length - 1 : (text.match(new RegExp(needle, "g")) ?? []).length);

describe("report: each fact once", () => {
  let html = "";
  before(async () => {
    html = (await reportFromSnapshot(snapshot)).html;
  });

  it("prints the top ratio and the cadence at most twice outside Evidence and the data table, in both languages", () => {
    const prose = (lang: "en" | "vi") => visibleText(html.replace(/<div class="data-top">[\s\S]*?<\/table>/g, " "), lang);
    const en = prose("en");
    const vi = prose("vi");
    assert.ok(count(en, "5.2×") <= 2, `5.2× ${count(en, "5.2×")} times in English`);
    assert.ok(count(vi, "5.2×") <= 2, `5.2× ${count(vi, "5.2×")} times in Vietnamese`);
    assert.ok(count(en, /7 days apart/) <= 2, `cadence ${count(en, /7 days apart/)} times in English`);
    assert.ok(count(vi, /7 ngày/) <= 2, `cadence ${count(vi, /7 ngày/)} times in Vietnamese`);
  });

  it("keeps the facts in one This channel block", () => {
    for (const [lang, title] of [["en", "This channel"], ["vi", "Kênh này"]] as const) {
      const part = sheet(html, lang);
      assert.match(part, new RegExp(`<section class="this-channel"[^>]*><h2>${title}</h2>`));
      assert.doesNotMatch(part, /<details class="dna"/);
      assert.doesNotMatch(part, /What we can already tell|Những gì đã thấy được/);
    }
  });

  it("names no CLI flag outside Evidence", () => {
    for (const lang of ["en", "vi"] as const) {
      const part = sheet(html, lang).replace(/<details class="evidence-block"[\s\S]*?<\/details>/g, "");
      assert.doesNotMatch(part.replace(/<[^>]+>/g, " "), /(^|\s)--[a-z]/);
    }
    assert.match(sheet(html, "en"), /a breakdown of more videos/);
  });

  it("hides sections with nothing measured, with their nav links, and names them in the end line", () => {
    for (const [lang, keep, next] of [["en", "What drives views", "Next video patterns"], ["vi", "Công thức kéo view", "Mẫu cho video tiếp theo"]] as const) {
      const part = sheet(html, lang);
      assert.doesNotMatch(part, new RegExp(`<h2>${keep}</h2>`));
      assert.doesNotMatch(part, new RegExp(`<h2>${next}</h2>`));
      assert.doesNotMatch(part, /href="#keep-|href="#next-/);
      const about = part.slice(part.indexOf('class="section about"'));
      assert.match(about, new RegExp(`<b>${keep}</b>`));
      assert.match(about, new RegExp(`<b>${next}</b>`));
    }
  });

  it("names the two blueprints apart", () => {
    assert.match(sheet(html, "en"), /<h2>Channel blueprint<\/h2>/);
    assert.match(sheet(html, "vi"), /<h2>Bản thiết kế kênh<\/h2>/);
    assert.doesNotMatch(html, /Build Your Channel Blueprint|Next Video Blueprint/);
  });

  it("draws Evidence as closed HTML with each table once", () => {
    for (const lang of ["en", "vi"] as const) {
      const evidence = /<details class="evidence-block">[\s\S]*?<\/details>/.exec(sheet(html, lang))?.[0] ?? "";
      assert.notEqual(evidence, "", `no closed Evidence in ${lang}`);
      assert.doesNotMatch(evidence, /^## |\|---|<pre>/m);
      assert.match(evidence, /<table>/);
    }
    const en = /<details class="evidence-block">[\s\S]*?<\/details>/.exec(sheet(html, "en"))![0];
    assert.equal(count(en, ">Most viewed<"), 1);
    assert.equal(count(en, ">Newest<"), 1);
  });

  it("closes the Data table and shows its first 5 rows", () => {
    const part = sheet(html, "en");
    const data = /<details class="data">[\s\S]*?<\/details>/.exec(part)?.[0] ?? "";
    assert.match(data, /<summary[^>]*>Show all 27 videos<\/summary>/);
    assert.equal(count(/<div class="data-top">[\s\S]*?<\/table>/.exec(part)?.[0] ?? "", "<tr>"), 6);
    assert.match(sheet(html, "vi"), /Xem cả 27 video/);
  });

  it("the 5 shown rows are the most viewed videos, highest first", () => {
    const top = /<div class="data-top">[\s\S]*?<\/table>/.exec(sheet(html, "en"))?.[0] ?? "";
    assert.match(top, /5 most viewed videos/);
    const views = [...top.matchAll(/<tr><td>\d+<\/td><td>[^<]*<\/td><td>([\d,]+)<\/td>/g)].map((m) => Number(m[1]!.replaceAll(",", "")));
    assert.equal(views.length, 5);
    assert.deepEqual(views, [...views].sort((a, b) => b - a));
    const all = Math.max(...[...sheet(html, "en").matchAll(/<tr><td>\d+<\/td><td>[^<]*<\/td><td>([\d,]+)<\/td>/g)].map((m) => Number(m[1]!.replaceAll(",", ""))));
    assert.equal(views[0], all);
    assert.match(sheet(html, "vi"), /5 video nhiều lượt xem nhất/);
  });

  it("puts every download and share control in one menu above the channel line", () => {
    for (const lang of ["en", "vi"] as const) {
      const part = sheet(html, lang);
      const menu = /<details class="report-menu">[\s\S]*?<\/details>/.exec(part)?.[0] ?? "";
      for (const control of ["data-dna-copy", "data-dna-download", "twitter.com|x.com", "facebook.com", "linkedin.com"]) assert.match(menu, new RegExp(control));
      const outside = part.replace(menu, "");
      assert.doesNotMatch(outside, /data-dna-copy|data-dna-download|data-print-pdf|sharer|intent\/tweet|shareArticle/);
      assert.ok(part.indexOf("report-menu") < part.indexOf('class="meta"'));
      assert.ok(part.indexOf('class="meta"') < part.indexOf("<h1>"));
      assert.ok(part.indexOf("<h1>") < part.indexOf('class="in-short"'));
    }
  });
});
