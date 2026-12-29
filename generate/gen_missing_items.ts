import type { Folder } from "../serialize/serialize-types.ts";
import {
  checkRunPermission,
  getFileAudioItem,
  getFileImageItem,
  getFolderAudioItem,
  getFolderImageItem,
  getNameWithoutExt,
  getNightModeAudioItem,
  isFolder,
  isStory,
} from "../utils/utils.ts";
import { generateImage } from "./gen_image.ts";
import { generateAudio } from "./gen_audio.ts";
import i18next from "https://deno.land/x/i18next@v23.15.1/index.js";
import { join } from "@std/path";
import { exists } from "@std/fs";
import type { StudioPackGenerator } from "../studio_pack_generator.ts";
import { sprintf } from "@std/fmt/printf";
import { recordGenerated } from "../utils/redo.ts";
import { emitProgress, warn } from "../utils/progress.ts";

function getTitle(name: string): string {
  if (/^[0-9]* *-? *$/.test(name)) {
    return name;
  } else {
    return /^[0-9]* *-? *(.*)$/.exec(name)?.[1].replace(/_/g, " ").trim()!;
  }
}

/** The TTS / ImageMagick commands only report their failure in the log : check the file */
async function checkGenerated(title: string, outputPath: string) {
  // OpenAI makes a mp3
  for (const path of [outputPath, outputPath.replace(/\.wav$/i, ".mp3")]) {
    try {
      if ((await Deno.stat(path)).size > 0) return;
    } catch { /* not found */ }
  }
  warn(`Generation failed for "${title}" (${outputPath})`);
}

async function genImage(title: string, outputPath: string, font: string) {
  emitProgress({ type: "item", step: "items", name: title });
  await generateImage(title, outputPath, font);
  await checkGenerated(title, outputPath);
}

async function genAudio(
  title: string,
  outputPath: string,
  lang: string,
  opt: StudioPackGenerator,
) {
  emitProgress({ type: "item", step: "items", name: title });
  await generateAudio(title, outputPath, lang, opt);
  await checkGenerated(title, outputPath);
}

export async function genMissingItems(
  folder: Folder,
  lang: string,
  isRoot: boolean,
  rootpath: string,
  opt: StudioPackGenerator,
) {
  if (!opt.skipImageItemGen || !opt.skipAudioItemGen) {
    await checkRunPermission();
    if (!opt.skipImageItemGen && !getFolderImageItem(folder)) {
      if (
        isRoot &&
        opt.useThumbnailAsRootImage &&
        (await exists(join(rootpath, "thumbnail.png")))
      ) {
        await Deno.copyFile(
          join(rootpath, "thumbnail.png"),
          `${rootpath}/0-item.png`,
        );
      } else {
        await genImage(
          getTitle(folder.name),
          `${rootpath}/0-item.png`,
          opt.imageItemGenFont,
        );
      }
      await recordGenerated(rootpath, "images", "0-item.png");
    }
    if (!opt.skipAudioItemGen && !getFolderAudioItem(folder)) {
      await genAudio(
        getTitle(folder.name),
        `${rootpath}/0-item.wav`,
        lang,
        opt,
      );
      await recordGenerated(rootpath, "audioItems", "0-item.wav");
    }
    if (!opt.skipAudioItemGen && isRoot && !getNightModeAudioItem(folder)) {
      await genAudio(
        opt.i18n?.["NightModeTransition"] || i18next.t("NightModeTransition"),
        `${rootpath}/0-night-mode.wav`,
        lang,
        opt,
      );
      await recordGenerated(rootpath, "audioItems", "0-night-mode.wav");
    }

    for (const file of folder.files) {
      if (isFolder(file)) {
        await genMissingItems(
          file,
          lang,
          false,
          join(rootpath, file.name),
          opt,
        );
      } else if (isStory(file)) {
        let title = getTitle(getNameWithoutExt(file.name));
        const metadataPath = join(
          rootpath,
          getNameWithoutExt(file.name) + "-metadata.json",
        );
        if (await exists(metadataPath)) {
          try {
            const metadata = JSON.parse(await Deno.readTextFile(metadataPath));
            title = metadata?.title ?? title;
            if (metadata.episode != undefined) {
              // we add the episode number to the tts/image for easy reading on the lunii
              title = sprintf(opt.i18n?.["episode"] || i18next.t("episode"), metadata.episode) + title;
            }
          } catch (error) {
            console.error(
              `error reading json metadata: ${metadataPath}`,
              error,
            );
          }
        }
        if (!opt.skipImageItemGen && !getFileImageItem(file, folder)) {
          await genImage(
            title,
            `${rootpath}/${getNameWithoutExt(file.name)}-generated.item.png`,
            opt.imageItemGenFont,
          );
          await recordGenerated(
            rootpath,
            "images",
            `${getNameWithoutExt(file.name)}-generated.item.png`,
          );
        }
        if (!opt.skipAudioItemGen && !getFileAudioItem(file, folder)) {
          await genAudio(
            title,
            `${rootpath}/${getNameWithoutExt(file.name)}-generated.item.wav`,
            lang,
            opt,
          );
          await recordGenerated(
            rootpath,
            "audioItems",
            `${getNameWithoutExt(file.name)}-generated.item.wav`,
          );
        }
      }
    }
  }
}
