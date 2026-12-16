/** WebP decoding stays out of the extension bundle. A picture that needs it is not measured. */
export default function decode(_buffer: ArrayBuffer): Promise<{ data: Uint8ClampedArray; width: number; height: number }> {
  return Promise.reject(new Error("webp decoding is not part of the extension bundle"));
}

export async function init(_module?: WebAssembly.Module): Promise<void> {}
