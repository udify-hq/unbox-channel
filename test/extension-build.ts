/** Build the unpacked extension once, even when test files run in parallel. */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, statSync, unlinkSync, writeFileSync } from "node:fs";

const lock = "dist-extension/.building";
const panel = "dist-extension/chromium/panel.js";

function waitFor(path: string): void {
  const started = Date.now();
  while (!existsSync(path)) {
    if (Date.now() - started > 120_000) throw new Error("the extension build did not finish");
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200);
  }
}

export function ensureExtensionBuild(): void {
  const script = "scripts/build-extension.js";
  if (existsSync(panel) && statSync(panel).mtimeMs >= statSync(script).mtimeMs) return;
  mkdirSync("dist-extension", { recursive: true });
  try {
    writeFileSync(lock, String(process.pid), { flag: "wx" });
  } catch {
    waitFor(panel);
    return;
  }
  try {
    execFileSync(process.execPath, [script], { stdio: "inherit" });
  } finally {
    unlinkSync(lock);
  }
}
