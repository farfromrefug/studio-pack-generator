import type { StudioPackGenerator } from "../studio_pack_generator.ts";
import { getFfmpegCommand, getYtDlpCommand } from "../utils/external_commands.ts";
import { checkRunPermission } from "../utils/utils.ts";
import { importFromTags, type TagsPack } from "./tags_import.ts";
import { dirname, join } from "@std/path";
import { yellow } from "@std/fmt/colors";
import $ from "@david/dax";

const YOUTUBE_HOSTS = /^(www\.|m\.|music\.)?(youtube\.com|youtu\.be)$/;

/** A video URL with a `list` parameter is the playlist of this video */
export function normalizeYoutubeUrl(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch (_) {
    throw new Error(`Invalid YouTube URL: ${url}`, { cause: { clite: true } });
  }
  if (!YOUTUBE_HOSTS.test(parsed.hostname)) {
    throw new Error(`--youtube needs a YouTube URL, got: ${url}`, {
      cause: { clite: true },
    });
  }
  const list = parsed.searchParams.get("list");
  return list ? `https://www.youtube.com/playlist?list=${list}` : url;
}

export function youtubeFolderName(url: string): string {
  const parsed = new URL(url);
  const id = parsed.searchParams.get("list") ?? parsed.searchParams.get("v") ??
    parsed.pathname.split("/").filter(Boolean).pop() ?? "video";
  return `youtube-${id.replace(/[^\w-]/g, "_")}`;
}

/**
 * Audio extracted to mp3 with the tags the tag import needs :
 * album = playlist title (video title for a single video), track = position in the playlist,
 * the thumbnail of the video is embedded as cover.
 */
export function buildYtDlpArgs(
  url: string,
  outputDir: string,
  opt: Pick<StudioPackGenerator, "rssMinDuration">,
  ffmpegLocation?: string,
): string[] {
  return [
    "--yes-playlist",
    "-x",
    "--audio-format",
    "mp3",
    "--embed-metadata",
    "--embed-thumbnail",
    "--convert-thumbnails",
    "jpg",
    "--parse-metadata",
    "%(playlist_title,title)s:%(meta_album)s",
    "--parse-metadata",
    "%(playlist_index,1)s:%(meta_track)s",
    ...(opt.rssMinDuration > 0 ? ["--match-filters", `duration>=${opt.rssMinDuration}`] : []),
    ...(ffmpegLocation ? ["--ffmpeg-location", ffmpegLocation] : []),
    "-o",
    "%(id)s.%(ext)s",
    "-P",
    outputDir,
    url,
  ];
}

export async function downloadYoutube(
  opt: StudioPackGenerator,
): Promise<string> {
  await checkRunPermission();
  const url = normalizeYoutubeUrl(opt.storyPath);
  const dir = join(opt.outputFolder ?? ".", youtubeFolderName(url));
  await Deno.mkdir(dir, { recursive: true });
  const ffmpeg = await getFfmpegCommand();
  const cmd = [
    ...(await getYtDlpCommand()),
    ...buildYtDlpArgs(
      url,
      dir,
      opt,
      Deno.build.os === "windows" ? dirname(ffmpeg[0]) : undefined,
    ),
  ];
  // files already downloaded are skipped by yt-dlp
  const result = await $`${cmd}`.noThrow();
  let mp3Count = 0;
  for await (const entry of Deno.readDir(dir)) {
    if (entry.isFile && entry.name.endsWith(".mp3")) mp3Count++;
  }
  if (!mp3Count) {
    throw new Error(`yt-dlp downloaded no audio from ${url} (exit code ${result.code})`);
  }
  if (result.code !== 0) {
    console.log(
      yellow(`yt-dlp reported errors (private/unavailable videos ?), continue with the ${mp3Count} downloaded files`),
    );
  }
  return dir;
}

/** Download a YouTube playlist and make one pack of it : a chapter per video, titled by the video title */
export async function importFromYoutube(
  opt: StudioPackGenerator,
): Promise<TagsPack[]> {
  const downloaded = await downloadYoutube(opt);
  const tagsOpt: StudioPackGenerator = Object.assign(
    Object.create(Object.getPrototypeOf(opt)),
    opt,
    { storyPath: downloaded, groupBy: "album", skipChapterTitles: true },
  );
  return await importFromTags(tagsOpt);
}
