import { assertEquals } from "@std/assert";
import { join } from "@std/path";
import { applyMoves, planMoves, readExistingChapters } from "./tags_reorder.ts";

const slot = (base: string, title: string, key: string) => ({ base, title, key });

Deno.test("planMoves : reversed chapters swap their files", () => {
  const existing = [
    { base: "001 A", title: "A", key: "a" },
    { base: "002 B", title: "B", key: "b" },
  ];
  const wanted = [slot("001 B", "B", "b"), slot("002 A", "A", "a")];
  assertEquals(planMoves(existing, wanted), [
    { from: "002 B", to: "001 B", keepGenerated: true },
    { from: "001 A", to: "002 A", keepGenerated: true },
  ]);
});

Deno.test("planMoves : same position, new or ambiguous chapters are left alone", () => {
  const existing = [
    { base: "001 A", title: "A", key: "a" },
    { base: "002 D", title: "D", key: "d" },
    { base: "003 D", title: "D", key: "d" },
  ];
  const wanted = [
    slot("001 A", "A", "a"),
    slot("002 N", "N", "new"),
    slot("003 D", "D", "d"),
    slot("004 D", "D", "d"),
  ];
  assertEquals(planMoves(existing, wanted), []);
});

Deno.test("planMoves : a generated title that says another thing is not kept", () => {
  const moves = planMoves(
    [{ base: "001 Chapter 1", title: "Chapter 1", key: "a" }],
    [slot("002 Chapter 2", "Chapter 2", "a")],
  );
  assertEquals(moves[0].keepGenerated, false);
});

Deno.test("applyMoves : files follow their chapter, the generated ones too", async () => {
  const dir = await Deno.makeTempDir();
  try {
    const write = (name: string, text: string) => Deno.writeTextFile(join(dir, name), text);
    await write("001 A.mp3", "audio a");
    await write("001 A.mp3.bak", "original a");
    await write("001 A.mp3__skip-convert", "");
    await write("001 A-metadata.json", JSON.stringify({ title: "A", tags: { t: "a" } }));
    await write("001 A-generated.item.png", "img a");
    await write("002 B.mp3", "audio b");
    await write("002 B-metadata.json", JSON.stringify({ title: "B", tags: { t: "b" } }));
    await write("002 B-generated.item.png", "img b");
    await write(
      ".spg-generated.json",
      JSON.stringify({
        images: ["001 A-generated.item", "002 B-generated.item", "0-item"],
        audioItems: [],
      }),
    );

    const existing = await readExistingChapters(dir);
    const moves = planMoves(existing, [
      slot("001 B", "B", JSON.stringify({ t: "b" })),
      slot("002 A", "A", JSON.stringify({ t: "a" })),
    ]);
    assertEquals(moves.length, 2);
    await applyMoves(dir, moves);

    const read = (name: string) => Deno.readTextFile(join(dir, name));
    assertEquals(await read("001 B.mp3"), "audio b");
    assertEquals(await read("001 B-generated.item.png"), "img b");
    assertEquals(await read("002 A.mp3"), "audio a");
    assertEquals(await read("002 A.mp3.bak"), "original a");
    assertEquals(await read("002 A-generated.item.png"), "img a");
    assertEquals((await Deno.stat(join(dir, "002 A.mp3__skip-convert"))).isFile, true);
    const names = [];
    for await (const e of Deno.readDir(dir)) names.push(e.name);
    assertEquals(names.length, 9);
    assertEquals(JSON.parse(await read(".spg-generated.json")).images.sort(), [
      "0-item",
      "001 B-generated.item",
      "002 A-generated.item",
    ]);
  } finally {
    await Deno.remove(dir, { recursive: true });
  }
});

Deno.test("applyMoves : the generated files of a chapter whose title changed are dropped", async () => {
  const dir = await Deno.makeTempDir();
  try {
    await Deno.writeTextFile(join(dir, "001 Chapter 1.mp3"), "audio");
    await Deno.writeTextFile(join(dir, "001 Chapter 1-generated.item.png"), "img");
    await Deno.writeTextFile(
      join(dir, ".spg-generated.json"),
      JSON.stringify({ images: ["001 Chapter 1-generated.item"], audioItems: [] }),
    );
    await applyMoves(dir, [{ from: "001 Chapter 1", to: "002 Chapter 2", keepGenerated: false }]);
    const names = [];
    for await (const e of Deno.readDir(dir)) names.push(e.name);
    assertEquals(names.sort(), [".spg-generated.json", "002 Chapter 2.mp3"]);
    assertEquals(JSON.parse(await Deno.readTextFile(join(dir, ".spg-generated.json"))).images, []);
  } finally {
    await Deno.remove(dir, { recursive: true });
  }
});
