import type { Folder } from "../serialize/serialize-types.ts";
import {
  checkRunPermission,
  convertToImageItem,
  getFileImageItem,
  getNameWithoutExt,
  type ImageFit,
  isFolder,
  isStory,
} from "../utils/utils.ts";
import { join } from "@std/path";
import { recordGenerated } from "../utils/redo.ts";

export async function extractImagesFromAudio(
  rootpath: string,
  folder: Folder,
  skipStories = false,
  fit: ImageFit = "pad",
) {
  await checkRunPermission();
  for (const file of folder.files) {
    if (isFolder(file)) {
      await extractImagesFromAudio(
        join(rootpath, file.name),
        file,
        skipStories,
        fit,
      );
    } else if (!skipStories && isStory(file)) {
      const imageItem = getFileImageItem(file, folder)?.assetName ?? null;
      if (!imageItem) {
        const inputPath = join(rootpath, file.name);
        const outputPath = join(
          rootpath,
          `${getNameWithoutExt(file.name)}.item.png`,
        );
        await convertToImageItem(inputPath, outputPath, fit);
        await recordGenerated(rootpath, "images", outputPath);
      }
    }
  }
}
