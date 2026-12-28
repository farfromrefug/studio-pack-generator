<script lang="ts">
  import { reveal } from "../lib/api";
  import { baseName } from "../lib/format";
  import { describeProgress, progressFraction } from "../lib/progress";
  import { runs, type Run } from "../lib/runs.svelte";

  let { run }: { run: Run } = $props();
  let showLog = $state(false);
  let logElement = $state<HTMLElement>();

  const fraction = $derived(progressFraction(run.progress));
  const label = $derived(describeProgress(run.progress));

  $effect(() => {
    run.log.length;
    if (showLog && logElement) logElement.scrollTop = logElement.scrollHeight;
  });
</script>

<div class="panel">
  <div class="page-head" style="margin-bottom: 8px">
    <div>
      <strong>{run.config}</strong>
      <span class="status {run.status}"> · {run.status}</span>
      <div class="muted small">{run.status === "running" ? label : run.status === "done" ? label : ""}</div>
    </div>
    <div class="actions">
      {#if run.status === "running"}
        <button class="danger" onclick={() => runs.cancel(run.id)}>Cancel</button>
      {/if}
      <button onclick={() => (showLog = !showLog)}>{showLog ? "Hide" : "Show"} log</button>
    </div>
  </div>

  {#if run.status === "running" || run.status === "done"}
    <div class={["progress", { indeterminate: run.status === "running" && fraction === null }]}>
      <div style:width={fraction === null ? undefined : `${Math.round(fraction * 100)}%`}></div>
    </div>
    {#if run.status === "running"}
      <div class="muted small" style="margin-top: 6px">
        {#if run.progress.packName}<span>{run.progress.packName}</span>{/if}
        {#if run.progress.item}<span> · {run.progress.item}</span>{/if}
      </div>
    {/if}
  {/if}

  {#if run.error}
    <div class="warning" style="margin-top: 8px">{run.error}</div>
  {/if}

  {#if run.progress.warnings.length}
    <div class="warning" style="margin-top: 8px">
      {#each run.progress.warnings as message}<div>{message}</div>{/each}
    </div>
  {/if}

  {#if run.progress.zips.length}
    <h3>Packs</h3>
    {#each run.progress.zips as zip}
      <div class="actions" style="margin-bottom: 4px">
        <span class="mono small">{baseName(zip)}</span>
        <button class="link" onclick={() => reveal(zip)}>Show in folder</button>
      </div>
    {/each}
  {/if}

  {#if showLog}
    <div class="log mono" style="margin-top: 10px" bind:this={logElement}>
      {#each run.log as entry}<div class={{ err: entry.stream === "stderr" }}>{entry.line}</div>{/each}
    </div>
  {/if}
</div>
