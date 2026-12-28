import { assertEquals } from "@std/assert";
import { DEFAULT_BACKGROUND, dominantColor } from "./dominant_color.ts";
import { imageItemFilter } from "./utils.ts";

function pixels(...colors: [number, number, number, number][]): Uint8Array {
  const out: number[] = [];
  for (const [r, g, b, count] of colors) {
    for (let i = 0; i < count; i++) out.push(r, g, b);
  }
  return new Uint8Array(out);
}

Deno.test("dominantColor : flat background wins over a bigger variety of other colors", () => {
  // 60% red background, a subject made of many different colors
  const rgb = pixels([230, 20, 40, 60], [10, 10, 30, 15], [250, 200, 20, 15], [20, 120, 200, 10]);
  assertEquals(dominantColor(rgb), "#e61428");
});

Deno.test("dominantColor : averages the pixels of the winning bin", () => {
  assertEquals(dominantColor(pixels([200, 0, 0, 1], [204, 0, 0, 1])), "#ca0000");
});

Deno.test("dominantColor : empty image", () => {
  assertEquals(dominantColor(new Uint8Array()), DEFAULT_BACKGROUND);
});

Deno.test("imageItemFilter : color pads with the given color", () => {
  assertEquals(
    imageItemFilter("color", "#e61428"),
    "scale=320:240:force_original_aspect_ratio=decrease,pad=320:240:(ow-iw)/2:(oh-ih)/2:color=0xe61428",
  );
  assertEquals(imageItemFilter("crop").endsWith("crop=320:240"), true);
});
