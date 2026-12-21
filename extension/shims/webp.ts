/** The WebAssembly WebP decoder stays out of the extension bundle. src/ingest/image.ts uses the browser's own decoder there instead. */
export default function decode(_buffer: ArrayBuffer): Promise<{ data: Uint8ClampedArray; width: number; height: number }> {
  return Promise.reject(new Error("webp decoding is not part of the extension bundle"));
}

export async function init(_module?: WebAssembly.Module): Promise<void> {}
