<script lang="ts">
  import { api, reveal } from "../lib/api";
  import { app } from "../lib/app.svelte";
  import { formatDate, formatSize } from "../lib/format";
  import type { CacheEntry, CacheKind } from "../lib/types";
  import FolderPicker from "../components/FolderPicker.svelte";

  let entries = $state<CacheEntry[]>([]);
  let loading = $state(false);

  const KINDS: Record<CacheKind, { label: string; help: string }> = {
    "tts-cache": {
      label: "Spoken titles cache",
      help: "Generated voices, reused by the next runs (saves the text to speech).",
    },
    "work-folder": {
      label: "Pack work folder",
      help: "Copies of the audio files and the images the packs are made from.",
    },
    download: {
      label: "YouTube download",
      help: "The mp3 of the videos, not downloaded again by the next runs.",
    },
    "pack-folder": {
      label: "Pack folder",
      help: "The files of a podcast pack : episodes, images, converted files.",
    },
  };

  const total = $derived(entries.reduce((sum, e) => sum + e.size, 0));
  const roots = $derived([app.outputFolder, ...(app.settings?.ttsCachePath ? [app.settings.ttsCachePath] : [])]);

  async function refresh() {
    loading = true;
    try {
      entries = await api.scanCache(app.outputFolder);
    } catch (e) {
      app.fail(e);
    } finally {
      loading = false;
    }
  }

  // the TTS cache is not in the output folder
  function rootsFor(entry: CacheEntry): string[] {
    return entry.kind === "tts-cache" ? [entry.path.replace(/[\\/][^\\/]+$/, "")] : roots;
  }

  async function remove(entry: CacheEntry) {
    if (!confirm(`Delete ${entry.name} (${formatSize(entry.size)}) ?\nThe packs (zip) are kept.`)) return;
    try {
      await api.deletePath(entry.path, rootsFor(entry));
      await refresh();
    } catch (e) {
      app.fail(e);
    }
  }

  async function resetConversion(entry: CacheEntry) {
    try {
      const count = await api.clearMarkers(entry.path, roots);
      app.show(`${count} conversion marker(s) removed : the files are converted again by the next run`);
    } catch (e) {
      app.fail(e);
    }
  }

  async function removeKind(kind: CacheKind) {
    const list = entries.filter((e) => e.kind === kind);
    const size = list.reduce((s, e) => s + e.size, 0);
    if (!list.length || !confirm(`Delete ${list.length} item(s), ${formatSize(size)} ?\nThe packs (zip) are kept.`)) return;
    try {
      for (const entry of list) await api.deletePath(entry.path, rootsFor(entry));
      await refresh();
    } catch (e) {
      app.fail(e);
    }
  }

  $effect(() => {
    app.outputFolder;
    refresh();
  });
</script>

<div class="page-head">
  <div>
    <h1>Cache</h1>
    <p class="muted">What is kept on disk next to the packs. Deleting it never deletes a pack, the next run builds it again.</p>
  </div>
  <div class="actions">
    <FolderPicker />
    <button onclick={refresh} disabled={loading}>Refresh</button>
  </div>
</div>

<div class="panel">
  <div class="page-head" style="margin-bottom: 8px">
    <strong>{entries.length} item(s) · {formatSize(total)}</strong>
    <div class="actions">
      {#each Object.entries(KINDS) as [kind, info]}
        {#if entries.some((e) => e.kind === kind)}
          <button class="danger" onclick={() => removeKind(kind as CacheKind)}>Delete all “{info.label}”</button>
        {/if}
      {/each}
    </div>
  </div>

  {#if entries.length}
    <table>
      <thead>
        <tr><th>Name</th><th>Kind</th><th class="num">Size</th><th>Modified</th><th></th></tr>
      </thead>
      <tbody>
        {#each entries as entry (entry.path)}
          <tr>
            <td style="max-width: 320px; overflow: hidden; text-overflow: ellipsis" title={entry.path}>{entry.name}</td>
            <td><span class="tag" title={KINDS[entry.kind].help}>{KINDS[entry.kind].label}</span></td>
            <td class="num">{formatSize(entry.size)}</td>
            <td class="muted small">{formatDate(entry.modified)}</td>
            <td class="num">
              <div class="actions" style="justify-content: flex-end">
                <button onclick={() => reveal(entry.path)}>Show</button>
                {#if entry.kind === "work-folder" || entry.kind === "pack-folder"}
                  <button onclick={() => resetConversion(entry)} title="Convert the audio and images again at the next run">Reset conversion</button>
                {/if}
                <button class="danger" onclick={() => remove(entry)}>Delete</button>
              </div>
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  {:else}
    <div class="empty">{loading ? "Scanning…" : "Nothing in the cache."}</div>
  {/if}
</div>
