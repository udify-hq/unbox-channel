import type { Pixels } from "../ingest/image.ts";
import { THUMBNAILS } from "../config.ts";

/** Dominant color bucket with its share of pixels */
export interface HueBucket {
  name: string;
  share: number;
}

/** Measurements from a thumbnail's decoded pixels */
export interface ThumbnailMeasurement {
  brightness: number;
  contrast: number;
  hues: HueBucket[];
  textShare: number;
  largestShare: number;
}

/**
 * Measure brightness, contrast, hues, text share and largest shape from decoded pixels.
 * Pure function: same pixels give the same measurements.
 * Spec: design/specs/2026-12-07-thumbnail-patterns.md, "What code measures per thumbnail".
 */
export function measureThumbnail(pixels: Pixels): ThumbnailMeasurement {
  const { data, width, height, channels } = pixels;
  const pixelCount = width * height;
  
  // Compute luma for each pixel (0.299R + 0.587G + 0.114B)
  const lumas = new Float32Array(pixelCount);
  for (let i = 0; i < pixelCount; i++) {
    const offset = i * channels;
    const r = data[offset] ?? 0;
    const g = data[offset + 1] ?? 0;
    const b = data[offset + 2] ?? 0;
    lumas[i] = 0.299 * r + 0.587 * g + 0.114 * b;
  }
  
  // Brightness: mean luma / 255
  let lumaSum = 0;
  for (let i = 0; i < pixelCount; i++) {
    lumaSum += lumas[i] ?? 0;
  }
  const brightness = lumaSum / (pixelCount * 255);
  
  // Contrast: standard deviation of luma / 128
  const meanLuma = lumaSum / pixelCount;
  let variance = 0;
  for (let i = 0; i < pixelCount; i++) {
    const diff = (lumas[i] ?? 0) - meanLuma;
    variance += diff * diff;
  }
  const stdDev = Math.sqrt(variance / pixelCount);
  const contrast = stdDev / 128;
  
  // Hues: dominant color buckets
  const hues = computeHues(data, channels, pixelCount);
  
  // Text share: estimated from edges and contrast
  const textShare = computeTextShare(lumas, width, height);
  
  // Largest share: largest connected region of one color
  const largestShare = computeLargestShare(data, width, height, channels);
  
  return { brightness, contrast, hues, textShare, largestShare };
}

/**
 * Compute dominant color buckets.
 * 12 hue buckets of 30° for pixels with saturation ≥ 0.25 and value ≥ 0.2,
 * plus "dark" (value < 0.2) and "light grey" (other low-saturation pixels).
 */
function computeHues(data: Uint8Array, channels: number, pixelCount: number): HueBucket[] {
  const buckets = new Map<string, number>();
  
  for (let i = 0; i < pixelCount; i++) {
    const offset = i * channels;
    const r = (data[offset] ?? 0) / 255;
    const g = (data[offset + 1] ?? 0) / 255;
    const b = (data[offset + 2] ?? 0) / 255;
    
    // Convert to HSV
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const delta = max - min;
    
    const v = max; // value
    const s = max === 0 ? 0 : delta / max; // saturation
    
    let bucket: string;
    
    if (v < 0.2) {
      bucket = "dark";
    } else if (s < 0.25) {
      bucket = "light grey";
    } else {
      // Compute hue (0-360°)
      let h = 0;
      if (delta !== 0) {
        if (max === r) {
          h = 60 * (((g - b) / delta) % 6);
        } else if (max === g) {
          h = 60 * ((b - r) / delta + 2);
        } else {
          h = 60 * ((r - g) / delta + 4);
        }
      }
      if (h < 0) h += 360;
      
      // Assign to 30° bucket
      const bucketIndex = Math.floor(h / 30);
      const bucketStart = bucketIndex * 30;
      const bucketEnd = bucketStart + 30;
      bucket = `${bucketStart}°–${bucketEnd}°`;
    }
    
    buckets.set(bucket, (buckets.get(bucket) ?? 0) + 1);
  }
  
  // Convert to array and sort by count descending
  const result = Array.from(buckets.entries())
    .map(([name, count]) => ({ name, share: count / pixelCount }))
    .sort((a, b) => b.share - a.share);
  
  // Return up to 2 dominant hues
  return result.slice(0, 2);
}

/**
 * Estimate text share from edges and contrast.
 * Blocks of THUMBNAILS.textBlockSize where both horizontal and vertical edge density are high
 * and the block's luma is bimodal (two clusters at least THUMBNAILS.textClusterGap apart).
 */
function computeTextShare(lumas: Float32Array, width: number, height: number): number {
  const { textEdgeDiff, textEdgeMin, textBlockSize: blockSize, textRegionMinBlocks } = THUMBNAILS;
  const blocksWide = Math.floor(width / blockSize);
  const blocksHigh = Math.floor(height / blockSize);
  
  if (blocksWide === 0 || blocksHigh === 0) return 0;
  
  // For each block, compute edge density and check for bimodal luma
  const textBlocks = new Set<number>();
  
  for (let by = 0; by < blocksHigh; by++) {
    for (let bx = 0; bx < blocksWide; bx++) {
      const blockId = by * blocksWide + bx;
      
      // Compute horizontal and vertical edge density
      let hEdges = 0;
      let vEdges = 0;
      const blockLumas: number[] = [];
      
      for (let dy = 0; dy < blockSize; dy++) {
        for (let dx = 0; dx < blockSize; dx++) {
          const y = by * blockSize + dy;
          const x = bx * blockSize + dx;
          const i = y * width + x;
          
          if (i >= lumas.length) continue;
          
          const currentLuma = lumas[i] ?? 0;
          blockLumas.push(currentLuma);
          
          // Horizontal edge
          if (dx > 0) {
            const diff = Math.abs(currentLuma - (lumas[i - 1] ?? 0));
            if (diff > textEdgeDiff) hEdges++;
          }
          
          // Vertical edge
          if (dy > 0) {
            const diff = Math.abs(currentLuma - (lumas[i - width] ?? 0));
            if (diff > textEdgeDiff) vEdges++;
          }
        }
      }
      
      // Check if edge density is high (at least some edges in both directions)
      if (hEdges < textEdgeMin || vEdges < textEdgeMin) continue;
      
      // Two clusters, not a wide max − min. One extreme pixel satisfies max − min.
      if (lumaClustersApart(blockLumas)) {
        textBlocks.add(blockId);
      }
    }
  }
  
  // Merge neighboring blocks into regions at least textRegionMinBlocks wide
  const regions = mergeTextBlocks(textBlocks, blocksWide, blocksHigh);
  
  // Count blocks in regions that are at least textRegionMinBlocks wide
  let textBlockCount = 0;
  for (const region of regions) {
    const xs = Array.from(region).map(id => id % blocksWide);
    if (xs.length === 0) continue;
    const regionWidth = Math.max(...xs) - Math.min(...xs) + 1;
    if (regionWidth >= textRegionMinBlocks) {
      textBlockCount += region.size;
    }
  }
  
  return textBlockCount / (blocksWide * blocksHigh);
}

/**
 * Split a block's lumas at their mean. Both sides must be populated and
 * their means at least THUMBNAILS.textClusterGap apart.
 * A max − min gap is not enough: one extreme pixel opens it.
 */
function lumaClustersApart(lumas: number[]): boolean {
  if (lumas.length === 0) return false;
  let sum = 0;
  for (const value of lumas) sum += value;
  const mean = sum / lumas.length;

  let lowSum = 0;
  let lowCount = 0;
  let highSum = 0;
  let highCount = 0;
  for (const value of lumas) {
    if (value < mean) {
      lowSum += value;
      lowCount++;
    } else {
      highSum += value;
      highCount++;
    }
  }
  if (lowCount === 0 || highCount === 0) return false;
  return highSum / highCount - lowSum / lowCount >= THUMBNAILS.textClusterGap;
}

/**
 * Merge neighboring text blocks into regions using flood fill
 */
function mergeTextBlocks(textBlocks: Set<number>, blocksWide: number, blocksHigh: number): Set<number>[] {
  const visited = new Set<number>();
  const regions: Set<number>[] = [];
  
  for (const blockId of textBlocks) {
    if (visited.has(blockId)) continue;
    
    // Flood fill to find connected region
    const region = new Set<number>();
    const queue = [blockId];
    
    while (queue.length > 0) {
      const id = queue.shift();
      if (id === undefined || visited.has(id) || !textBlocks.has(id)) continue;
      
      visited.add(id);
      region.add(id);
      
      // Add 4-neighbors
      const x = id % blocksWide;
      const y = Math.floor(id / blocksWide);
      
      if (x > 0) queue.push(id - 1);
      if (x < blocksWide - 1) queue.push(id + 1);
      if (y > 0) queue.push(id - blocksWide);
      if (y < blocksHigh - 1) queue.push(id + blocksWide);
    }
    
    regions.push(region);
  }
  
  return regions;
}

/**
 * Compute largest connected region of one quantized color.
 * Uses 64 colors (2 bits per channel), 4-neighbor connectivity, on a downsampled 80×45 image.
 */
function computeLargestShare(data: Uint8Array, width: number, height: number, channels: number): number {
  // Downsample to 80×45
  const targetWidth = 80;
  const targetHeight = 45;
  const downsampled = new Uint8Array(targetWidth * targetHeight * 3);
  
  for (let ty = 0; ty < targetHeight; ty++) {
    for (let tx = 0; tx < targetWidth; tx++) {
      // Map to source pixel (nearest neighbor)
      const sx = Math.floor((tx / targetWidth) * width);
      const sy = Math.floor((ty / targetHeight) * height);
      const si = (sy * width + sx) * channels;
      const ti = (ty * targetWidth + tx) * 3;
      
      downsampled[ti] = data[si] ?? 0;
      downsampled[ti + 1] = data[si + 1] ?? 0;
      downsampled[ti + 2] = data[si + 2] ?? 0;
    }
  }
  
  // Quantize to 64 colors (2 bits per channel: 4 levels per channel, 4×4×4 = 64 colors)
  const quantized = new Uint8Array(targetWidth * targetHeight);
  for (let i = 0; i < targetWidth * targetHeight; i++) {
    const r = downsampled[i * 3] ?? 0;
    const g = downsampled[i * 3 + 1] ?? 0;
    const b = downsampled[i * 3 + 2] ?? 0;
    
    // Quantize each channel to 2 bits (0-3)
    const qr = Math.floor(r / 64); // 0-3
    const qg = Math.floor(g / 64); // 0-3
    const qb = Math.floor(b / 64); // 0-3
    
    quantized[i] = (qr << 4) | (qg << 2) | qb;
  }
  
  // Find largest connected region of one color using flood fill
  const visited = new Set<number>();
  let largestSize = 0;
  
  for (let i = 0; i < quantized.length; i++) {
    if (visited.has(i)) continue;
    
    const color = quantized[i] ?? 0;
    const regionSize = floodFill(quantized, targetWidth, targetHeight, i, color, visited);
    largestSize = Math.max(largestSize, regionSize);
  }
  
  return largestSize / (targetWidth * targetHeight);
}

/**
 * Flood fill to find connected region of same color (4-neighbor)
 */
function floodFill(quantized: Uint8Array, width: number, height: number, start: number, color: number, visited: Set<number>): number {
  const queue = [start];
  let size = 0;
  
  while (queue.length > 0) {
    const i = queue.shift();
    if (i === undefined || visited.has(i) || (quantized[i] ?? 255) !== color) continue;
    
    visited.add(i);
    size++;
    
    // Add 4-neighbors
    const x = i % width;
    const y = Math.floor(i / width);
    
    if (x > 0) queue.push(i - 1);
    if (x < width - 1) queue.push(i + 1);
    if (y > 0) queue.push(i - width);
    if (y < height - 1) queue.push(i + width);
  }
  
  return size;
}

/** Hue buckets that only say how light a picture is. The brightness words already say that, so a colour line leaves them out. */
export const TONE_ONLY: ReadonlySet<string> = new Set(["dark", "light grey"]);

/**
 * Plain words for a median brightness and contrast, with the number kept beside them on its 0–1 scale.
 * The bands are fixed wording, not a judgment of the thumbnails: brightness under 0.35 is dark and from 0.65 bright;
 * contrast under 0.3 is low and from 0.5 strong.
 */
export function thumbnailToneWords(brightness: number, contrast: number, lang: "en" | "vi"): { brightness: string; contrast: string } {
  const b = brightness.toFixed(2);
  const c = contrast.toFixed(2);
  const tone = brightness < 0.35 ? (lang === "vi" ? "tối" : "dark") : brightness < 0.65 ? (lang === "vi" ? "sáng vừa" : "mid-tone") : lang === "vi" ? "sáng" : "bright";
  const punch = contrast < 0.3 ? (lang === "vi" ? "thấp" : "low") : contrast < 0.5 ? (lang === "vi" ? "vừa" : "medium") : lang === "vi" ? "mạnh" : "strong";
  return lang === "vi"
    ? { brightness: `phần lớn ảnh ${tone} (độ sáng đứng giữa ${b}, thang 0 là đen đến 1 là trắng)`, contrast: `độ tương phản ${punch} (${c} trên thang 0 đến 1)` }
    : { brightness: `mostly ${tone} thumbnails (median brightness ${b}, on a scale from 0 black to 1 white)`, contrast: `${punch} contrast (median ${c} on a 0 to 1 scale)` };
}
