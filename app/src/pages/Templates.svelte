<script lang="ts">
  import { api } from "../lib/api";
  import { app } from "../lib/app.svelte";
  import { LANGUAGES } from "../lib/options";
  import { runs } from "../lib/runs.svelte";
  import {
    buildFolderConfig,
    buildPodcastConfig,
    buildYoutubeConfig,
    GROUP_BY_LABELS,
    IMAGE_FIT_LABELS,
    isRadioFranceUrl,
    suggestConfigName,
    uniqueConfigName,
    type GroupBy,
    type ImageFit,
    type PackMark,
  } from "../lib/templates";
  import radioFranceScript from "../../../examples/radiofrance/customScript-images.mjs?raw";
  import PathInput from "../components/PathInput.svelte";

  type Kind = "youtube" | "podcast" | "folder";
  let kind = $state<Kind>("youtube");

  // shared
  let name = $state("");
  let outputFolder = $state(app.outputFolder);
  let lang = $state("fr-FR");
  let imageFit = $state<ImageFit>("fit");
  let mark = $state<PackMark>("podcast");

  // youtube
  let youtubeUrl = $state("");
  let frameCover = $state(true);
  let reverseOrder = $state(false);
  let youtubeMinDuration = $state(120);

  // podcast
  let rssUrl = $state("");
  let websiteUrl = $state("");
  let websitePagesCount = $state(8);
  let customScript = $state("");
  let podcastMinDuration = $state(0);
  let episodeNumbers = $state(true);
  let splitSeasons = $state(true);

  // folder
  let folder = $state("");
  let groupBy = $state<GroupBy>("auto");
  let chapterTitles = $state(true);

  const source = $derived(kind === "youtube" ? youtubeUrl : kind === "podcast" ? (websiteUrl || rssUrl) : folder);
  const ready = $derived(
    kind === "folder" ? !!folder.trim() : kind === "youtube" ? !!youtubeUrl.trim() : !!rssUrl.trim(),
  );
  const websiteHint = $derived(
    kind === "podcast" && websiteUrl.trim() && !customScript.trim() && !isRadioFranceUrl(websiteUrl)
      ? "No script reads this website : it is only kept in the config (website), for a custom script."
      : null,
  );

  function choose(next: Kind) {
    kind = next;
    name = "";
    mark = next === "folder" ? "audiobook" : "podcast";
  }

  async function create(andRun: boolean) {
    const base = name.trim() || suggestConfigName(kind, source.trim());
    const common = { outputFolder: outputFolder.trim(), lang, imageFit, mark };
    try {
      let config;
      if (kind === "youtube") {
        config = buildYoutubeConfig({ ...common, url: youtubeUrl, frameCover, reverseOrder, minDuration: youtubeMinDuration });
      } else if (kind === "podcast") {
        const input = {
          ...common,
          rssUrl,
          websiteUrl,
          websitePagesCount,
          customScript,
          minDuration: podcastMinDuration,
          episodeNumbers,
          splitSeasons,
        };
        let script: string | undefined;
        if (isRadioFranceUrl(websiteUrl) && !customScript.trim()) {
          script = await api.writeScript("radiofrance-images.mjs", radioFranceScript);
        }
        config = buildPodcastConfig(input, script).config;
      } else {
        config = buildFolderConfig({ ...common, folder: folder.trim(), groupBy, chapterTitles });
      }
      if (config.outputFolder) await api.ensureDir(config.outputFolder as string);
      const file = uniqueConfigName(base, app.configs.map((c) => c.name));
      await api.writeConfig(file, JSON.stringify(config, null, 2) + "\n");
      await app.refreshConfigs();
      app.open("configs", file);
      app.show(`Config ${file} created`);
      if (andRun) await runs.start(file);
    } catch (e) {
      app.fail(e);
    }
  }
</script>

<div class="page-head">
  <div>
    <h1>Templates</h1>
    <p class="muted">Create a config from a source, then tune it in the Configs page.</p>
  </div>
</div>

<div class="template-cards">
  <button class={["template-card", { active: kind === "youtube" }]} onclick={() => choose("youtube")}>
    <div class="icon">▶</div>
    <strong>YouTube playlist</strong>
    <span class="muted small">A chapter per video, marked as podcast.</span>
  </button>
  <button class={["template-card", { active: kind === "podcast" }]} onclick={() => choose("podcast")}>
    <div class="icon">🎙</div>
    <strong>Podcast</strong>
    <span class="muted small">An RSS feed, and the website for extended data (Radio France).</span>
  </button>
  <button class={["template-card", { active: kind === "folder" }]} onclick={() => choose("folder")}>
    <div class="icon">📁</div>
    <strong>Audio folder</strong>
    <span class="muted small">MP3 files : packs and chapters from their tags and covers.</span>
  </button>
</div>

<div class="panel">
  <div class="grid-2">
    {#if kind === "youtube"}
      <div class="field" style="grid-column: 1 / -1">
        <label for="yt-url">Playlist or video URL</label>
        <input id="yt-url" type="text" bind:value={youtubeUrl} placeholder="https://www.youtube.com/playlist?list=…" />
        <div class="help">The URL of a video with a <code>list=</code> parameter is the URL of its whole playlist. Needs <code>yt-dlp</code>.</div>
      </div>
      <label class="check">
        <input type="checkbox" bind:checked={frameCover} />
        <span>First frame of the first video as pack thumbnail<div class="help">Podcast videos often show a square artwork.</div></span>
      </label>
      <label class="check">
        <input type="checkbox" bind:checked={reverseOrder} />
        <span>Reverse the order<div class="help">For a playlist listed from the newest video. Can be changed later in the config without downloading anything again.</div></span>
      </label>
      <div class="field">
        <label for="yt-min">Skip the videos shorter than (seconds)</label>
        <input id="yt-min" type="number" min="0" bind:value={youtubeMinDuration} />
      </div>
    {:else if kind === "podcast"}
      <div class="field" style="grid-column: 1 / -1">
        <label for="rss-url">RSS feed URL</label>
        <input id="rss-url" type="text" bind:value={rssUrl} placeholder="https://…/feed.xml" />
      </div>
      <div class="field" style="grid-column: 1 / -1">
        <label for="site-url">Website URL <span class="muted">(optional)</span></label>
        <input id="site-url" type="text" bind:value={websiteUrl} placeholder="https://www.radiofrance.fr/franceinter/podcasts/…" />
        <div class="help">
          Extended data : for a Radio France page, the app uses a script that takes the image of each
          episode from the website.
        </div>
        {#if websiteHint}<div class="warning" style="margin-top: 6px">{websiteHint}</div>{/if}
      </div>
      {#if websiteUrl.trim()}
        <div class="field">
          <label for="site-pages">Website pages to read</label>
          <input id="site-pages" type="number" min="1" bind:value={websitePagesCount} />
        </div>
        <div class="field">
          <label for="script">Custom script <span class="muted">(optional)</span></label>
          <PathInput kind="file" bind:value={customScript} title="Custom script" placeholder="(the Radio France script for Radio France)" />
        </div>
      {/if}
      <div class="field">
        <label for="pod-min">Skip the episodes shorter than (seconds)</label>
        <input id="pod-min" type="number" min="0" bind:value={podcastMinDuration} />
      </div>
      <div>
        <label class="check"><input type="checkbox" bind:checked={episodeNumbers} /><span>Episode numbers in the titles</span></label>
        <label class="check"><input type="checkbox" bind:checked={splitSeasons} /><span>One menu per season</span></label>
      </div>
    {:else}
      <div class="field" style="grid-column: 1 / -1">
        <label for="folder">Folder of audio files</label>
        <PathInput bind:value={folder} title="Folder of audio files" />
      </div>
      <div class="field">
        <label for="group">Packs</label>
        <select id="group" bind:value={groupBy}>
          {#each Object.entries(GROUP_BY_LABELS) as [value, label]}<option {value}>{label}</option>{/each}
        </select>
      </div>
      <label class="check">
        <input type="checkbox" bind:checked={chapterTitles} />
        <span>Spoken titles “Chapter N”<div class="help">Off : the title of each file is used.</div></span>
      </label>
    {/if}

    <div class="field">
      <label for="mark">Marked as</label>
      <select id="mark" bind:value={mark}>
        <option value="podcast">Podcast</option>
        <option value="audiobook">Audiobook</option>
        <option value="none">Nothing</option>
      </select>
    </div>
    <div class="field">
      <label for="fit">Menu images</label>
      <select id="fit" bind:value={imageFit}>
        {#each Object.entries(IMAGE_FIT_LABELS) as [value, label]}<option {value}>{label}</option>{/each}
      </select>
    </div>
    <div class="field">
      <label for="lang">Language of the spoken titles</label>
      <select id="lang" bind:value={lang}>
        {#each LANGUAGES as l}<option>{l}</option>{/each}
      </select>
    </div>
    <div class="field">
      <label for="out">Output folder</label>
      <PathInput bind:value={outputFolder} title="Output folder" />
    </div>
    <div class="field" style="grid-column: 1 / -1">
      <label for="cfg-name">Config name <span class="muted">(optional)</span></label>
      <input id="cfg-name" type="text" bind:value={name} placeholder={suggestConfigName(kind, source.trim() || "new")} />
    </div>
  </div>

  <div class="actions" style="margin-top: 8px">
    <button disabled={!ready} onclick={() => create(false)}>Create the config</button>
    <button class="primary" disabled={!ready} onclick={() => create(true)}>Create the config and the pack</button>
  </div>
</div>
