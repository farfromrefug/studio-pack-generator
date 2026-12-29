import type { File, Folder, Metadata } from "./serialize/serialize-types.ts";
import { fsToFolder } from "./serialize/fs.ts";
import { extractImagesFromAudio } from "./generate/extract_images_from_audio.ts";
import { genMissingItems } from "./generate/gen_missing_items.ts";
import { convertAudioOfFolder } from "./utils/convert_audio.ts";
import { folderToPack } from "./serialize/converter.ts";
import { serializePack } from "./serialize/serializer.ts";
import { getAssetsPaths } from "./serialize/assets.ts";
import { createPackZip } from "./utils/zip.ts";
import { downloadRss } from "./generate/rss_parser.ts";
import { importFromTags } from "./generate/tags_import.ts";
import { importFromYoutube } from "./generate/youtube.ts";
import { emitProgress, enableProgress, warn } from "./utils/progress.ts";
import { finishRedo, prepareRedo, writeSignature } from "./utils/redo.ts";
import { exists } from "@std/fs";
import { bgRed } from "@std/fmt/colors";
import { basename, dirname, join, resolve } from "@std/path";
import {
  checkRunPermission,
  convertToImageItem,
  fileImageItemRegEx,
  getImageFit,
  folderImageItemRegEx,
  getNightModeAudioItem,
  isFolder,
} from "./utils/utils.ts";
import { getLang, initI18n } from "./utils/i18n.ts";
import { convertImageOfFolder, transformImageOfFolder } from "./utils/convert_image.ts";
import $ from "@david/dax";
import type { StudioPackGenerator } from "./studio_pack_generator.ts";

async function genThumbnail(
  folder: Folder,
  storyPath: string,
  thumbnailFromFirstItem: boolean,
) {
  await checkRunPermission();
  const thumbnailPath = join(storyPath, "thumbnail.png");
  if (!(await exists(thumbnailPath))) {
    let itemFile: File | null = null;
    let thumbnailItemPath = storyPath;
    if (thumbnailFromFirstItem) {
      let files = folder.files;
      let insideFolder = files.find(isFolder);
      while (insideFolder) {
        files = insideFolder.files;
        thumbnailItemPath = join(thumbnailItemPath, insideFolder.name);
        insideFolder = files.find(isFolder);
      }
      itemFile = files.find((f) => fileImageItemRegEx.test(f.name)) as File;
    }
    if (!itemFile) {
      thumbnailItemPath = storyPath;
      itemFile = folder.files.find((f) =>
        folderImageItemRegEx.test(f.name)
      ) as File;
    }
    if (itemFile) {
      await convertToImageItem(
        join(thumbnailItemPath, itemFile.name),
        thumbnailPath,
      );
    }
  }
}

/** "<name>--<date>.zip", or "<name>.zip" that the next run overwrites */
export function getZipName(name: string, date: string, skipDate = false): string {
  return skipDate ? `${name}.zip` : `${name}--${date}.zip`;
}

export async function generatePack(opt: StudioPackGenerator) {
  if (
    opt.nightMode &&
    (opt.autoNextStoryTransition || opt.selectNextStoryAtEnd)
  ) {
    console.log(
      bgRed(
        "The night mode is incompatible with auto-next-story-transition or select-next-story-at-end options",
      ),
    );
    Deno.exit(4);
  }

  if (opt.youtube && !opt.markAsAudiobook) {
    opt.markAsPodcast = true;
  }
  if (opt.markAsPodcast && opt.markAsAudiobook) {
    console.log(
      bgRed("--mark-as-podcast and --mark-as-audiobook can't be used together"),
    );
    Deno.exit(4);
  }

  if (opt.cropImages && opt.fitImages) {
    console.log(
      bgRed("--crop-images and --fit-images can't be used together"),
    );
    Deno.exit(4);
  }

  enableProgress(opt.progressJson);
  const start = Date.now();
  const lang = opt.lang || (await getLang());
  await initI18n(lang);
  let pathsToHandle = [opt.storyPath];
  const uniformCoverPaths = new Set<string>();
  if (opt.storyPath.startsWith("http") && !opt.youtube) {
    emitProgress({ type: "phase", phase: "download" });
    pathsToHandle = await downloadRss(
      opt.storyPath,
      opt.outputFolder ? opt.outputFolder : ".",
      opt,
    );
    console.log(`downloaded in ${opt.storyPath}`);
  } else if (opt.youtube || opt.groupByTags || opt.groupBy) {
    emitProgress({ type: "phase", phase: opt.youtube ? "download" : "import" });
    const packs = opt.youtube
      ? await importFromYoutube(opt)
      : await importFromTags(opt);
    pathsToHandle = packs.map((p) => p.path);
    packs.filter((p) => p.uniformCover).forEach((p) => uniformCoverPaths.add(p.path));
  }
  emitProgress({ type: "packs", total: pathsToHandle.length });
  for (const [packIndex, storyPath] of pathsToHandle.entries()) {
    emitProgress({
      type: "pack",
      index: packIndex,
      total: pathsToHandle.length,
      name: basename(storyPath),
    });
    if (!opt.skipNotRss) {
      const redone = await prepareRedo(storyPath, opt);
      // the TTS cache is not keyed by the voice / language of every engine
      const stepOpt: StudioPackGenerator = redone.has("audioItems")
        ? Object.assign(Object.create(Object.getPrototypeOf(opt)), opt, {
          skipReadTtsCache: true,
        })
        : opt;
      let folder: Folder = await fsToFolder(storyPath, false);
      emitProgress({ type: "step", step: "images", pack: packIndex });
      if (!opt.skipExtractImageFromMp3) {
        await extractImagesFromAudio(
          storyPath,
          folder,
          uniformCoverPaths.has(storyPath),
          getImageFit(opt),
        );
        folder = await fsToFolder(storyPath, false);
      }
      if (!opt.skipImageItemGen) {
        await genThumbnail(folder, storyPath, opt.thumbnailFromFirstItem);
      }
      emitProgress({ type: "step", step: "items", pack: packIndex });
      if (!opt.skipImageItemGen || !opt.skipAudioItemGen) {
        await genMissingItems(folder, lang, true, storyPath, stepOpt);
        folder = await fsToFolder(storyPath, false);
      }
      emitProgress({ type: "step", step: "audio", pack: packIndex });
      if (!opt.skipAudioConvert) {
        await convertAudioOfFolder(
          storyPath,
          folder,
          !!opt.addDelay,
          opt.seekStory,
        );
      }
      emitProgress({ type: "step", step: "convert-images", pack: packIndex });
      if (!opt.skipImageConvert) {
        await convertImageOfFolder(storyPath, folder, opt);
      } else if (!opt.skipImageTransforms) {
        await transformImageOfFolder(storyPath, folder, opt);
      }
      const { kept } = await finishRedo(storyPath);
      if (kept.length) {
        warn(
          `${kept.length} generated file(s) could not be made again (is the TTS / ImageMagick installed and working ?), the previous ones are kept`,
        );
      }
      if (!opt.skipZipGeneration) {
        emitProgress({ type: "step", step: "zip", pack: packIndex });
        folder = await fsToFolder(storyPath, true);

        const metadata: Metadata = await getMetadata(storyPath, opt);
        const pack = await folderToPack(folder, metadata);
        const nightModeAudioItemName = getNightModeAudioItem(folder);
        const serializedPack = await serializePack(pack, opt, {
          autoNextStoryTransition: opt.autoNextStoryTransition,
          nightModeAudioItemName,
        });
        const assets = getAssetsPaths(serializedPack, folder);
        const date = new Date()
          .toISOString()
          .substring(0, 19)
          .replace("T", "--")
          .replaceAll(":", "-");
        const zipName = getZipName(basename(storyPath), date, opt.skipZipDate);
        const zipPath = opt.outputFolder
          ? join(opt.outputFolder, zipName)
          : join(dirname(storyPath), zipName);
        await createPackZip(zipPath, storyPath, serializedPack, assets);
        // absolute : the apps running the generator reveal / read this file from another cwd
        emitProgress({ type: "zip", path: resolve(zipPath) });
        console.log(
          `Done (${
            (Date.now() - start) / 1000
          } sec) :  ${storyPath} → ${zipPath}`,
        );
      }
    }
    await writeSignature(storyPath, opt);
    await $.path(`${storyPath}/0-config.json`).writeText(
      JSON.stringify(opt, null, " "),
    );
  }
  emitProgress({ type: "done", seconds: (Date.now() - start) / 1000 });
}

export async function getMetadata(
  storyPath: string,
  opt: StudioPackGenerator,
): Promise<Metadata> {
  const metadataPath = `${storyPath}/metadata.json`;
  if (await exists(metadataPath)) {
    const metadataJson = await Deno.readTextFile(metadataPath);
    return JSON.parse(metadataJson);
  } else {
    return {
      nightMode: !!opt.nightMode,
    };
  }
}
