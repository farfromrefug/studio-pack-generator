import { expect, it } from "vitest";
import { baseName, formatSize } from "./format";

it("formats sizes", () => {
  expect(formatSize(12)).toBe("12 B");
  expect(formatSize(1536)).toBe("1.5 KB");
  expect(formatSize(25583425)).toBe("24 MB");
});

it("base name of unix and windows paths", () => {
  expect(baseName("/a/b/c.zip")).toBe("c.zip");
  expect(baseName("C:\\a\\b\\")).toBe("b");
});
