<script lang="ts">
  import { api } from "../lib/api";
  import { app } from "../lib/app.svelte";
  import type { ToolInfo } from "../lib/types";
  import PathInput from "../components/PathInput.svelte";

  let cliCommand = $state(app.settings?.cliCommand ?? "");
  let configsDir = $state(app.settings?.configsDir ?? "");
  let defaultOutputFolder = $state(app.settings?.defaultOutputFolder ?? "");
  let ttsCachePath = $state(app.settings?.ttsCachePath ?? "");
  let tools = $state<ToolInfo[]>([]);
  let checking = $state(false);

  async function save() {
    try {
      app.settings = await api.saveSettings({
        cliCommand: cliCommand.trim() === app.settings?.defaultCliCommand ? undefined : cliCommand.trim(),
        configsDir,
        defaultOutputFolder,
        ttsCachePath,
      });
      await app.refreshConfigs();
      app.show("Settings saved");
      await check();
    } catch (e) {
      app.fail(e);
    }
  }

  async function check() {
    checking = true;
    try {
      tools = await api.checkTools();
    } catch (e) {
      app.fail(e);
    } finally {
      checking = false;
    }
  }

  check();
</script>

<div class="page-head">
  <div>
    <h1>Settings</h1>
    <p class="muted">The app runs the generator command line : <code>&lt;command&gt; --config &lt;file&gt; --progress-json</code>.</p>
  </div>
  <button class="primary" onclick={save}>Save</button>
</div>

<div class="panel">
  <div class="field">
    <label for="cli">Generator command</label>
    <input id="cli" type="text" bind:value={cliCommand} class="mono" spellcheck="false" />
    <div class="help">
      Default : <code>{app.settings?.defaultCliCommand}</code>
      <button class="link" onclick={() => (cliCommand = app.settings?.defaultCliCommand ?? "")}>reset</button>.
      Quote the paths with spaces. The <code>SPG_CLI</code> environment variable sets the default.
    </div>
  </div>
  <div class="field">
    <label for="cfgs">Configs folder</label>
    <PathInput bind:value={configsDir} title="Configs folder" />
  </div>
  <div class="field">
    <label for="out">Default output folder</label>
    <PathInput bind:value={defaultOutputFolder} title="Default output folder" />
  </div>
  <div class="field">
    <label for="tts">Spoken titles cache folder <span class="muted">(optional)</span></label>
    <PathInput bind:value={ttsCachePath} title="TTS cache folder" />
    <div class="help">Same as the <code>ttsCachePath</code> option : by default the cache is next to the generator.</div>
  </div>
</div>

<div class="panel">
  <div class="page-head" style="margin-bottom: 8px">
    <h2 style="margin: 0">Tools</h2>
    <button onclick={check} disabled={checking}>Check again</button>
  </div>
  <table>
    <tbody>
      {#each tools as tool}
        <tr>
          <td style="width: 140px"><strong>{tool.name}</strong></td>
          <td class="muted">{tool.purpose}</td>
          <td class="mono small">{tool.found ? (tool.version ?? "found") : "not found"}</td>
          <td style="width: 24px">{tool.found ? "✓" : "✗"}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  <p class="muted small" style="margin-top: 8px">
    ffmpeg is required. ImageMagick and pico2wave generate the missing images and spoken titles,
    yt-dlp is only needed for the YouTube playlists.
  </p>
</div>
