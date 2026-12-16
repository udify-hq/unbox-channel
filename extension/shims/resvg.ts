/** The share card is not drawn in the extension. This stub is never called on the report path. */
export class Resvg {
  constructor(_svg: string, _opts?: unknown) {}
  render(): { asPng: () => Uint8Array } {
    return { asPng: () => new Uint8Array() };
  }
}

export async function init(_input?: unknown): Promise<void> {}
