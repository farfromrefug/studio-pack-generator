import { assertEquals } from "@std/assert";
import { join } from "@std/path";
import { exists } from "@std/fs";
import { resetGeneratedImages } from "./tags_import.ts";

Deno.test("resetGeneratedImages : removes the generated images when the signature changes", async () => {
  const pack = await Deno.makeTempDir();
  try {
    const chapters = join(pack, "chapters");
    await Deno.mkdir(chapters);
    const files = [
      join(pack, "0-item.png"),
      join(pack, "0-item.png__skip-convert"),
      join(chapters, "001 a.item.png"),
      join(chapters, "001 a.item.png__skip-convert"),
      join(chapters, "001 a.mp3"),
      join(pack, "thumbnail.png"),
    ];
    for (const f of files) await Deno.writeTextFile(f, "x");

    // first run : no signature yet, the images are regenerated
    assertEquals(await resetGeneratedImages(pack, chapters, "fit=color"), true);
    assertEquals(await exists(files[0]), false);
    assertEquals(await exists(files[2]), false);
    assertEquals(await exists(files[3]), false);
    assertEquals(await exists(files[4]), true);
    assertEquals(await exists(files[5]), true);

    // same signature : the new images are kept
    await Deno.writeTextFile(files[2], "new");
    assertEquals(await resetGeneratedImages(pack, chapters, "fit=color"), false);
    assertEquals(await exists(files[2]), true);

    assertEquals(await resetGeneratedImages(pack, chapters, "fit=crop"), true);
    assertEquals(await exists(files[2]), false);
  } finally {
    await Deno.remove(pack, { recursive: true });
  }
});
