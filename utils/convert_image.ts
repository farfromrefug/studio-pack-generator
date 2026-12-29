import {
  checkRunPermission,
  fileImageItemRegEx,
  folderImageItemRegEx,
  getExtension,
  getImageFit,
  type ImageFit,
  isFolder,
  isImageItem,
} from "./utils.ts";
import { exists } from "@std/fs";
import { bgBlue, bgGreen, bgRed } from "@std/fmt/colors";
import { join } from "@std/path";
import $ from "@david/dax";

import type { Folder } from "../serialize/serialize-types.ts";
import { getConvertCommand } from "./external_commands.ts";
import { StudioPackGenerator } from "../studio_pack_generator.ts";
import { emitProgress } from "./progress.ts";
import { readDominantColor } from "./dominant_color.ts";
import { applyThumbnailTransforms } from "../generate/gen_image.ts";

export async function convertImageOfFolder(
  rootpath: string,
  folder: Folder,
  opt: StudioPackGenerator,
) {
  await checkRunPermission();
  const thumbnailTransforms = opt.thumbnailTransforms ?? [];
  const shouldTransform = thumbnailTransforms.length > 0;
  for (const file of folder.files) {
    if (isFolder(file)) {
      await convertImageOfFolder(join(rootpath, file.name), file, opt);
    } else if (isImageItem(file)) {
      const inputPath = join(rootpath, file.name);
      const outPath = join(rootpath, file.name.replace('.jpg', '.png'));
      const skipPath = `${join(rootpath, file.name)}__skip-convert`;
      if (!(await exists(skipPath))) {
        emitProgress({ type: "item", step: "convert-images", name: file.name });
        if (!(await checkImageFormat(inputPath))) {
          await Deno.copyFile(inputPath, `${inputPath}.bak`);
          const tmpPath = await Deno.makeTempFile({
            dir: rootpath,
            suffix: `.${getExtension(file.name)}`,
          });
          await Deno.copyFile(inputPath, tmpPath);
          await Deno.remove(inputPath);
          await convertImageFile(tmpPath, outPath, getImageFit(opt));
          if (shouldTransform) {
            const title =file.name.split(' - ')[1]?.split('.item')[0]
            await applyThumbnailTransforms(
              outPath,
              outPath,
              thumbnailTransforms,
              title,
              opt.imageItemGenFont,
            );
          }
          await Deno.remove(tmpPath);
        }
        await Deno.writeTextFile(skipPath, "");
      }
    }
  }
}


export async function transformImageOfFolder(
  rootpath: string,
  folder: Folder,
  opt: StudioPackGenerator,
) {
  await checkRunPermission();
  const thumbnailTransforms = opt.thumbnailTransforms ?? [];
  const shouldTransform = thumbnailTransforms.length > 0;
  if (!shouldTransform) {
    return;
  }
  for (const file of folder.files) {
    if (isFolder(file)) {
      await transformImageOfFolder(join(rootpath, file.name), file, opt);
    } else if (fileImageItemRegEx.test(file.name) && !folderImageItemRegEx.test(file.name)) {
      const inputPath = join(rootpath, file.name);
      const outPath = join(rootpath, file.name.replace('.jpg', '.png'));
      const skipPath = `${join(rootpath, file.name)}__skip-convert`;
      if (!(await exists(skipPath))) {
        await Deno.copyFile(inputPath, `${inputPath}.bak`);
        const tmpPath = await Deno.makeTempFile({
          dir: rootpath,
          suffix: `.${getExtension(file.name)}`,
        });
        await Deno.copyFile(inputPath, tmpPath);
        await Deno.remove(inputPath);
        if (shouldTransform) {
          const title =file.name.split(' - ')[1]?.split('.item')[0]
          await applyThumbnailTransforms(
            tmpPath,
            outPath,
            thumbnailTransforms,
            title,
            opt.imageItemGenFont,
          );
        }
        await Deno.remove(tmpPath);
        await Deno.writeTextFile(skipPath, "");
      }
    }
  }
}

async function convertImageFile(
  inputPath: string,
  outputPath: string,
  fit: ImageFit = "pad",
) {
  console.log(bgBlue(`Convert file ${inputPath} → ${outputPath}`));
  const convertCommand = await getConvertCommand();
  const cmd = fit === "color"
    ? [
      ...convertCommand,
      inputPath,
      "-resize",
      "320x240",
      "-background",
      await readDominantColor(inputPath),
      "-gravity",
      "center",
      "-extent",
      "320x240",
      outputPath,
    ]
    : fit === "crop"
    ? [
      ...convertCommand,
      inputPath,
      "-resize",
      "320x240^",
      "-gravity",
      "center",
      "-extent",
      "320x240",
      outputPath,
    ]
    : [
      ...convertCommand,
      inputPath,
      "-resize",
      "320x240",
      "-background",
      "black",
      "-gravity",
      "center",
      "-extent",
      "300x220",
      outputPath,
    ];
  console.log(bgBlue('"' + cmd.join('" "') + '"'));
  const result = $`${cmd}`.noThrow().stdout("null").stderr("null");
  if ((await result).code === 0) {
    console.log(bgGreen("→ OK"));
  } else {
    console.log(bgRed("→ KO"));
  }
}

async function checkImageFormat(filePath: string) {
  const info = await getImageInfo(filePath);
  const isOk = /^320x240$/m.test(info);
  console.log(
    bgBlue(`checkImageFormat of ${filePath} : Format is ${isOk ? "OK" : "KO"}`),
  );
  return isOk;
}

async function getImageInfo(filePath: string): Promise<string> {
  console.log(bgBlue(`get info of file ${filePath}`));
  const tmpPath = await Deno.makeTempFile();
  const cmd = [
    ...(await getConvertCommand()),
    filePath,
    "-format",
    "%wx%h",
    "-identify",
    tmpPath,
  ];
  const result = await $`${cmd}`.noThrow().stdout("piped");
  await Deno.remove(tmpPath);
  let info = "";
  if (result.code === 0) {
    info = result.stdout;
  }
  // console.log(bgGreen("info=" + info));
  return info;
}
