import { describe, expect, it } from "vitest";
import {
  buildFolderConfig,
  buildPodcastConfig,
  buildYoutubeConfig,
  isRadioFranceUrl,
  slugify,
  suggestConfigName,
  toFileUrl,
  uniqueConfigName,
} from "./templates";

const common = { outputFolder: "/out", lang: "fr-FR", imageFit: "pad" as const, mark: "none" as const };

describe("templates", () => {
  it("youtube : playlist config with the options of the CLI", () => {
    expect(
      buildYoutubeConfig({
        ...common,
        url: " https://www.youtube.com/playlist?list=PL1 ",
        frameCover: true,
        minDuration: 120,
        imageFit: "fit",
        mark: "audiobook",
      }),
    ).toEqual({
      storyPath: "https://www.youtube.com/playlist?list=PL1",
      youtube: true,
      outputFolder: "/out",
      lang: "fr-FR",
      fitImages: true,
      markAsAudiobook: true,
      selectNextStoryAtEnd: true,
      youtubeFrameCover: true,
      rssMinDuration: 120,
    });
  });

  it("youtube : reversed order only when asked", () => {
    const input = { ...common, url: "https://www.youtube.com/playlist?list=PL1", frameCover: false, minDuration: 0 };
    expect(buildYoutubeConfig(input).reverseOrder).toBeUndefined();
    expect(buildYoutubeConfig({ ...input, reverseOrder: true }).reverseOrder).toBe(true);
  });

  const podcast = {
    ...common,
    rssUrl: "https://radiofrance-podcast.net/podcast09/rss_20108.xml",
    websiteUrl: "",
    websitePagesCount: 12,
    customScript: "",
    minDuration: 0,
    episodeNumbers: true,
    splitSeasons: false,
  };

  it("podcast : plain RSS", () => {
    const { config, usesBundledScript, warnings } = buildPodcastConfig(podcast);
    expect(config.storyPath).toBe(podcast.rssUrl);
    expect(config.rssSplitSeasons).toBe(false);
    expect(config.rssMinDuration).toBeUndefined();
    expect(config.website).toBeUndefined();
    expect(usesBundledScript).toBe(false);
    expect(warnings).toEqual([]);
  });

  it("podcast : a Radio France website uses the bundled script, the RSS stays the story path", () => {
    const { config, usesBundledScript } = buildPodcastConfig(
      {
        ...podcast,
        websiteUrl: "https://www.radiofrance.fr/franceinter/podcasts/les-odyssees",
        minDuration: 180,
      },
      "/data/scripts/radiofrance.mjs",
    );
    expect(usesBundledScript).toBe(true);
    expect(config).toMatchObject({
      storyPath: podcast.rssUrl,
      website: "https://www.radiofrance.fr/franceinter/podcasts/les-odyssees",
      websitePagesCount: 12,
      customScript: "file:///data/scripts/radiofrance.mjs",
      rssMinDuration: 180,
      skipExtractImageFromMp3: true,
      rssUseImageAsThumbnail: true,
    });
  });

  it("podcast : the script of the user wins, kept as the path he gave", () => {
    const { config, usesBundledScript } = buildPodcastConfig(
      {
        ...podcast,
        websiteUrl: "https://www.radiofrance.fr/x",
        customScript: "/Volumes/dev/lunii/customScript.mjs",
      },
      "/data/scripts/radiofrance.mjs",
    );
    expect(usesBundledScript).toBe(false);
    expect(config.customScript).toBe("/Volumes/dev/lunii/customScript.mjs");
  });

  it("podcast : a website without script only warns", () => {
    const { config, warnings } = buildPodcastConfig({ ...podcast, websiteUrl: "https://a.org/show" });
    expect(config.website).toBe("https://a.org/show");
    expect(config.customScript).toBeUndefined();
    expect(warnings).toHaveLength(1);
  });

  it("folder : auto group by leaves the choice to the generator", () => {
    const auto = buildFolderConfig({
      ...common,
      folder: "/music/book",
      groupBy: "auto",
      chapterTitles: true,
      mark: "audiobook",
    });
    expect(auto).toMatchObject({ storyPath: "/music/book", groupByTags: true, markAsAudiobook: true });
    expect(auto.groupBy).toBeUndefined();
    expect(auto.skipChapterTitles).toBeUndefined();
    const album = buildFolderConfig({
      ...common,
      folder: "/m",
      groupBy: "album",
      chapterTitles: false,
    });
    expect(album).toMatchObject({ groupBy: "album", skipChapterTitles: true });
  });

  it("helpers", () => {
    expect(isRadioFranceUrl("https://www.radiofrance.fr/x")).toBe(true);
    expect(isRadioFranceUrl("https://evilradiofrance.fr/x")).toBe(false);
    expect(slugify("Astérix & Obélix !")).toBe("asterix-obelix");
    expect(toFileUrl("C:\\a b\\s.ts")).toBe("file:///C:/a%20b/s.ts");
    expect(toFileUrl("/a b/s.ts")).toBe("file:///a%20b/s.ts");
    expect(suggestConfigName("youtube", "https://www.youtube.com/playlist?list=PLab_c")).toBe(
      "youtube-plab-c",
    );
    expect(suggestConfigName("folder", "/music/René Goscinny")).toBe("folder-rene-goscinny");
    expect(uniqueConfigName("Mon pack", ["mon-pack.json", "mon-pack-2.json"])).toBe(
      "mon-pack-3.json",
    );
  });
});
