<script lang="ts">
  import { FIELD_GROUPS, isEmptyValue, KNOWN_KEYS, type Field } from "../lib/options";
  import type { SpgConfig } from "../lib/types";
  import ConfigField from "./ConfigField.svelte";
  import ExtraParams from "./ExtraParams.svelte";

  let { text = $bindable("") }: { text: string } = $props();

  const parsed = $derived.by((): { config: SpgConfig } | { error: string } => {
    try {
      const value = JSON.parse(text || "{}");
      if (!value || typeof value !== "object" || Array.isArray(value)) {
        return { error: "The config must be a JSON object" };
      }
      return { config: value };
    } catch (e) {
      return { error: String(e) };
    }
  });

  function set(key: string, value: unknown) {
    if (!("config" in parsed)) return;
    const next = { ...parsed.config };
    if (isEmptyValue(value)) delete next[key];
    else next[key] = value;
    text = JSON.stringify(next, null, 2);
  }

  function remove(key: string) {
    if (!("config" in parsed)) return;
    const next = { ...parsed.config };
    delete next[key];
    text = JSON.stringify(next, null, 2);
  }

  // a new parameter starts with an empty-looking value : keep it
  function setExtra(key: string, value: unknown) {
    if (!("config" in parsed)) return;
    text = JSON.stringify({ ...parsed.config, [key]: value === " " ? "" : value }, null, 2);
  }

  const extraKeys = $derived(
    "config" in parsed ? Object.keys(parsed.config).filter((k) => !KNOWN_KEYS.has(k)) : [],
  );

  function valueOf(field: Field): unknown {
    return "config" in parsed ? parsed.config[field.key] : undefined;
  }
</script>

{#if "error" in parsed}
  <div class="warning">The JSON is invalid, fix it in the JSON tab : {parsed.error}</div>
{:else}
  {#each FIELD_GROUPS as group}
    <h3>{group.title}</h3>
    <div class="grid-2">
      {#each group.fields as field}
        <ConfigField {field} value={valueOf(field)} onset={set} />
      {/each}
    </div>
  {/each}
  <ExtraParams config={parsed.config} keys={extraKeys} onset={setExtra} onremove={remove} />
{/if}
