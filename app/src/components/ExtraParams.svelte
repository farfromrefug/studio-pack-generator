<script lang="ts">
  import type { SpgConfig } from "../lib/types";
  import ExtraParam from "./ExtraParam.svelte";

  let {
    config,
    keys,
    onset,
    onremove,
  }: {
    config: SpgConfig;
    keys: string[];
    onset: (key: string, value: unknown) => void;
    onremove: (key: string) => void;
  } = $props();

  let newKey = $state("");
  let newType = $state<"text" | "number" | "bool">("text");

  function add() {
    const key = newKey.trim();
    if (!key || key in config) return;
    onset(key, newType === "bool" ? true : newType === "number" ? 0 : " ");
    newKey = "";
  }
</script>

<h3>Other parameters</h3>
<p class="muted small">
  Not in the form : options of a custom script (read from the config), <code>metadata</code>,
  <code>i18n</code>… A key the generator doesn't know is ignored.
</p>

{#each keys as key (key)}
  <ExtraParam name={key} value={config[key]} {onset} {onremove} />
{/each}

<div class="path-input" style="margin-top: 8px">
  <input type="text" placeholder="New parameter name" bind:value={newKey} onkeydown={(e) => e.key === "Enter" && add()} />
  <select bind:value={newType} style="width: 110px">
    <option value="text">text</option>
    <option value="number">number</option>
    <option value="bool">yes / no</option>
  </select>
  <button type="button" onclick={add} disabled={!newKey.trim()}>Add</button>
</div>
