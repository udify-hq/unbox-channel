/** Build the unpacked extension once, even when test files run in parallel. */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, statSync, unlinkSync, writeFileSync } from "node:fs";

const lock = "dist-extension/.building";
const panel = "dist-extension/chromium/panel.js";
const sources = [
  "scripts/build-extension.js",
  "src/report/html.ts",
  "src/report/page-script.ts",
  "extension/manifest.json",
  "extension/panel.html",
  "extension/panel.ts",
  "extension/report.html",
  "extension/report-frame.ts",
  "extension/report-frame-core.ts",
  "src/report/unlock.ts",
  "extension/run.ts",
  "src/breakdown-run.ts",
  "src/signals/channel-blueprint.ts",
  "design/store/icon-16.png",
  "design/store/icon-32.png",
  "design/store/icon-48.png",
  "design/store/icon-128.png",
];

function waitFor(path: string): void {
  const started = Date.now();
  while (!existsSync(path)) {
    if (Date.now() - started > 120_000) throw new Error("the extension build did not finish");
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200);
  }
}

export function ensureExtensionBuild(): void {
  const newest = Math.max(...sources.map((path) => statSync(path).mtimeMs));
  if (existsSync(panel) && statSync(panel).mtimeMs >= newest) return;
  mkdirSync("dist-extension", { recursive: true });
  try {
    writeFileSync(lock, String(process.pid), { flag: "wx" });
  } catch {
    waitFor(panel);
    return;
  }
  try {
    execFileSync(process.execPath, ["scripts/build-extension.js"], { stdio: "inherit" });
  } finally {
    unlinkSync(lock);
  }
}
