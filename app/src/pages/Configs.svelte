<script lang="ts">
  import { api, pickFile } from "../lib/api";
  import { app } from "../lib/app.svelte";
  import { formatDate } from "../lib/format";
  import { overallFraction } from "../lib/progress";
  import { runs } from "../lib/runs.svelte";
  import { uniqueConfigName } from "../lib/templates";
  import ConfigListItem from "../components/ConfigListItem.svelte";
  import ConfigForm from "../components/ConfigForm.svelte";
  import RunPanel from "../components/RunPanel.svelte";

  let text = $state("");
  let saved = $state("");
  let loaded = $state<string | null>(null);
  let tab = $state<"form" | "json">("form");
  let filter = $state("");
  let jsonError = $derived.by(() => {
    try {
      JSON.parse(text || "{}");
      return null;
    } catch (e) {
      return String(e);
    }
  });

  let redo = $state({ images: false, audioItems: false, audio: false });
  let showRedo = $state(false);
  const redoFlags = $derived([
    ...(redo.images ? ["--redo-images"] : []),
    ...(redo.audioItems ? ["--redo-audio-items"] : []),
    ...(redo.audio ? ["--redo-audio"] : []),
  ]);

  const dirty = $derived(loaded !== null && text !== saved);
  const visible = $derived(
    app.configs.filter((c) => c.name.toLowerCase().includes(filter.toLowerCase())),
  );
  const overall = $derived(overallFraction(runs.active.map((r) => r.progress)));
  const run = $derived(app.selectedConfig ? runs.forConfig(app.selectedConfig) : undefined);

  // load the config selected in the list (or by another page)
  $effect(() => {
    const name = app.selectedConfig;
    if (name !== loaded) load(name);
  });

  async function load(name: string | null) {
    if (!name) {
      loaded = null;
      text = saved = "";
      return;
    }
    try {
      saved = text = await api.readConfig(name);
      loaded = name;
    } catch (e) {
      app.fail(e);
      app.selectedConfig = loaded;
    }
  }

  function select(name: string) {
    if (name === app.selectedConfig) return;
    if (dirty && !confirm("Discard the unsaved changes ?")) return;
    app.selectedConfig = name;
  }

  async function save(): Promise<boolean> {
    if (!loaded) return false;
    if (jsonError) {
      app.show(`Invalid JSON : ${jsonError}`, "error");
      return false;
    }
    try {
      await api.writeConfig(loaded, text);
      saved = text;
      await app.refreshConfigs();
      app.show("Saved");
      return true;
    } catch (e) {
      app.fail(e);
      return false;
    }
  }

  async function saveAndRun() {
    if (dirty && !(await save())) return;
    if (loaded) {
      document.querySelector("main.content")?.scrollTo({ top: 0, behavior: "smooth" });
      await runs.start(loaded, redoFlags);
      // a redo is for one run
      redo = { images: false, audioItems: false, audio: false };
      showRedo = false;
    }
  }

  async function create(content = "{\n  \"storyPath\": \"\"\n}\n", base = "new-config") {
    try {
      const name = uniqueConfigName(base, app.configs.map((c) => c.name));
      await api.writeConfig(name, content);
      await app.refreshConfigs();
      app.selectedConfig = name;
    } catch (e) {
      app.fail(e);
    }
  }

  // the name asked for a duplicate or a rename : an inline field, window.prompt is not available
  let naming = $state<{ mode: "duplicate" | "rename"; value: string } | null>(null);

  function startNaming(mode: "duplicate" | "rename") {
    if (!loaded) return;
    const stem = loaded.replace(/\.json$/, "");
    naming = { mode, value: mode === "duplicate" ? `${stem}-copy` : stem };
  }

  function typedName(value: string): string | null {
    const stem = value.trim().replace(/\.json$/i, "");
    if (!stem || /[\\/]/.test(stem) || stem.startsWith(".")) {
      app.show("Invalid name : no slash, not empty, no leading dot", "error");
      return null;
    }
    const name = `${stem}.json`;
    if (app.configs.some((c) => c.name.toLowerCase() === name.toLowerCase() && c.name !== loaded)) {
      app.show(`${name} already exists`, "error");
      return null;
    }
    if (naming?.mode === "duplicate" && name === loaded) {
      app.show("Give another name", "error");
      return null;
    }
    return name;
  }

  async function applyNaming() {
    if (!naming || !loaded) return;
    const name = typedName(naming.value);
    if (!name) return;
    if (jsonError) {
      app.show(`Invalid JSON : ${jsonError}`, "error");
      return;
    }
    try {
      if (naming.mode === "rename") {
        if (name === loaded) {
          naming = null;
          return;
        }
        await api.writeConfig(name, text);
        await api.movePackIndex(loaded, name);
        await api.deleteConfig(loaded);
        saved = text;
        loaded = name;
      } else {
        await api.writeConfig(name, text);
      }
      naming = null;
      await app.refreshConfigs();
      app.selectedConfig = name;
    } catch (e) {
      app.fail(e);
    }
  }

  async function remove() {
    if (!loaded || !confirm(`Delete the config ${loaded} ?`)) return;
    try {
      await api.deleteConfig(loaded);
      app.selectedConfig = null;
      await app.refreshConfigs();
    } catch (e) {
      app.fail(e);
    }
  }

  async function importFile() {
    const path = await pickFile("Import a config", ["json"]);
    if (!path) return;
    try {
      const name = await api.importConfig(path);
      await app.refreshConfigs();
      app.selectedConfig = name;
    } catch (e) {
      app.fail(e);
    }
  }
</script>

<div class="page-head">
  <div>
    <h1>Configs</h1>
    <p class="muted">The JSON configs of the generator : each one makes packs from a source.</p>
  </div>
  <div class="actions">
    <button onclick={importFile}>Import…</button>
    <button onclick={() => app.open("templates")}>From a template…</button>
    <button class="primary" onclick={() => create()}>New config</button>
  </div>
</div>

<div class="split">
  <div class="panel">
    {#if runs.active.length}
      <div class="overall">
        <div class="small"><strong>{runs.active.length} running</strong>{overall !== null ? ` · ${Math.round(overall * 100)} %` : ""}</div>
        <div class={["progress", { indeterminate: overall === null }]} style="height: 5px; margin-top: 4px">
          <div style:width={overall === null ? undefined : `${Math.round(overall * 100)}%`}></div>
        </div>
      </div>
    {/if}
    <input type="text" placeholder="Filter" bind:value={filter} style="margin-bottom: 8px" />
    <div class="list">
      {#each visible as config (config.name)}
        <ConfigListItem
          name={config.name}
          valid={config.valid}
          storyPath={config.storyPath}
          selected={config.name === app.selectedConfig}
          onselect={() => select(config.name)}
        />
      {:else}
        <div class="empty">No config yet.<br />Create one or start from a template.</div>
      {/each}
    </div>
  </div>

  <div>
    {#if loaded}
      <!-- the progress is above the form : a long form would hide it -->
      {#if run}<div style="margin-bottom: 14px"><RunPanel {run} /></div>{/if}
      <div class="panel">
        <div class="page-head" style="margin-bottom: 8px">
          <div>
            <h2 style="margin: 0">{loaded}{#if dirty} <span class="muted">· unsaved</span>{/if}</h2>
            <div class="muted small">
              {formatDate(app.configs.find((c) => c.name === loaded)?.modified ?? 0)}
            </div>
          </div>
          <div class="actions">
            <button onclick={() => startNaming("rename")}>Rename</button>
            <button onclick={() => startNaming("duplicate")}>Duplicate</button>
            <button class="danger" onclick={remove}>Delete</button>
            <button disabled={!dirty} onclick={save}>Save</button>
            <button class={{ active: showRedo || redoFlags.length > 0 }} onclick={() => (showRedo = !showRedo)}>
              Redo{redoFlags.length ? ` (${redoFlags.length})` : "…"}
            </button>
            <button class="primary" disabled={run?.status === "running"} onclick={saveAndRun}>
              Create pack
            </button>
          </div>
        </div>
        {#if naming}
          <form
            class="panel"
            style="display: flex; background: var(--panel-2); margin-bottom: 12px; gap: 8px; align-items: center"
            onsubmit={(e) => {
              e.preventDefault();
              applyNaming();
            }}
          >
            <strong>{naming.mode === "rename" ? "Rename" : "Duplicate as"}</strong>
            <!-- svelte-ignore a11y_autofocus -->
            <input type="text" autofocus bind:value={naming.value} style="flex: 1" />
            <span class="muted">.json</span>
            <button type="submit" class="primary">{naming.mode === "rename" ? "Rename" : "Duplicate"}</button>
            <button type="button" onclick={() => (naming = null)}>Cancel</button>
          </form>
        {/if}
        {#if showRedo}
          <div class="panel" style="background: var(--panel-2); margin-bottom: 12px">
            <strong>Make again, for the next run</strong>
            <p class="muted small">
              The changed options are detected : what depends on them is already made again. Use this to
              force it. Nothing is downloaded again.
            </p>
            <label class="check"><input type="checkbox" bind:checked={redo.images} /><span>Menu images<div class="help">The generated images, and the conversion of the others (crop, fit…)</div></span></label>
            <label class="check"><input type="checkbox" bind:checked={redo.audioItems} /><span>Spoken titles (TTS)<div class="help">Without the TTS cache</div></span></label>
            <label class="check"><input type="checkbox" bind:checked={redo.audio} /><span>Audio conversion<div class="help">The originals are converted again (volume, delay, cut)</div></span></label>
            <button class="link" onclick={() => (redo = { images: true, audioItems: true, audio: true })}>Everything</button>
          </div>
        {/if}
        <div class="tabs">
          <button class={{ active: tab === "form" }} onclick={() => (tab = "form")}>Form</button>
          <button class={{ active: tab === "json" }} onclick={() => (tab = "json")}>JSON</button>
        </div>
        {#if tab === "form"}
          <ConfigForm bind:text />
        {:else}
          <textarea rows="24" bind:value={text} spellcheck="false"></textarea>
          {#if jsonError}<div class="warning" style="margin-top: 8px">{jsonError}</div>{/if}
        {/if}
      </div>
    {:else}
      <div class="panel empty">Select a config.</div>
    {/if}
  </div>
</div>
