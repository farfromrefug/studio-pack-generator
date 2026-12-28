import { assertEquals } from "@std/assert";
import {
  analyzeGrouping,
  groupFiles,
  parseFfMetadata,
  parseModeAnswer,
  sortChapters,
  stripLeadingNumber,
  stripTrackNumbers,
  type TaggedFile,
  toAudioTags,
} from "./tags_group.ts";

function file(name: string, tags: TaggedFile["tags"]): TaggedFile {
  return { name, path: `/in/${name}`, tags };
}

// same shape as the "Astérix aux Jeux Olympiques / Le Combat des chefs" audio book :
// one album tag for both books, a global track number, "<book> - TrackNN" titles
const asterix = [
  ...[1, 2, 3, 4, 5].map((n) =>
    file(`0${n} a.mp3`, {
      title: `0${n} Asterix aux Jeux Olympiques - Track0${n}`,
      album: "Asterix aux Jeux Olympiques - Le Combat des chefs",
      track: n,
    })
  ),
  ...[1, 2, 3, 4, 5].map((n) =>
    file(`${n + 5} b.mp3`, {
      title: `${String(n + 5).padStart(2, "0")} Le Combat des chefs - Track0${n}`,
      album: "Asterix aux Jeux Olympiques - Le Combat des chefs",
      track: n + 5,
    })
  ),
];

Deno.test("parseFfMetadata", () => {
  const text = [
    ";FFMETADATA1",
    "album=Foo\\=Bar",
    "TITLE=a\\;b",
    "track=3/12",
    "multi=line1\\",
    "line2",
    "[STREAM]",
    "title=ignored",
  ].join("\n");
  assertEquals(parseFfMetadata(text), {
    album: "Foo=Bar",
    title: "a;b",
    track: "3/12",
    multi: "line1\nline2",
  });
});

Deno.test("toAudioTags", () => {
  assertEquals(
    toAudioTags({ track: "3/12", disc: "2", album_artist: "A", title: "" }),
    {
      title: undefined,
      album: undefined,
      artist: undefined,
      albumArtist: "A",
      track: 3,
      disc: 2,
    },
  );
});

Deno.test("stripTrackNumbers", () => {
  assertEquals(
    stripTrackNumbers("01 Asterix aux Jeux Olympiques - Track01"),
    "Asterix aux Jeux Olympiques",
  );
  assertEquals(stripTrackNumbers("Le Combat des chefs - Piste 05"), "Le Combat des chefs");
  assertEquals(stripTrackNumbers("Foo, Chapitre 3"), "Foo");
  assertEquals(stripTrackNumbers("Foo - 3"), "Foo");
  assertEquals(stripTrackNumbers("Piste 02"), "");
  // a sequel number is not a track number
  assertEquals(stripTrackNumbers("Rocky 2"), "Rocky 2");
  assertEquals(stripLeadingNumber("03 - Hello"), "Hello");
  // only the track number is removed when it is known
  assertEquals(stripLeadingNumber("03 - Hello", 3), "Hello");
  assertEquals(stripLeadingNumber("10 Things", 3), "10 Things");
});

Deno.test("groupFiles by album : one pack for the Astérix folder", () => {
  const p = groupFiles(asterix, "album", "src");
  assertEquals(p.groups.length, 1);
  assertEquals(p.groups[0].files.length, 10);
});

Deno.test("groupFiles by title-prefix : one pack per book", () => {
  const p = groupFiles(asterix, "title-prefix", "src");
  assertEquals(p.hasUnkeyed, false);
  assertEquals(p.groups.map((g) => [g.name, g.files.length]), [
    ["Asterix aux Jeux Olympiques", 5],
    ["Le Combat des chefs", 5],
  ]);
});

Deno.test("groupFiles : same key with different case/accents is a single group", () => {
  const p = groupFiles(
    [file("a", { album: "Astérix" }), file("b", { album: "ASTERIX " })],
    "album",
    "src",
  );
  assertEquals(p.groups.length, 1);
});

Deno.test("groupFiles : files without tag go in the fallback group", () => {
  const p = groupFiles(
    [file("a", { album: "A" }), file("b", {})],
    "album",
    "src",
  );
  assertEquals(p.hasUnkeyed, true);
  assertEquals(p.groups.map((g) => g.name), ["A", "src"]);
});

Deno.test("sortChapters : disc, track, then file order", () => {
  const sorted = sortChapters([
    file("z", { disc: 2, track: 1 }),
    file("y", { disc: 1, track: 2 }),
    file("x", { disc: 1, track: 1 }),
    file("w", {}),
    file("v", {}),
  ]);
  assertEquals(sorted.map((f) => f.name), ["x", "y", "z", "w", "v"]);
});

Deno.test("analyzeGrouping proposes title-prefix for the Astérix folder", () => {
  assertEquals(analyzeGrouping(asterix, "src").recommended, "title-prefix");
});

Deno.test("analyzeGrouping proposes album when albums split the files", () => {
  const files = [
    ...[1, 2].map((n) => file(`a${n}`, { album: "A", title: `A - ${n}` })),
    ...[1, 2].map((n) => file(`b${n}`, { album: "B", title: `B - ${n}` })),
  ];
  assertEquals(analyzeGrouping(files, "src").recommended, "album");
});

Deno.test("analyzeGrouping : single album, titles are only chapter numbers", () => {
  const files = [1, 2, 3].map((n) => file(`f${n}`, { album: "Book", title: `Chapitre ${n}` }));
  assertEquals(analyzeGrouping(files, "src").recommended, "album");
});

Deno.test("analyzeGrouping : no tags", () => {
  assertEquals(
    analyzeGrouping([file("a", {}), file("b", {})], "src").recommended,
    "none",
  );
});

Deno.test("parseModeAnswer", () => {
  assertEquals(parseModeAnswer("2"), "title-prefix");
  assertEquals(parseModeAnswer(" Album "), "album");
  assertEquals(parseModeAnswer("9"), undefined);
  assertEquals(parseModeAnswer("foo"), undefined);
});
