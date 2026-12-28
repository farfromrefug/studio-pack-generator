import { assertEquals } from "@std/assert";
import { getZipName } from "./gen_pack.ts";

Deno.test("getZipName : dated by default, fixed with skipDate", () => {
  assertEquals(getZipName("Pack", "2026-12-28--10-00-00"), "Pack--2026-12-28--10-00-00.zip");
  assertEquals(getZipName("Pack", "2026-12-28--10-00-00", true), "Pack.zip");
});
