<script lang="ts">
  import { api, reveal } from "../lib/api";
  import { app } from "../lib/app.svelte";
  import { formatDate, formatSize } from "../lib/format";
  import { runs } from "../lib/runs.svelte";
  import type { PackInfo } from "../lib/types";
  import FolderPicker from "../components/FolderPicker.svelte";
  import PackThumb from "../components/PackThumb.svelte";
  import Player from "../components/Player.svelte";

  let packs = $state<PackInfo[]>([]);
  let loading = $state(false);
  let preview = $state<PackInfo | null>(null);
  let filter = $state("");

  const visible = $derived(
    packs.filter((p) => (p.title ?? p.fileName).toLowerCase().includes(filter.toLowerCase())),
  );

  async function refresh() {
    loading = true;
    try {
      packs = await api.listPacks(app.outputFolder);
    } catch (e) {
      app.fail(e);
    } finally {
      loading = false;
    }
  }

  async function remove(pack: PackInfo) {
    if (!confirm(`Delete ${pack.fileName} ?`)) return;
    try {
      await api.deletePath(pack.path, [app.outputFolder]);
      await refresh();
    } catch (e) {
      app.fail(e);
    }
  }

  $effect(() => {
    app.outputFolder;
    refresh();
  });

  // a pack was just created
  const finished = $derived(runs.list.filter((r) => r.status === "done").length);
  $effect(() => {
    finished;
    refresh();
  });
</script>

<div class="page-head">
  <div>
    <h1>Packs</h1>
    <p class="muted">The zip packs of the output folder.</p>
  </div>
  <div class="actions">
    <FolderPicker />
    <button onclick={refresh} disabled={loading}>Refresh</button>
  </div>
</div>

{#if packs.length > 4}
  <input type="text" placeholder="Filter" bind:value={filter} style="max-width: 300px; margin-bottom: 12px" />
{/if}

{#if visible.length}
  <div class="cards">
    {#each visible as pack (pack.path)}
      <div class="card">
        <div class="thumb"><PackThumb path={pack.path} available={pack.hasThumbnail} /></div>
        <div class="body">
          <div class="title">{pack.title ?? pack.fileName}</div>
          {#if pack.error}
            <div class="warning">{pack.error}</div>
          {:else}
            <div>
              {#if pack.podcast}<span class="tag podcast">podcast</span>{/if}
              {#if pack.audiobook}<span class="tag audiobook">audiobook</span>{/if}
              {#if pack.nightMode}<span class="tag">night mode</span>{/if}
              <span class="tag">{pack.stageCount} stages</span>
            </div>
            {#if pack.description}<div class="muted small" style="margin-top: 4px">{pack.description}</div>{/if}
          {/if}
          <div class="muted small" style="margin-top: 6px">{formatSize(pack.size)} · {formatDate(pack.modified)}</div>
          <div class="muted small mono" style="word-break: break-all; user-select: text" title={pack.path}>
            {pack.path}
          </div>
        </div>
        <div class="foot">
          <button class="primary" disabled={!!pack.error} onclick={() => (preview = pack)}>▶ Play</button>
          <button onclick={() => reveal(pack.path)}>Show</button>
          <button class="danger" onclick={() => remove(pack)}>Delete</button>
        </div>
      </div>
    {/each}
  </div>
{:else}
  <div class="panel empty">{loading ? "Loading…" : "No pack in this folder."}</div>
{/if}

{#if preview}
  <div
    class="modal-backdrop"
    role="presentation"
    onclick={(e) => e.target === e.currentTarget && (preview = null)}
    onkeydown={(e) => e.key === "Escape" && (preview = null)}
  >
    <div class="modal" role="dialog" aria-modal="true" tabindex="-1">
      <div class="page-head" style="margin-bottom: 8px">
        <span class="muted small mono">{preview.fileName}</span>
        <button onclick={() => (preview = null)}>Close</button>
      </div>
      {#key preview.path}<Player path={preview.path} />{/key}
    </div>
  </div>
{/if}
