import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { ensureExtensionBuild } from "./extension-build.ts";

const pkg = JSON.parse(readFileSync("package.json", "utf8")) as { version: string; files: string[] };
const manifest = JSON.parse(readFileSync("extension/manifest.json", "utf8")) as {
  manifest_version: number;
  version: string;
  description: string;
  permissions: string[];
  host_permissions: string[];
  background: { service_worker: string; type: string };
  content_scripts: { matches: string[]; js: string[]; run_at: string }[];
  side_panel: { default_path: string };
  options_ui: { page: string; open_in_tab: boolean };
};
const panel = readFileSync("extension/panel.html", "utf8");

const forbidden = ["tabs", "history", "cookies", "webRequest", "webNavigation", "privacy", "scripting", "declarativeNetRequest", "declarativeNetRequestWithHostAccess"];

describe("extension manifest", () => {
  it("asks only for storage and the side panel, and the four hosts", () => {
    assert.equal(manifest.manifest_version, 3);
    assert.equal(manifest.version, "0.5.0");
    assert.equal(pkg.version, "0.5.0");
    assert.deepEqual(manifest.permissions, ["storage", "sidePanel"]);
    assert.deepEqual(manifest.host_permissions, ["https://www.youtube.com/*", "https://youtu.be/*", "https://i.ytimg.com/*", "https://www.googleapis.com/*"]);
    for (const name of forbidden) assert.equal(manifest.permissions.includes(name), false);
    assert.equal(manifest.side_panel.default_path, "panel.html");
    assert.equal(manifest.options_ui.page, "options.html");
    assert.equal(manifest.options_ui.open_in_tab, true);
    assert.deepEqual(manifest.background, { service_worker: "background.js", type: "module" });
    assert.equal(manifest.content_scripts.length, 1);
    assert.deepEqual(manifest.content_scripts[0], { matches: ["https://www.youtube.com/*"], js: ["page-relay.js"], run_at: "document_idle" });
    assert.match(panel, /<script type="module" src="panel\.js"><\/script>/);
    assert.equal(/udify/i.test(manifest.description), false);
    assert.equal(/udify/i.test(panel), false);
    assert.equal(pkg.files.includes("extension"), false);
    assert.equal(pkg.files.includes("dist-extension"), false);
  });

  it("writes the same version into the unpacked manifest", () => {
    ensureExtensionBuild();
    const built = JSON.parse(readFileSync("dist-extension/chromium/manifest.json", "utf8")) as { version: string };
    assert.equal(built.version, "0.5.0");
  });
});
