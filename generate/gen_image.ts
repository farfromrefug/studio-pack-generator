import { green, yellow } from "@std/fmt/colors";
import $ from "@david/dax";

import { getConvertCommand } from "../utils/external_commands.ts";

const FONT_EXT = /\.(ttf|otf|ttc)$/i;
const FALLBACK_FONTS = ["arial", "helvetica", "dejavusans", "liberationsans"];
const fontCache = new Map<string, string | null>();

function fontDirs(): string[] {
  const home = Deno.env.get("HOME") ?? "";
  switch (Deno.build.os) {
    case "darwin":
      return [
        "/System/Library/Fonts",
        "/Library/Fonts",
        `${home}/Library/Fonts`,
      ];
    case "linux":
      return ["/usr/share/fonts", `${home}/.fonts`, `${home}/.local/share/fonts`];
    default:
      return [];
  }
}

async function findFontFile(dir: string, wanted: string, depth = 3): Promise<string | null> {
  try {
    for await (const entry of Deno.readDir(dir)) {
      const path = `${dir}/${entry.name}`;
      if (entry.isDirectory && depth > 0) {
        const found = await findFontFile(path, wanted, depth - 1);
        if (found) return found;
      } else if (FONT_EXT.test(entry.name)) {
        const name = entry.name.replace(FONT_EXT, "").toLowerCase().replace(/[ _-]/g, "");
        if (name === wanted) return path;
      }
    }
  } catch { /* no such folder */ }
  return null;
}

/**
 * ImageMagick finds a font by name only if it knows the fonts of the system (fontconfig,
 * ghostscript...), which is not the case everywhere (macOS with brew) : give the file of the font.
 * Returns the given name when no file is found.
 */
export async function resolveFont(name: string): Promise<string> {
  if (!name || /[\\/]/.test(name) || FONT_EXT.test(name)) return name;
  const wanted = name.toLowerCase().replace(/[ _-]/g, "");
  if (!fontCache.has(wanted)) {
    let found: string | null = null;
    for (const dir of fontDirs()) {
      found = await findFontFile(dir, wanted);
      if (found) break;
    }
    fontCache.set(wanted, found);
  }
  return fontCache.get(wanted) ?? name;
}

async function fallbackFont(): Promise<string | undefined> {
  for (const name of FALLBACK_FONTS) {
    const file = await resolveFont(name);
    if (file !== name) return file;
  }
}

export async function generateImage(
  title: string,
  outputPath: string,
  fontName: string,
  extraArgs = {},
) {
  console.log(green(`Generate image to ${outputPath}`));
  const font = await resolveFont(fontName);
  await runGenerateImage(title, outputPath, font, extraArgs);
  if (!(await fileExists(outputPath))) {
    const fallback = await fallbackFont();
    if (fallback && fallback !== font) {
      console.log(yellow(`Font "${fontName}" not usable, try ${fallback}`));
      await runGenerateImage(title, outputPath, fallback, extraArgs);
    }
  }
}

async function fileExists(path: string): Promise<boolean> {
  try {
    return (await Deno.stat(path)).size > 0;
  } catch {
    return false;
  }
}

async function runGenerateImage(
  title: string,
  outputPath: string,
  fontName: string,
  extraArgs = {},
) {
  const args: Record<string, string> = Object.assign({
    background: "black",
    fill: "white",
    gravity: "center",
    size: "320x240",
    font: fontName,
  }, extraArgs);
  const convertCommand = await getConvertCommand();
  const cmd = [
    convertCommand[0],
    ...(convertCommand.splice(1)),
    ...Object.keys(args).map((k) => [`-${k}`, args[k]]).flat(),
    `caption:${title}`,
    outputPath,
  ];
  await $`${cmd}`.noThrow();
}
export async function convertImage(inputPath: string, outputPath: string) {
  console.log(green(`convert image ${inputPath} to ${outputPath}`));

  const convertCommand = await getConvertCommand();
  const cmd = [
    convertCommand[0],
    ...(convertCommand.splice(1)),
    inputPath,
    outputPath,
  ];
  await $`${cmd}`.noThrow();
}
