import { assertEquals } from "@std/assert";
import { resolveFont } from "./gen_image.ts";

Deno.test("resolveFont : a path or a font file is kept", async () => {
  assertEquals(await resolveFont("/a/b/Font.ttf"), "/a/b/Font.ttf");
  assertEquals(await resolveFont("Font.otf"), "Font.otf");
  assertEquals(await resolveFont(""), "");
});

Deno.test("resolveFont : an unknown name is kept for ImageMagick", async () => {
  assertEquals(await resolveFont("No-Such-Font-Anywhere"), "No-Such-Font-Anywhere");
});

Deno.test({
  name: "resolveFont : Arial is found as a file on macOS",
  ignore: Deno.build.os !== "darwin",
  fn: async () => {
    const font = await resolveFont("Arial");
    assertEquals(font.endsWith("/Arial.ttf"), true);
  },
});
