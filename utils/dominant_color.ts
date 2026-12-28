import { getFfmpegCommand } from "./external_commands.ts";
import $ from "@david/dax";

const SAMPLE_SIZE = 32;
export const DEFAULT_BACKGROUND = "#000000";

/**
 * Main color of raw rgb24 pixels : the most frequent color once quantized (4 bits per channel),
 * averaged over the pixels of that bin. An average of all the pixels would give a muddy color
 * for an image made of a flat background and a subject.
 */
export function dominantColor(rgb: Uint8Array): string {
  const bins = new Map<number, { count: number; r: number; g: number; b: number }>();
  for (let i = 0; i + 2 < rgb.length; i += 3) {
    const r = rgb[i], g = rgb[i + 1], b = rgb[i + 2];
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const bin = bins.get(key);
    if (bin) {
      bin.count++;
      bin.r += r;
      bin.g += g;
      bin.b += b;
    } else {
      bins.set(key, { count: 1, r, g, b });
    }
  }
  let best: { count: number; r: number; g: number; b: number } | undefined;
  for (const bin of bins.values()) {
    if (!best || bin.count > best.count) best = bin;
  }
  if (!best) return DEFAULT_BACKGROUND;
  const hex = (sum: number) => Math.round(sum / best!.count).toString(16).padStart(2, "0");
  return `#${hex(best.r)}${hex(best.g)}${hex(best.b)}`;
}

/** Main color ("#rrggbb") of an image (or of the cover embedded in an audio file) */
export async function readDominantColor(inputPath: string): Promise<string> {
  const cmd = [
    ...(await getFfmpegCommand()),
    "-v",
    "error",
    "-i",
    inputPath,
    "-an",
    "-frames:v",
    "1",
    "-vf",
    `scale=${SAMPLE_SIZE}:${SAMPLE_SIZE}:flags=area`,
    "-f",
    "rawvideo",
    "-pix_fmt",
    "rgb24",
    "-",
  ];
  const bytes = await $`${cmd}`.noThrow().stderr("null").bytes();
  return bytes.length ? dominantColor(bytes) : DEFAULT_BACKGROUND;
}
