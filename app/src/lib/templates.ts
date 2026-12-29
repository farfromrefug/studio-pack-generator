import type { SpgConfig } from "./types";

export type ImageFit = "pad" | "crop" | "fit";
export type PackMark = "none" | "podcast" | "audiobook";
export type GroupBy = "auto" | "album" | "title-prefix" | "artist" | "none";

export const IMAGE_FIT_LABELS: Record<ImageFit, string> = {
  pad: "Black borders",
  crop: "Fill the screen (cropped)",
  fit: "Whole image, borders in the main color",
};

export const GROUP_BY_LABELS: Record<GroupBy, string> = {
  auto: "Let the generator propose (tags analysis)",
  album: "One pack per album",
  "title-prefix": "One pack per title prefix (\"<book> - Track01\")",
  artist: "One pack per artist",
  none: "One pack",
};

type Common = {
  outputFolder: string;
  lang: string;
  imageFit: ImageFit;
  mark: PackMark;
};

function common(input: Common): SpgConfig {
  const config: SpgConfig = {};
  if (input.outputFolder) config.outputFolder = input.outputFolder;
  if (input.lang) config.lang = input.lang;
  if (input.imageFit === "crop") config.cropImages = true;
  if (input.imageFit === "fit") config.fitImages = true;
  if (input.mark === "podcast") config.markAsPodcast = true;
  if (input.mark === "audiobook") config.markAsAudiobook = true;
  return config;
}

export type YoutubeInput = Common & {
  url: string;
  frameCover: boolean;
  minDuration: number;
  /** the playlist is listed from the newest video, the pack must start with the oldest */
  reverseOrder?: boolean;
};

export function buildYoutubeConfig(input: YoutubeInput): SpgConfig {
  return {
    storyPath: input.url.trim(),
    youtube: true,
    ...common(input),
    selectNextStoryAtEnd: true,
    ...(input.frameCover ? { youtubeFrameCover: true } : {}),
    ...(input.reverseOrder ? { reverseOrder: true } : {}),
    ...(input.minDuration > 0 ? { rssMinDuration: input.minDuration } : {}),
  };
}

export type PodcastInput = Common & {
  rssUrl: string;
  websiteUrl: string;
  websitePagesCount: number;
  /** a script of the user, "" for none */
  customScript: string;
  minDuration: number;
  episodeNumbers: boolean;
  splitSeasons: boolean;
};

export function isRadioFranceUrl(url: string): boolean {
  try {
    return /(^|\.)radiofrance\.fr$/.test(new URL(url).hostname);
  } catch {
    return false;
  }
}

/**
 * The RSS gives the episodes, the website (and the custom script reading it) gives more : the
 * images of the episodes. `bundledScriptPath` : the Radio France script written by the app,
 * used for a Radio France website when the user gives no script.
 */
export function buildPodcastConfig(
  input: PodcastInput,
  bundledScriptPath?: string,
): { config: SpgConfig; usesBundledScript: boolean; warnings: string[] } {
  const warnings: string[] = [];
  const website = input.websiteUrl.trim();
  const userScript = input.customScript.trim();
  const usesBundledScript = !userScript && !!website && isRadioFranceUrl(website) &&
    !!bundledScriptPath;
  const script = userScript || (usesBundledScript ? bundledScriptPath : undefined);
  if (website && !script) {
    warnings.push(
      "No script reads this website : it is kept in the config as `website` for a custom script.",
    );
  }
  const config: SpgConfig = {
    storyPath: input.rssUrl.trim(),
    ...common(input),
    selectNextStoryAtEnd: true,
    rssEpisodeNumbers: input.episodeNumbers,
    rssSplitSeasons: input.splitSeasons,
    ...(input.minDuration > 0 ? { rssMinDuration: input.minDuration } : {}),
  };
  if (website) {
    config.website = website;
    if (input.websitePagesCount > 0) config.websitePagesCount = input.websitePagesCount;
  }
  if (script) config.customScript = userScript ? script : toFileUrl(script);
  if (usesBundledScript) {
    // the images come from the website, not from the audio files
    config.skipExtractImageFromMp3 = true;
    config.rssUseImageAsThumbnail = true;
    config.useThumbnailAsRootImage = true;
  }
  return { config, usesBundledScript, warnings };
}

export type FolderInput = Common & {
  folder: string;
  groupBy: GroupBy;
  chapterTitles: boolean;
};

export function buildFolderConfig(input: FolderInput): SpgConfig {
  return {
    storyPath: input.folder,
    groupByTags: true,
    ...(input.groupBy !== "auto" ? { groupBy: input.groupBy } : {}),
    ...common(input),
    selectNextStoryAtEnd: true,
    ...(input.chapterTitles ? {} : { skipChapterTitles: true }),
  };
}

export function toFileUrl(path: string): string {
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(path)) return path;
  const normalized = path.replace(/\\/g, "/");
  const encoded = normalized.split("/").map((part, i) =>
    i === 0 && /^[a-z]:$/i.test(part) ? part : encodeURIComponent(part)
  ).join("/");
  return "file://" + (encoded.startsWith("/") ? "" : "/") + encoded;
}

export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function suggestConfigName(kind: "youtube" | "podcast" | "folder", source: string): string {
  let hint = "";
  try {
    if (kind === "folder") {
      hint = source.split(/[\\/]/).filter(Boolean).pop() ?? "";
    } else {
      const url = new URL(source);
      hint = url.searchParams.get("list") ?? url.pathname.split("/").filter(Boolean).pop() ??
        url.hostname;
      if (kind === "podcast" && hint.length < 4) hint = `${url.hostname}-${hint}`;
    }
  } catch {
    hint = source;
  }
  return `${kind}-${slugify(hint) || "new"}`;
}

/** "name" → "name.json", "name 2.json" if taken */
export function uniqueConfigName(base: string, existing: string[]): string {
  const stem = (slugify(base.replace(/\.json$/i, "")) || "config");
  const taken = new Set(existing.map((n) => n.toLowerCase()));
  let name = `${stem}.json`;
  for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${stem}-${n}.json`;
  return name;
}
