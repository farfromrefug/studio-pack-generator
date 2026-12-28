import { assertEquals } from "@std/assert";
import { join } from "@std/path";
import { exists } from "@std/fs";
import { StudioPackGenerator } from "../studio_pack_generator.ts";
import { changedGroups, explicitRedo, finishRedo, recordGenerated, redoFolder, writeSignature } from "./redo.ts";

async function withDir(test: (dir: string) => Promise<void>) {
  const dir = await Deno.makeTempDir();
  try {
    await test(dir);
  } finally {
    await Deno.remove(dir, { recursive: true });
  }
}

const touch = (dir: string, ...names: string[]) => Promise.all(names.map((n) => Deno.writeTextFile(join(dir, n), n)));

Deno.test("redo audio : the original is restored and converted again", async () => {
  await withDir(async (dir) => {
    await touch(dir, "a.m4a.bak", "a.mp3", "a.mp3__skip-convert", "b.mp3__skip-convert");
    await redoFolder(dir, new Set(["audio"]));
    assertEquals(await Deno.readTextFile(join(dir, "a.m4a")), "a.m4a.bak");
    assertEquals(await exists(join(dir, "a.mp3")), false);
    assertEquals(await exists(join(dir, "a.mp3__skip-convert")), false);
    assertEquals(await exists(join(dir, "a.m4a.bak")), false);
    // a file that was not converted (already ok) only loses its marker
    assertEquals(await exists(join(dir, "b.mp3__skip-convert")), false);
  });
});

Deno.test("redo images : generated images are removed, the audio is untouched", async () => {
  await withDir(async (dir) => {
    await touch(
      dir,
      "x-generated.item.png",
      "x-generated.item.png__skip-convert",
      "x-generated.item.mp3",
      "y.item.jpg.bak",
      "y.item.png",
      "y.item.jpg__skip-convert",
      "keep.item.png",
    );
    await recordGenerated(dir, "images", "x-generated.item.png");
    await recordGenerated(dir, "audioItems", "x-generated.item.wav");
    await redoFolder(dir, new Set(["images"]));
    assertEquals(await exists(join(dir, "x-generated.item.png")), false);
    assertEquals(await exists(join(dir, "x-generated.item.png__skip-convert")), false);
    // the spoken title is another group
    assertEquals(await exists(join(dir, "x-generated.item.mp3")), true);
    // the converted image goes back to its original
    assertEquals(await exists(join(dir, "y.item.jpg")), true);
    assertEquals(await exists(join(dir, "y.item.png")), false);
    assertEquals(await exists(join(dir, "keep.item.png")), true);
  });
});

Deno.test("redo audioItems : also the converted version of a generated wav, in sub folders", async () => {
  await withDir(async (dir) => {
    const sub = join(dir, "chapters");
    await Deno.mkdir(sub);
    // no manifest : the name says it was generated
    await touch(sub, "1-generated.item.mp3", "1-generated.item.wav.bak", "1.mp3");
    await redoFolder(dir, new Set(["audioItems"]));
    assertEquals(await exists(join(sub, "1-generated.item.mp3")), false);
    assertEquals(await exists(join(sub, "1-generated.item.wav.bak")), false);
    assertEquals(await exists(join(sub, "1.mp3")), true);
  });
});

Deno.test("changedGroups : only the groups whose options changed", async () => {
  await withDir(async (dir) => {
    const opt = new StudioPackGenerator();
    // first run : nothing to compare with
    assertEquals([...(await changedGroups(dir, opt))], []);
    await writeSignature(dir, opt);
    assertEquals([...(await changedGroups(dir, opt))], []);

    const changed = Object.assign(new StudioPackGenerator(), { fitImages: true, lang: "en-US" });
    assertEquals([...(await changedGroups(dir, changed))].sort(), ["audioItems", "images"]);
    // the options that change nothing of the generated files
    const same = Object.assign(new StudioPackGenerator(), { rssMinDuration: 10, nightMode: true });
    assertEquals([...(await changedGroups(dir, same))], []);
  });
});

Deno.test("explicitRedo", () => {
  const opt = Object.assign(new StudioPackGenerator(), { redoImages: true, redoAudio: true });
  assertEquals([...explicitRedo(opt)].sort(), ["audio", "images"]);
});

Deno.test("finishRedo : the old file is dropped if a new one was made, put back if not", async () => {
  await withDir(async (dir) => {
    await touch(dir, "a-generated.item.mp3", "b-generated.item.mp3", "b-generated.item.wav.bak");
    await recordGenerated(dir, "audioItems", "a-generated.item.wav");
    await recordGenerated(dir, "audioItems", "b-generated.item.wav");
    await redoFolder(dir, new Set(["audioItems"]));
    assertEquals(await exists(join(dir, "a-generated.item.mp3")), false);

    // "a" is generated again (converted), "b" failed
    await touch(dir, "a-generated.item.mp3");
    const { kept } = await finishRedo(dir);
    assertEquals(kept.map((p) => p.split("/").pop()).sort(), ["b-generated.item.mp3"]);
    assertEquals(await exists(join(dir, "a-generated.item.mp3.redo")), false);
    assertEquals(await exists(join(dir, "b-generated.item.mp3")), true);
    assertEquals(await exists(join(dir, "b-generated.item.wav.bak")), true);
    assertEquals(await exists(join(dir, "b-generated.item.mp3.redo")), false);
  });
});

Deno.test("redo audioItems : the menu title of a folder generated before the manifest", async () => {
  await withDir(async (dir) => {
    // converted wav : only its backup remains
    await touch(dir, "0-item.mp3", "0-item.wav.bak", "0-night-mode.wav", "0-item.png");
    await redoFolder(dir, new Set(["audioItems"]));
    assertEquals(await exists(join(dir, "0-item.mp3")), false);
    assertEquals(await exists(join(dir, "0-night-mode.wav")), false);
    assertEquals(await exists(join(dir, "0-item.png")), true);
  });
});

Deno.test("redo audioItems : a 0-item.mp3 given by the user is kept", async () => {
  await withDir(async (dir) => {
    await touch(dir, "0-item.mp3");
    await redoFolder(dir, new Set(["audioItems"]));
    assertEquals(await exists(join(dir, "0-item.mp3")), true);
  });
});
