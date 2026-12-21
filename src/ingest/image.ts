// Copied from unslop-channel@53cd10c (src/ingest/image.ts). Changes for Unbox are listed in NOTICE.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import jpeg from "jpeg-js";

/** A decoded picture: rows of pixels, `channels` bytes per pixel (3 = RGB, 4 = RGBA). */
export interface Pixels {
  data: Uint8Array;
  width: number;
  height: number;
  channels: 3 | 4;
}

type WebpDecode = (buffer: ArrayBuffer) => Promise<{ data: Uint8ClampedArray; width: number; height: number }>;
let webp: Promise<WebpDecode> | undefined;

interface BrowserImageApi {
  createImageBitmap(blob: Blob): Promise<{ width: number; height: number; close(): void }>;
  OffscreenCanvas: new (width: number, height: number) => {
    getContext(kind: "2d"): { drawImage(image: unknown, x: number, y: number): void; getImageData(x: number, y: number, w: number, h: number): { data: Uint8ClampedArray; width: number; height: number } } | null;
  };
}

/** The browser's own picture decoder, where there is one (the Chrome extension). Node has none. */
function browserImageApi(): BrowserImageApi | undefined {
  const g = globalThis as Partial<BrowserImageApi>;
  return typeof g.createImageBitmap === "function" && typeof g.OffscreenCanvas === "function" ? (g as BrowserImageApi) : undefined;
}

/** Decode with the browser. The picture stays in memory and is dropped after it is measured. */
function browserDecoder(api: BrowserImageApi): WebpDecode {
  return async (buffer) => {
    const bitmap = await api.createImageBitmap(new Blob([buffer], { type: "image/webp" }));
    try {
      const context = new api.OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d");
      if (!context) throw new Error("no 2d context");
      context.drawImage(bitmap, 0, 0);
      const image = context.getImageData(0, 0, bitmap.width, bitmap.height);
      return { data: image.data, width: image.width, height: image.height };
    } finally {
      bitmap.close();
    }
  };
}

/**
 * The WebP decoder. In a browser (the Chrome extension, whose bundle leaves out the WebAssembly decoder) it is the
 * browser's own decoder. Elsewhere it is WebAssembly that runs on this machine, loaded once, the first time a WebP picture is read.
 */
function webpDecoder(): Promise<WebpDecode> {
  const api = browserImageApi();
  if (api) return (webp ??= Promise.resolve(browserDecoder(api)));
  return (webp ??= (async () => {
    const g = globalThis as { ImageData?: unknown };
    // The decoder hands back an ImageData, which Node does not have. A plain holder is enough.
    g.ImageData ??= class {
      data: Uint8ClampedArray;
      width: number;
      height: number;
      constructor(data: Uint8ClampedArray, width: number, height: number) {
        this.data = data;
        this.width = width;
        this.height = height;
      }
    };
    const require = createRequire(import.meta.url);
    const mod = (await import("@jsquash/webp/decode.js")) as { default: WebpDecode; init(module: WebAssembly.Module): Promise<void> };
    await mod.init(await WebAssembly.compile(readFileSync(require.resolve("@jsquash/webp/codec/dec/webp_dec.wasm"))));
    return mod.default;
  })());
}

const MAX_BYTES = 4 * 1024 * 1024;
const MAX_PIXELS = 8_000_000;

/** Decode a JPEG or WebP picture. Returns undefined for anything else, anything broken, or anything too large. */
export async function decodeImage(bytes: Uint8Array): Promise<Pixels | undefined> {
  if (bytes.length < 16 || bytes.length > MAX_BYTES) return undefined;
  try {
    if (bytes[0] === 0xff && bytes[1] === 0xd8) {
      const img = jpeg.decode(bytes, { useTArray: true, formatAsRGBA: false, maxResolutionInMP: 8, maxMemoryUsageInMB: 128 });
      return { data: img.data, width: img.width, height: img.height, channels: 3 };
    }
    const tag = String.fromCharCode(...bytes.subarray(0, 4), ...bytes.subarray(8, 12));
    if (tag === "RIFFWEBP") {
      const img = await (await webpDecoder())(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
      if (img.width * img.height > MAX_PIXELS) return undefined;
      return { data: new Uint8Array(img.data.buffer, img.data.byteOffset, img.data.byteLength), width: img.width, height: img.height, channels: 4 };
    }
  } catch {
    // Not a picture this can read.
  }
  return undefined;
}
