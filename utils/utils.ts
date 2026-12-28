import type { File, Folder } from "../serialize/serialize-types.ts";
import { bgBlue, bgGreen, bgRed } from "@std/fmt/colors";
import $ from "@david/dax";

import { getFfmpegCommand } from "./external_commands.ts";
import { readDominantColor } from "./dominant_color.ts";
import type { StudioPackGenerator } from "../studio_pack_generator.ts";

export const extensionRegEx = /\.([^.?]+)(\?.*)?$/i;
export const folderAudioItemRegEx = /^0-item\.(ogg|opus|wav|mp3|m4a)$/i;
export const nightModeAudioItemRegEx = /^0-night-mode\.(ogg|opus|wav|mp3|m4a)$/i;
export const folderImageItemRegEx = /^0-item\.(png|jpg|jpeg|bmp)$/i;
export const fileAudioItemRegEx = /\.item\.(ogg|opus|wav|mp3|m4a)$/i;
export const fileImageItemRegEx = /\.item\.(png|jpg|jpeg|bmp)$/i;
export const storyRegEx = /\.(ogg|opus|wav|mp3|m4a)$/i;
export const itemsRegEx = [
  folderAudioItemRegEx,
  folderImageItemRegEx,
  fileAudioItemRegEx,
  fileImageItemRegEx,
  nightModeAudioItemRegEx,
];

export function isFolder(f: Folder | File): f is Folder {
  return !!(f as Folder).files;
}

export function isFile(f: Folder | File): boolean {
  return !(f as Folder).files;
}

export function getNameWithoutExt(name: string): string {
  return /(.*)\.[^.]+$/.test(name) ? /(.*)\.[^.]+$/.exec(name)![1] : name;
}

export function getExtension(name: string | undefined): string {
  if (name) {
    return extensionRegEx.exec(name)?.[1] || "";
  }
  return "";
}

export function getFolderAudioItem(folder: Folder) {
  const file = folder.files.find((f) =>
    folderAudioItemRegEx.test(f.name)
  ) as File;
  if (file) {
    return {
      assetName: `${file.sha1}.${getExtension(file.name)}`,
      path: file.path,
    };
  } else {
    return null;
  }
}

export function getNightModeAudioItem(folder: Folder) {
  const file = folder.files.find((f) =>
    nightModeAudioItemRegEx.test(f.name)
  ) as File;
  if (file) {
    return `${file.sha1}.${getExtension(file.name)}`;
  } else {
    return null;
  }
}

export function getFolderImageItem(folder: Folder) {
  const file = folder.files.find((f) =>
    folderImageItemRegEx.test(f.name)
  ) as File;
  if (file) {
    return {
      assetName: `${file.sha1}.${getExtension(file.name)}`,
      path: file.path,
    };
  } else {
    return null;
  }
}

export function getFileAudioItem(file: File, parent: Folder) {
  const nameWithoutExt = rmDiacritic(getNameWithoutExt(file.name));
  const audioItem = parent.files.find(
    (f) =>
      getNameWithoutExt(rmDiacritic(f.name)).replace(
          /(-generated)?.item$/,
          "",
        ) === rmDiacritic(nameWithoutExt) && fileAudioItemRegEx.test(f.name),
  ) as File;
  if (audioItem) {
    return {
      assetName: `${audioItem.sha1}.${getExtension(audioItem.name)}`,
      path: audioItem.path,
    };
  } else {
    return null;
  }
}

export function getFileImageItem(file: File, parent: Folder) {
  const nameWithoutExt = getNameWithoutExt(file.name);
  const ImageItem = parent.files.find(
    (f) =>
      getNameWithoutExt(rmDiacritic(f.name)).replace(
          /(-generated)?.item$/,
          "",
        ) === // TODO handle all cases of .item ! all ItemRegEx... all generations
        rmDiacritic(nameWithoutExt) && fileImageItemRegEx.test(f.name),
  ) as File;
  if (ImageItem) {
    return {
      assetName: `${ImageItem.sha1}.${getExtension(ImageItem.name)}`,
      path: ImageItem.path,
    };
  } else {
    return null;
  }
}

export function getFileAudioStory(file: File) {
  return {
    assetName: `${file.sha1}.${getExtension(file.name)}`,
    path: file.path,
  };
}

export function isStory(file: File): boolean {
  return (
    storyRegEx.test(file.name) &&
    !itemsRegEx.some((regex) => regex.test(file.name))
  );
}

export function isZipFile(file: File): boolean {
  return /\.zip$/i.test(file.name);
}

export function isAudioItem(file: File) {
  return (
    fileAudioItemRegEx.test(file.name) || folderAudioItemRegEx.test(file.name)
  );
}

export function isImageItem(file: File) {
  return (
    fileImageItemRegEx.test(file.name) || folderImageItemRegEx.test(file.name)
  );
}

export function firstStoryFile(folder: Folder) {
  return folder.files.find(
    (f) =>
      storyRegEx.test(f.name) &&
      !itemsRegEx.some((regex) => regex.test(f.name)),
  ) as File;
}

export function convertPath(path: string, opt: StudioPackGenerator) {
  return Deno.build.os === "windows" && !opt.skipWsl
    ? convWindowsWslPath(path)
    : path;
}

export function convWindowsWslPath(path: string, cwd?: string): string {
  const groups = /^[a-z]:/i.test(path)
    ? /(^.)(.*)$/.exec(path)
    : /(^.)(.*)$/.exec((cwd || Deno.cwd()) + "/" + path);
  return (
    "/mnt/" +
    groups?.[1].toLowerCase() +
    groups?.[2].replace(/\\/g, "/").replace(/:/g, "")
  );
}

export function uniq(items: string[]): string[] {
  return [...new Set(items)];
}

/**
 * How an image gets the 320x240 ratio of the Lunii screen :
 * pad = black borders, crop = fill the screen (the image is cut),
 * color = the whole image is kept, borders have the main color of the image
 */
export type ImageFit = "pad" | "crop" | "color";

export function getImageFit(
  opt: Pick<StudioPackGenerator, "cropImages" | "fitImages">,
): ImageFit {
  return opt.fitImages ? "color" : opt.cropImages ? "crop" : "pad";
}

export function imageItemFilter(fit: ImageFit, color = "#000000"): string {
  switch (fit) {
    case "crop":
      return "scale=320:240:force_original_aspect_ratio=increase,crop=320:240";
    case "color":
      return `scale=320:240:force_original_aspect_ratio=decrease,pad=320:240:(ow-iw)/2:(oh-ih)/2:color=${
        color.replace("#", "0x")
      }`;
    default:
      return "scale=320:240:force_original_aspect_ratio=decrease,pad='320:240:(ow-iw)/2:(oh-ih)/2'";
  }
}

export async function convertToImageItem(
  inputPath: string,
  outputPath: string,
  fit: ImageFit = "pad",
) {
  console.log(bgBlue(`Try convert ${inputPath} → ${outputPath}`));

  const ffmpegCommand = await getFfmpegCommand();
  const filter = imageItemFilter(
    fit,
    fit === "color" ? await readDominantColor(inputPath) : undefined,
  );

  const cmd = [
    ffmpegCommand,
    ...ffmpegCommand.splice(1),
    "-i",
    inputPath,
    "-vf",
    filter,
    "-y",
    outputPath,
  ];
  const result = await $`${cmd}`.noThrow().stdout("null").stderr("piped");
  if (result.code === 0) {
    console.log(bgGreen("→ OK"));
  } else {
    console.log(bgRed("→ KO :"));
    console.log(result.stderr);
  }
}

let runPermissionOk = false;

export async function checkRunPermission() {
  if (!runPermissionOk) {
    if ((await Deno.permissions.query({ name: "run" })).state !== "granted") {
      throw new Error(`Missing Deno run permission ! add "--allow-run"`);
    }
    runPermissionOk = true;
  }
}

export function rmDiacritic(s: string) {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

export function convertToValidFilename(name: string): string {
  // first we remove all unwanted chars. Then we "trim" the spaces
  return name
    .replace(/[^A-Za-zÀ-ÖØ-öø-ÿ0-9_\-.,()'! ]/g, " ")
    .replace(/\s{1,}/, " ")
    .trim();
}

export function cleanStageName(name: string): string {
  return name
    .replace(/^\d* *-? */g, "")
    .replace(/\.[^/.]+$/, "")
    .trim();
}
export function groupBy<T>(
  array: T[],
  predicate: (value: T, index: number, array: T[]) => string,
) {
  return array.reduce(
    (acc, value, index, array) => {
      (acc[predicate(value, index, array)] ||= []).push(value);
      return acc;
    },
    {} as { [key: string]: T[] },
  );
}

export function getSpgDirPath() {
  return $.path(
    Deno.mainModule.includes("deno-compile")
      ? Deno.execPath()
      : Deno.mainModule,
  ).resolve("..");
}
