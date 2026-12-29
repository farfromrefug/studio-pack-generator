import type { File, Folder } from "../serialize/serialize-types.ts";
import type { StudioPackGenerator } from "../studio_pack_generator.ts";
import { fsToFolder } from "../serialize/fs.ts";
import {
  checkRunPermission,
  convertToImageItem,
  convertToValidFilename,
  getExtension,
  getImageFit,
  getNameWithoutExt,
  isFolder,
  isStory,
} from "../utils/utils.ts";
import { getFfmpegCommand } from "../utils/external_commands.ts";
import {
  analyzeGrouping,
  formatAnalysis,
  GROUP_BY_MODES,
  type GroupByMode,
  groupFiles,
  parseFfMetadata,
  parseModeAnswer,
  sortChapters,
  stripLeadingNumber,
  type TaggedFile,
  toAudioTags,
} from "./tags_group.ts";
import { applyMoves, type ChapterSlot, planMoves, readExistingChapters } from "./tags_reorder.ts";
import i18next from "https://deno.land/x/i18next@v23.15.1/index.js";
import { sprintf } from "@std/fmt/printf";
import { encodeHex } from "@std/encoding";
import { basename, dirname, join, resolve } from "@std/path";
import { exists } from "@std/fs";
import { blue, green, yellow } from "@std/fmt/colors";
import $ from "@david/dax";

export type TagsPack = {
  path: string;
  // all the chapters have the same cover, so it's useless as chapter image
  uniformCover: boolean;
};

function flattenStories(folder: Folder): File[] {
  return folder.files.flatMap((f) => isFolder(f) ? flattenStories(f) : isStory(f) ? [f] : []);
}

async function readTags(path: string) {
  const cmd = [
    ...(await getFfmpegCommand()),
    "-v",
    "error",
    "-i",
    path,
    "-f",
    "ffmetadata",
    "-",
  ];
  const text = await $`${cmd}`.noThrow().stderr("null").text();
  return toAudioTags(parseFfMetadata(text));
}

async function readCoverHash(path: string): Promise<string | null> {
  const cmd = [
    ...(await getFfmpegCommand()),
    "-v",
    "error",
    "-i",
    path,
    "-an",
    "-frames:v",
    "1",
    "-f",
    "image2pipe",
    "-c",
    "copy",
    "-",
  ];
  const bytes = await $`${cmd}`.noThrow().stderr("null").bytes();
  return bytes.length ? encodeHex(await crypto.subtle.digest("SHA-1", new Uint8Array(bytes))) : null;
}

async function extractCover(path: string, outputPath: string) {
  const cmd = [
    ...(await getFfmpegCommand()),
    "-v",
    "error",
    "-i",
    path,
    "-an",
    "-frames:v",
    "1",
    "-update",
    "1",
    "-y",
    outputPath,
  ];
  await $`${cmd}`.noThrow().stderr("null");
}

function chooseMode(
  files: TaggedFile[],
  fallbackName: string,
  opt: StudioPackGenerator,
): GroupByMode {
  if (opt.groupBy) {
    if (!GROUP_BY_MODES.includes(opt.groupBy)) {
      throw new Error(
        `Invalid --group-by "${opt.groupBy}", expected one of: ${GROUP_BY_MODES.join(", ")}`,
        { cause: { clite: true } },
      );
    }
    return opt.groupBy;
  }
  const analysis = analyzeGrouping(files, fallbackName);
  console.log(blue(formatAnalysis(analysis, files.length)));
  if (Deno.stdin.isTerminal()) {
    while (true) {
      const answer = prompt(
        `Group by? [1-${GROUP_BY_MODES.length} or name, Enter = ${analysis.recommended}]`,
      );
      if (!answer?.trim()) return analysis.recommended;
      const mode = parseModeAnswer(answer);
      if (mode) return mode;
    }
  }
  console.log(
    yellow(
      `Not interactive: use "${analysis.recommended}", set --group-by to choose another one`,
    ),
  );
  return analysis.recommended;
}

function chapterTitle(
  index: number,
  count: number,
  file: TaggedFile,
  opt: StudioPackGenerator,
): string {
  if (opt.skipChapterTitles || count === 1) {
    return stripLeadingNumber(
      file.tags.title ?? getNameWithoutExt(file.name),
      file.tags.track,
    ) || getNameWithoutExt(file.name);
  }
  return sprintf(opt.i18n?.["chapter"] || i18next.t("chapter"), index + 1);
}

const IMAGES_SIGNATURE_FILE = ".spg-images";

/**
 * The menu images of the work folder are generated once and then kept : when the way they are
 * made changes (--fit-images, --crop-images, another cover), the old ones are removed so that
 * the next steps generate them again. Returns true if images were removed.
 */
export async function resetGeneratedImages(
  packPath: string,
  chaptersPath: string,
  signature: string,
): Promise<boolean> {
  const signaturePath = join(packPath, IMAGES_SIGNATURE_FILE);
  const previous = (await exists(signaturePath))
    ? await Deno.readTextFile(signaturePath)
    : undefined;
  if (previous === signature) return false;
  const generated = (name: string) =>
    /\.item\.png(\.bak|__skip-convert)?$/.test(name) ||
    /^0-item\.png(\.bak|__skip-convert)?$/.test(name);
  for (const dir of [packPath, chaptersPath]) {
    for await (const entry of Deno.readDir(dir)) {
      if (entry.isFile && generated(entry.name)) {
        await Deno.remove(join(dir, entry.name));
      }
    }
  }
  await Deno.writeTextFile(signaturePath, signature);
  return true;
}

/**
 * Create one story folder per group of audio files (copies, the original files are not changed)
 * in "<parent>/<story folder name>-packs/<group name>", ready to be handled as RSS packs are.
 * `coverImage` is used as the cover of the packs (thumbnail and menu image) instead of the
 * cover embedded in the first file.
 */
export async function importFromTags(
  opt: StudioPackGenerator,
  coverImage?: string,
): Promise<TagsPack[]> {
  await checkRunPermission();
  const storyPath = resolve(opt.storyPath);
  const sourceName = basename(storyPath);
  const audioFiles = flattenStories(await fsToFolder(storyPath, false));
  if (!audioFiles.length) {
    throw new Error(`No audio file found in ${storyPath}`);
  }
  const files: TaggedFile[] = [];
  for (const f of audioFiles) {
    files.push({ path: f.path!, name: f.name, tags: await readTags(f.path!) });
  }

  const mode = chooseMode(files, sourceName, opt);
  const { groups } = groupFiles(files, mode, sourceName);
  console.log(green(`→ group by "${mode}" : ${groups.length} pack(s)`));

  const workPath = join(opt.outputFolder ?? dirname(storyPath), `${sourceName}-packs`);
  const result: TagsPack[] = [];
  const usedNames = new Set<string>();
  for (const group of groups) {
    let name = convertToValidFilename(group.name) || sourceName;
    for (let n = 2; usedNames.has(name); n++) {
      name = `${convertToValidFilename(group.name)} ${n}`;
    }
    usedNames.add(name);
    const packPath = join(workPath, name);
    const chaptersPath = join(
      packPath,
      opt.i18n?.["chapterQuestion"] || i18next.t("chapterQuestion"),
    );
    await Deno.mkdir(chaptersPath, { recursive: true });
    if (!opt.skipExtractImageFromMp3) {
      const signature = `fit=${getImageFit(opt)} cover=${coverImage ? basename(coverImage) : ""}${
        opt.redoImages ? ` redo=${Date.now()}` : ""
      }`;
      if (await resetGeneratedImages(packPath, chaptersPath, signature)) {
        console.log(yellow(`Menu images: ${signature}, generated again`));
      }
    }

    const chapters = sortChapters(group.files);
    if (opt.reverseOrder) chapters.reverse();
    const artists = [
      ...new Set(
        chapters.flatMap((c) => [c.tags.albumArtist, c.tags.artist]).filter(
          Boolean,
        ),
      ),
    ];
    await Deno.writeTextFile(
      join(packPath, "metadata.json"),
      JSON.stringify(
        { title: group.name, description: artists.join(" — ") },
        null,
        "  ",
      ),
    );

    const slots: (ChapterSlot & { chapter: TaggedFile })[] = chapters.map((chapter, i) => {
      const title = chapterTitle(i, chapters.length, chapter, opt);
      return {
        chapter,
        title,
        base: `${String(i + 1).padStart(3, "0")} ${convertToValidFilename(title)}`,
        key: JSON.stringify(chapter.tags),
      };
    });
    // another order than the previous run : the chapters are renamed, not made again
    const moves = planMoves(await readExistingChapters(chaptersPath), slots);
    if (moves.length) {
      console.log(yellow(`Chapter order changed : ${moves.length} chapter(s) moved, nothing is made again`));
      await applyMoves(chaptersPath, moves);
    }

    for (const { chapter, title, base: fileName } of slots) {
      const i = chapters.indexOf(chapter);
      const destPath = join(chaptersPath, `${fileName}.${getExtension(chapter.name)}`);
      console.log(blue(`${chapter.path}\n    → ${destPath}`));
      if (!(await exists(destPath))) {
        await Deno.copyFile(chapter.path, destPath);
      }
      await Deno.writeTextFile(
        join(chaptersPath, `${fileName}-metadata.json`),
        JSON.stringify({ title, chapter: i + 1, tags: chapter.tags }, null, "  "),
      );
    }

    let uniformCover = false;
    if (!opt.skipExtractImageFromMp3) {
      const hashes: (string | null)[] = [];
      for (const c of chapters) hashes.push(await readCoverHash(c.path));
      uniformCover = hashes.length > 0 && hashes[0] !== null &&
        hashes.every((h) => h === hashes[0]);
      const coverIndex = hashes.findIndex((h) => h !== null);
      const coverSource = coverImage ??
        (coverIndex >= 0 ? chapters[coverIndex].path : undefined);
      const rootImage = join(packPath, "0-item.png");
      // an explicit cover replaces the one of a previous run
      if (coverSource && (coverImage || !(await exists(rootImage)))) {
        await convertToImageItem(coverSource, rootImage, getImageFit(opt));
      }
      // the thumbnail keeps the cover as is: no 320x240 resize, no black borders.
      // Always rewritten : a thumbnail of a previous run is a (small, padded) copy of 0-item.png
      if (coverSource) {
        await extractCover(coverSource, join(packPath, "thumbnail.png"));
      }
    }
    result.push({ path: packPath, uniformCover });
  }
  return result;
}
