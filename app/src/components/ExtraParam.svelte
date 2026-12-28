<script lang="ts">
  let {
    name,
    value,
    onset,
    onremove,
  }: {
    name: string;
    value: unknown;
    onset: (key: string, value: unknown) => void;
    onremove: (key: string) => void;
  } = $props();

  let jsonError = $state<string | null>(null);

  function setJson(text: string) {
    try {
      onset(name, JSON.parse(text));
      jsonError = null;
    } catch (e) {
      jsonError = String(e);
    }
  }
</script>

<div class="field">
  <label for={`x-${name}`} class="mono">{name}</label>
  <div class="path-input">
    {#if typeof value === "boolean"}
      <select id={`x-${name}`} value={String(value)} onchange={(e) => onset(name, e.currentTarget.value === "true")}>
        <option value="true">true</option>
        <option value="false">false</option>
      </select>
    {:else if typeof value === "number"}
      <input id={`x-${name}`} type="number" {value} oninput={(e) => onset(name, Number(e.currentTarget.value))} />
    {:else if typeof value === "string"}
      <input id={`x-${name}`} type="text" {value} oninput={(e) => onset(name, e.currentTarget.value)} />
    {:else}
      <textarea id={`x-${name}`} rows="4" value={JSON.stringify(value, null, 2)} oninput={(e) => setJson(e.currentTarget.value)}></textarea>
    {/if}
    <button type="button" class="danger" onclick={() => onremove(name)}>Remove</button>
  </div>
  {#if jsonError}<div class="help" style="color: var(--danger)">{jsonError}</div>{/if}
</div>
