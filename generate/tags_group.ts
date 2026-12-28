import { rmDiacritic } from "../utils/utils.ts";

export const GROUP_BY_MODES = [
  "album",
  "title-prefix",
  "artist",
  "none",
] as const;
export type GroupByMode = typeof GROUP_BY_MODES[number];

export type AudioTags = {
  title?: string;
  album?: string;
  artist?: string;
  albumArtist?: string;
  track?: number;
  disc?: number;
};

export type TaggedFile = {
  path: string;
  name: string;
  tags: AudioTags;
};

export type Group = {
  name: string;
  files: TaggedFile[];
};

export type Proposal = {
  mode: GroupByMode;
  groups: Group[];
  // some files have no value for the field used by this mode
  hasUnkeyed: boolean;
};

export type Analysis = {
  proposals: Proposal[];
  recommended: GroupByMode;
  reason: string;
};

/** Parse the output of `ffmpeg -i file -f ffmetadata -` (global tags only). */
export function parseFfMetadata(text: string): Record<string, string> {
  const result: Record<string, string> = {};
  // ffmpeg escapes "=", ";", "#", "\" and newlines with a backslash
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  for (let i = 1; i < lines.length; i++) { // skip the ";FFMETADATA1" header
    let line = lines[i];
    if (line.startsWith("[")) break; // [CHAPTER] / [STREAM] sections
    // a line ending with an odd number of backslashes continues on the next one
    while (/(^|[^\\])(\\\\)*\\$/.test(line) && i + 1 < lines.length) {
      line = line.slice(0, -1) + "\n" + lines[++i];
    }
    if (!line || line.startsWith(";") || line.startsWith("#")) continue;
    let key = "";
    let value = "";
    let inValue = false;
    for (let c = 0; c < line.length; c++) {
      let ch = line[c];
      if (ch === "\\" && c + 1 < line.length) {
        ch = line[++c];
      } else if (ch === "=" && !inValue) {
        inValue = true;
        continue;
      }
      if (inValue) value += ch;
      else key += ch;
    }
    if (inValue && key) result[key.toLowerCase()] = value.trim();
  }
  return result;
}

function toNumber(value: string | undefined): number | undefined {
  const n = parseInt(value?.split("/")[0] ?? "", 10); // "3/12" → 3
  return Number.isNaN(n) ? undefined : n;
}

export function toAudioTags(raw: Record<string, string>): AudioTags {
  const tags: AudioTags = {
    title: raw.title || undefined,
    album: raw.album || undefined,
    artist: raw.artist || undefined,
    albumArtist: raw.album_artist || raw.albumartist || undefined,
    track: toNumber(raw.track ?? raw.tracknumber),
    disc: toNumber(raw.disc ?? raw.discnumber),
  };
  return tags;
}

const TRACK_WORDS = "track|piste|chapitre|chapter|part|partie|episode|épisode|cd|disc|disque";
const TRAILING_WITH_WORD = new RegExp(
  `[\\s\\-–—:_,]*\\b(?:${TRACK_WORDS})\\s*\\.?\\s*\\d+(?:\\s*/\\s*\\d+)?\\s*$`,
  "i",
);
const TRAILING_WITH_SEPARATOR = /\s*[-–—:_]\s*\d+(?:\s*\/\s*\d+)?\s*$/;
const LEADING_NUMBER = /^\s*\d+\s*(?:[-–—.)_]\s*|\s)(?=\S)/;

/** "01 Foo - Track03" → "Foo" ; "Piste 02" → "" */
export function stripTrackNumbers(title: string): string {
  return title
    .replace(LEADING_NUMBER, "")
    .replace(TRAILING_WITH_WORD, "")
    .replace(TRAILING_WITH_SEPARATOR, "")
    .trim();
}

/**
 * "01 Foo" → "Foo" : used as chapter title when "Chapter N" titles are disabled.
 * With a track number, only that number is removed ("10 Things" is kept for the track 3).
 */
export function stripLeadingNumber(title: string, track?: number): string {
  const number = parseInt(title.match(LEADING_NUMBER)?.[0] ?? "", 10);
  if (Number.isNaN(number) || (track !== undefined && number !== track)) {
    return title.trim();
  }
  return title.replace(LEADING_NUMBER, "").trim();
}

function normalizeKey(value: string): string {
  return rmDiacritic(value).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function getGroupValue(
  file: TaggedFile,
  mode: GroupByMode,
): string | undefined {
  switch (mode) {
    case "album":
      return file.tags.album;
    case "title-prefix":
      return file.tags.title ? stripTrackNumbers(file.tags.title) : undefined;
    case "artist":
      return file.tags.albumArtist ?? file.tags.artist;
    case "none":
      return "";
  }
}

/**
 * Files keep their given order inside a group, groups are ordered by first file.
 * Files without value for the mode go in a group named `fallbackName`.
 */
export function groupFiles(
  files: TaggedFile[],
  mode: GroupByMode,
  fallbackName: string,
): Proposal {
  const groups = new Map<string, Group>();
  let hasUnkeyed = false;
  for (const file of files) {
    const value = getGroupValue(file, mode);
    const key = value ? normalizeKey(value) : "";
    if (!key && mode !== "none") hasUnkeyed = true;
    let group = groups.get(key);
    if (!group) {
      group = { name: (key && value) || fallbackName, files: [] };
      groups.set(key, group);
    }
    group.files.push(file);
  }
  return { mode, groups: [...groups.values()], hasUnkeyed };
}

// undefined go last
function compareNumbers(a?: number, b?: number): number {
  if (a === b) return 0;
  if (a === undefined) return 1;
  if (b === undefined) return -1;
  return a - b;
}

/** disc, then track, then file order ; files without number go last */
export function sortChapters(files: TaggedFile[]): TaggedFile[] {
  return files
    .map((file, index) => ({ file, index }))
    .sort((a, b) =>
      compareNumbers(a.file.tags.disc, b.file.tags.disc) ||
      compareNumbers(a.file.tags.track, b.file.tags.track) ||
      a.index - b.index
    )
    .map(({ file }) => file);
}

export function analyzeGrouping(
  files: TaggedFile[],
  fallbackName: string,
): Analysis {
  const proposals = GROUP_BY_MODES.map((mode) => groupFiles(files, mode, fallbackName));
  const byMode = (mode: GroupByMode) => proposals.find((p) => p.mode === mode)!;
  // every group has several chapters, so it is a split of a book and not a bag of songs
  const splits = (p: Proposal) =>
    !p.hasUnkeyed && p.groups.length > 1 &&
    p.groups.every((g) => g.files.length > 1);

  const album = byMode("album");
  const titlePrefix = byMode("title-prefix");
  if (splits(album)) {
    return {
      proposals,
      recommended: "album",
      reason: `the album tags split the files in ${album.groups.length} packs`,
    };
  }
  if (splits(titlePrefix)) {
    return {
      proposals,
      recommended: "title-prefix",
      reason: `the album tag is ${
        album.hasUnkeyed ? "missing" : "the same"
      } for all files but the titles ("<name> - Track01") split them in ${titlePrefix.groups.length} packs`,
    };
  }
  if (!album.hasUnkeyed && album.groups.length === 1) {
    return {
      proposals,
      recommended: "album",
      reason: "all files are from the same album",
    };
  }
  return {
    proposals,
    recommended: "none",
    reason: "the tags don't give a clear split",
  };
}

export function formatAnalysis(
  analysis: Analysis,
  fileCount: number,
): string {
  const lines = [`Tags read from ${fileCount} audio files :`];
  analysis.proposals.forEach((p, index) => {
    const names = p.groups.map((g) => `"${g.name}" (${g.files.length})`);
    const shown = names.length > 6 ? [...names.slice(0, 5), `... +${names.length - 5}`] : names;
    const unkeyed = p.hasUnkeyed ? " [some files have no value]" : "";
    const star = p.mode === analysis.recommended ? "  ← proposed" : "";
    lines.push(
      `  [${index + 1}] ${p.mode.padEnd(12)} ${p.groups.length} pack(s) : ${shown.join(", ")}${unkeyed}${star}`,
    );
  });
  lines.push(`Proposed : ${analysis.recommended}, ${analysis.reason}.`);
  return lines.join("\n");
}

/** "2", "album"... → mode, empty → undefined */
export function parseModeAnswer(answer: string): GroupByMode | undefined {
  const a = answer.trim().toLowerCase();
  const index = parseInt(a, 10);
  if (!Number.isNaN(index) && index >= 1 && index <= GROUP_BY_MODES.length) {
    return GROUP_BY_MODES[index - 1];
  }
  return GROUP_BY_MODES.find((m) => m === a);
}
