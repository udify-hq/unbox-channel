/**
 * Bundle the side panel. Chrome only. The published npm package is the CLI and does not include this output.
 *
 * The CLI's transcript reader stays in src/ingest/transcripts.ts, including chromium.launch.
 * This script rewrites that call in the bundle copy only, and aliases playwright-core to a stub,
 * so panel.js does not contain chromium.launch and cannot start that reader.
 */
import { readFile, mkdir, writeFile, cp } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";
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

function crc32(buffer) {
  let c = ~0;
  for (const byte of buffer) {
    c ^= byte;
    for (let bit = 0; bit < 8; bit++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(body), 8 + data.length);
  return out;
}

/** A flat RGB icon. Generated here so the build does not need a picture file. */
function png(size) {
  const row = Buffer.alloc(1 + size * 3);
  for (let x = 0; x < size; x++) {
    row[1 + x * 3] = 0x6b;
    row[2 + x * 3] = 0x2d;
    row[3 + x * 3] = 0x5b;
  }
  const raw = Buffer.concat(Array.from({ length: size }, () => row));
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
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

const pkg = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
const manifest = JSON.parse(await readFile(join(root, "extension", "manifest.json"), "utf8"));
manifest.version = pkg.version;
await mkdir(out, { recursive: true });
await writeFile(join(out, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
await cp(join(root, "extension", "panel.html"), join(out, "panel.html"));
await cp(join(root, "extension", "options.html"), join(out, "options.html"));
for (const size of [16, 32, 48, 128]) await writeFile(join(out, `icon-${size}.png`), png(size));
await bundle(join(root, "extension", "panel.ts"), join(out, "panel.js"));
await bundle(join(root, "extension", "background.ts"), join(out, "background.js"));
await bundle(join(root, "extension", "options.ts"), join(out, "options.js"));
await bundle(join(root, "extension", "page-relay.ts"), join(out, "page-relay.js"));
await bundle(join(root, "extension", "test-entry.ts"), join(root, "dist-extension", "test-bundle.js"));
