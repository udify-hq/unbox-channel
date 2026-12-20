/**
 * Bundle the side panel. Chrome only. The published npm package is the CLI and does not include this output.
 *
 * The CLI's transcript reader stays in src/ingest/transcripts.ts, including chromium.launch.
 * This script rewrites that call in the bundle copy only, and aliases playwright-core to a stub,
 * so panel.js does not contain chromium.launch and cannot start that reader.
 */
import { createHash } from "node:crypto";
import { readFile, readdir, mkdir, writeFile, cp } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "dist-extension", "chromium");
const shim = (name) => join(root, "extension", "shims", name);

const alias = {
  "playwright-core": join(root, "extension", "no-playwright.ts"),
  "node:fs": shim("fs.ts"),
  fs: shim("fs.ts"),
  "node:path": shim("path.ts"),
  path: shim("path.ts"),
  "node:os": shim("os.ts"),
  os: shim("os.ts"),
  "node:module": shim("module.ts"),
  module: shim("module.ts"),
  "node:child_process": shim("child_process.ts"),
  child_process: shim("child_process.ts"),
  "@resvg/resvg-wasm": shim("resvg.ts"),
  "@jsquash/webp/decode.js": shim("webp.ts"),
};

const stripCliLaunch = {
  name: "strip-cli-chrome-launch",
  setup(build) {
    build.onLoad({ filter: /[/\\]src[/\\]ingest[/\\]transcripts\.ts$/ }, async (args) => {
      const text = await readFile(args.path, "utf8");
      return { contents: text.replaceAll("chromium.launch", "chromium.notInThisBundle"), loader: "ts" };
    });
  },
};

async function reportPageScript() {
  const built = await esbuild.build({
    entryPoints: [join(root, "src", "report", "page-script.ts")],
    bundle: true,
    write: false,
    format: "esm",
    platform: "neutral",
    logLevel: "warning",
  });
  const code = built.outputFiles[0]?.text;
  if (!code) throw new Error("the report page script did not bundle");
  const mod = await import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
  if (typeof mod.PAGE_SCRIPT !== "string" || !mod.PAGE_SCRIPT) throw new Error("the report page script is empty");
  return mod.PAGE_SCRIPT;
}

async function bundle(entry, outfile) {
  await esbuild.build({
    entryPoints: [entry],
    outfile,
    bundle: true,
    format: "esm",
    platform: "browser",
    target: "es2022",
    alias,
    inject: [shim("process.ts")],
    plugins: [stripCliLaunch],
    logLevel: "warning",
  });
}

const manifest = JSON.parse(await readFile(join(root, "extension", "manifest.json"), "utf8"));
// The store version is the manifest's own version. The npm package stays on its own number.
await mkdir(out, { recursive: true });
const pageScript = await reportPageScript();
const pageHash = createHash("sha256").update(pageScript, "utf8").digest("base64");
// Srcdoc and blob reports inherit the extension page CSP, which otherwise blocks the report's inline script.
manifest.content_security_policy = {
  extension_pages: `script-src 'self' 'sha256-${pageHash}'; object-src 'self'`,
};
await writeFile(join(out, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
await cp(join(root, "extension", "panel.html"), join(out, "panel.html"));
await cp(join(root, "extension", "options.html"), join(out, "options.html"));
for (const size of [16, 32, 48, 128]) await cp(join(root, "design", "store", `icon-${size}.png`), join(out, `icon-${size}.png`));
await bundle(join(root, "extension", "panel.ts"), join(out, "panel.js"));
await bundle(join(root, "extension", "background.ts"), join(out, "background.js"));
await bundle(join(root, "extension", "options.ts"), join(out, "options.js"));
await bundle(join(root, "extension", "page-relay.ts"), join(out, "page-relay.js"));
await stripOrgName(out);
await bundle(join(root, "extension", "test-entry.ts"), join(root, "dist-extension", "test-bundle.js"));

/** The store package must not carry the org name. The test bundle keeps the CLI strings. */
async function stripOrgName(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      await stripOrgName(path);
      continue;
    }
    if (!/\.(js|html|json|css|mjs|cjs)$/.test(entry.name)) continue;
    const text = await readFile(path, "utf8");
    const next = text.replaceAll("https://github.com/udify-hq/unbox-channel#try-it", "").replaceAll("https://github.com/udify-hq/unbox-channel", "");
    if (next !== text) await writeFile(path, next);
    if (/udify/i.test(next)) throw new Error(`${path} still contains the org name`);
  }
}
