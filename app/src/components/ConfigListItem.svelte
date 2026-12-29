<script lang="ts">
  import { app } from "../lib/app.svelte";
  import { formatDate } from "../lib/format";
  import { describeProgress, progressFraction } from "../lib/progress";
  import { runs } from "../lib/runs.svelte";

  let { name, valid, storyPath, selected, onselect }: {
    name: string;
    valid: boolean;
    storyPath: string | null;
    selected: boolean;
    onselect: () => void;
  } = $props();

  const made = $derived(app.madePacks[name]);
  const running = $derived(runs.active.find((r) => r.config === name));
  const fraction = $derived(running ? progressFraction(running.progress) : null);
</script>

<button class={{ active: selected }} onclick={onselect}>
  <div class="name config-name">
    <span style="overflow: hidden; text-overflow: ellipsis">{name}</span>
    {#if running}
      <span class="tag running">running</span>
    {:else if made}
      <span class="tag made" title={made.map((m) => m.path).join("\n")}>✓ {made.length > 1 ? made.length : "made"}</span>
    {/if}
  </div>
  <div class="muted small" style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap">
    {valid ? (storyPath ?? "no story path") : "invalid JSON"}
  </div>
  {#if running}
    <div class={["progress", { indeterminate: fraction === null }]} style="margin-top: 6px; height: 5px">
      <div style:width={fraction === null ? undefined : `${Math.round(fraction * 100)}%`}></div>
    </div>
    <div class="muted small" style="margin-top: 3px">{describeProgress(running.progress)}</div>
  {:else if made}
    <div class="muted small" style="margin-top: 2px">Made {formatDate(made[0].modified)}</div>
  {/if}
</button>
