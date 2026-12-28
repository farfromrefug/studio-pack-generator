<script lang="ts">
  import type { Field } from "../lib/options";
  import PathInput from "./PathInput.svelte";

  let {
    field,
    value,
    onset,
  }: { field: Field; value: unknown; onset: (key: string, value: unknown) => void } = $props();

  const text = $derived(typeof value === "string" ? value : "");
  const selected = $derived(Array.isArray(value) ? (value as string[]) : []);
</script>

{#if field.type === "bool"}
  <label class="check">
    <input
      type="checkbox"
      checked={value === true}
      onchange={(e) => onset(field.key, e.currentTarget.checked)}
    />
    <span>{field.label}{#if field.help}<div class="help">{field.help}</div>{/if}</span>
  </label>
{:else}
  <div class="field">
    <label for={`f-${field.key}`}>{field.label}</label>
    {#if field.type === "folder" || field.type === "file"}
      <PathInput kind={field.type} value={text} title={field.label} onchange={(v) => onset(field.key, v)} />
    {:else if field.type === "path"}
      <PathInput kind="folder-or-url" value={text} title={field.label} onchange={(v) => onset(field.key, v)} />
    {:else if field.type === "select"}
      <select id={`f-${field.key}`} value={text} onchange={(e) => onset(field.key, e.currentTarget.value)}>
        <option value="">(default)</option>
        {#each field.options as option}<option value={option}>{option}</option>{/each}
      </select>
    {:else if field.type === "multi"}
      <div class="actions">
        {#each field.options as option}
          <label class="check" style="margin: 0">
            <input
              type="checkbox"
              checked={selected.includes(option)}
              onchange={(e) =>
                onset(
                  field.key,
                  e.currentTarget.checked
                    ? [...selected, option]
                    : selected.filter((o) => o !== option),
                )}
            />
            <span>{option}</span>
          </label>
        {/each}
      </div>
    {:else if field.type === "password"}
      <input id={`f-${field.key}`} type="password" value={text} oninput={(e) => onset(field.key, e.currentTarget.value)} />
    {:else if field.type === "number"}
      <input
        id={`f-${field.key}`}
        type="number"
        min="0"
        value={typeof value === "number" ? value : ""}
        oninput={(e) => onset(field.key, e.currentTarget.value === "" ? undefined : Number(e.currentTarget.value))}
      />
    {:else}
      <input id={`f-${field.key}`} type="text" value={text} oninput={(e) => onset(field.key, e.currentTarget.value)} />
    {/if}
    {#if field.help}<div class="help">{field.help}</div>{/if}
  </div>
{/if}
