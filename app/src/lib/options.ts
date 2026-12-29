/** The options of the config editor form, the others are edited in the JSON tab */
export type Field =
  | { key: string; label: string; type: "text" | "path"; help?: string; placeholder?: string }
  | { key: string; label: string; type: "folder" | "file"; help?: string }
  | { key: string; label: string; type: "bool"; help?: string }
  | { key: string; label: string; type: "number"; help?: string }
  | { key: string; label: string; type: "select"; options: string[]; help?: string }
  | { key: string; label: string; type: "multi"; options: string[]; help?: string }
  | { key: string; label: string; type: "password"; help?: string };

export type FieldGroup = { title: string; fields: Field[] };

export const LANGUAGES = [
  "fr-FR",
  "en-US",
  "en-GB",
  "de-DE",
  "es-ES",
  "it-IT",
  "pt-BR",
  "nl-NL",
];

export const THUMBNAIL_TRANSFORMS = ["invert", "removeBackground", "addTitle"];
export const OPEN_AI_MODELS = ["tts-1", "tts-1-hd"];
export const OPEN_AI_VOICES = ["alloy", "echo", "fable", "onyx", "nova", "shimmer"];

const b = (key: string, label: string, help?: string): Field => ({ key, label, type: "bool", help });
const n = (key: string, label: string, help?: string): Field => ({ key, label, type: "number", help });
const t = (key: string, label: string, help?: string): Field => ({ key, label, type: "text", help });

/** Every option of the CLI (`studio-pack-generator --help`) + the ones read by the custom scripts */
export const FIELD_GROUPS: FieldGroup[] = [
  {
    title: "Source",
    fields: [
      {
        key: "storyPath",
        label: "Story path",
        type: "path",
        help: "A folder, an RSS / podcast URL, a website handled by a custom script, or a YouTube URL",
      },
      { key: "outputFolder", label: "Output folder", type: "folder", help: "Where the zip packs are written" },
      { key: "lang", label: "Language", type: "select", options: LANGUAGES, help: "Menu and spoken titles. Auto detected by default" },
      b("youtube", "The story path is a YouTube URL", "Audio downloaded with yt-dlp, a chapter per video"),
      b("youtubeFrameCover", "First frame of the video as pack thumbnail"),
      b("groupByTags", "One pack per group of audio files, from the tags"),
      {
        key: "groupBy",
        label: "Group by",
        type: "select",
        options: ["album", "title-prefix", "artist", "none"],
        help: "Not set : the generator analyses the tags and proposes a mode",
      },
      b("reverseOrder", "Reverse the order of the chapters", "Changing it later only renames the chapters : nothing is downloaded or made again"),
      b("skipChapterTitles", "Chapter titles from the tags (not “Chapter N”)"),
    ],
  },
  {
    title: "Podcast / RSS",
    fields: [
      n("rssMinDuration", "Minimum episode duration (seconds)"),
      n("rssSplitLength", "Max episodes per menu", "The RSS is split in parts of N episodes"),
      b("rssSplitSeasons", "One pack per season"),
      b("rssEpisodeNumbers", "Episode numbers in the titles"),
      b("rssUseSubtitleAsTitle", "Use the subtitle as title"),
      b("rssUseImageAsThumbnail", "Use the RSS image as pack thumbnail"),
      b("useThumbnailAsRootImage", "Use the thumbnail as root image (not a generated one)"),
      b("skipRssImageDl", "Don't download the episode images"),
      b("skipNotRss", "Only download the RSS files"),
      { key: "rssThumbnailTransforms", label: "RSS thumbnail transforms", type: "multi", options: THUMBNAIL_TRANSFORMS },
    ],
  },
  {
    title: "Custom script",
    fields: [
      { key: "customScript", label: "Custom script", type: "file", help: "Module to get images, titles, urls or the items of the RSS (see examples/)" },
      t("website", "Website", "Read by the Radio France script : the page of the podcast"),
      n("websitePagesCount", "Website pages", "Read by the Radio France script : number of pages to load (8 by default)"),
    ],
  },
  {
    title: "Pack",
    fields: [
      b("markAsPodcast", "Mark as podcast"),
      b("markAsAudiobook", "Mark as audiobook"),
      b("selectNextStoryAtEnd", "Select the next story at the end"),
      b("autoNextStoryTransition", "Go to the next story automatically"),
      b("nightMode", "Night mode"),
      b("addDelay", "Add 1 second at the start and the end of the audio"),
      t("seekStory", "Cut the beginning of the stories", "HH:mm:ss or a number of seconds"),
    ],
  },
  {
    title: "Images",
    fields: [
      b("cropImages", "Crop the menu images to fill the screen"),
      b("fitImages", "Keep the whole image, borders in its main color", "Not with “crop”"),
      b("skipImageConvert", "Skip image conversion"),
      b("skipExtractImageFromMp3", "Don't use the cover of the audio files"),
      b("skipImageItemGen", "Don't generate the missing menu images"),
      t("imageItemGenFont", "Font of the generated images", "Arial by default"),
      b("thumbnailFromFirstItem", "Thumbnail from the first item instead of the first chapter"),
      { key: "thumbnailTransforms", label: "Thumbnail transforms", type: "multi", options: THUMBNAIL_TRANSFORMS },
      b("skipImageTransforms", "Skip the image transforms"),
    ],
  },
  {
    title: "Audio",
    fields: [
      b("skipAudioConvert", "Skip audio conversion", "Also skips the volume increase"),
      b("skipAudioItemGen", "Don't generate the spoken titles"),
      b("skipReadTtsCache", "Don't read the spoken titles cache"),
      b("skipWriteTtsCache", "Don't write the spoken titles cache"),
      { key: "ttsCachePath", label: "Spoken titles cache folder", type: "folder" },
    ],
  },
  {
    title: "Text to speech",
    fields: [
      b("useCoquiTts", "Use Coqui TTS"),
      b("coquiTtsUseCuda", "Coqui TTS : use CUDA"),
      t("coquiTtsModel", "Coqui TTS : model", "tts_models/multilingual/multi-dataset/xtts_v2"),
      t("coquiTtsLanguageIdx", "Coqui TTS : language", "fr"),
      t("coquiTtsSpeakerIdx", "Coqui TTS : speaker"),
      b("useOpenAiTts", "Use OpenAI TTS"),
      { key: "openAiApiKey", label: "OpenAI API key", type: "password" },
      { key: "openAiModel", label: "OpenAI model", type: "select", options: OPEN_AI_MODELS },
      { key: "openAiVoice", label: "OpenAI voice", type: "select", options: OPEN_AI_VOICES },
    ],
  },
  {
    title: "Other",
    fields: [
      b("skipWsl", "Disable WSL usage"),
      b("redoImages", "Make the menu images again", "Generated images, and the conversion of the others"),
      b("redoAudioItems", "Make the spoken titles again", "Without the spoken titles cache"),
      b("redoAudio", "Convert the audio again"),
      b("skipRedoDetect", "Don't detect the changed options", "By default what depends on a changed option is made again"),
      b("skipZipDate", "No date in the zip name", "<name>.zip is overwritten by the next run"),
      b("skipZipGeneration", "Only process the items, don't create the zip"),
    ],
  },
];

export const KNOWN_KEYS = new Set([
  ...FIELD_GROUPS.flatMap((g) => g.fields.map((f) => f.key)),
]);

export function isEmptyValue(value: unknown): boolean {
  return value === undefined || value === null || value === "" || value === false ||
    (Array.isArray(value) && value.length === 0);
}
