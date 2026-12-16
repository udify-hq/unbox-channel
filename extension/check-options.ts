/**
 * How a panel run is fetched. The routed fetcher is a real page reader, so the extra
 * reads are opted into. A test that passes only a fetcher does not use this.
 */
import type { PageFetcher } from "../src/ingest/pages.ts";
import type { ImageFetcher } from "../src/ingest/thumbnails.ts";
import { createRoutedFetch } from "./paced-fetch.ts";

/** Thumbnails and preview frames. No cookies. The same reader the panel already used. */
export const panelImageFetcher: ImageFetcher = async (url) => {
  try {
    const res = await fetch(url, { credentials: "omit" });
    if (!res.ok) return null;
    return new Uint8Array(await res.arrayBuffer());
  } catch {
    return null;
  }
};

export interface PanelFetchOptions {
  fetcher: PageFetcher;
  imageFetcher: ImageFetcher;
  history: true;
  frames: true;
  comments: true;
  fetchCache: true;
}

/** The production fetch. Tests may pass their own fetcher; the flags stay on. */
export function panelFetchOptions(opts: { fetcher?: PageFetcher } = {}): PanelFetchOptions {
  return {
    fetcher: opts.fetcher ?? createRoutedFetch(),
    imageFetcher: panelImageFetcher,
    history: true,
    frames: true,
    comments: true,
    fetchCache: true,
  };
}
