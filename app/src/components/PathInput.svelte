<script lang="ts">
  import { pickFile, pickFolder } from "../lib/api";

  let {
    value = $bindable(""),
    kind = "folder",
    placeholder = "",
    title = "Select",
    onchange,
  }: {
    value?: string;
    kind?: "folder" | "file" | "folder-or-url";
    placeholder?: string;
    title?: string;
    onchange?: (value: string) => void;
  } = $props();

  function update(next: string) {
    value = next;
    onchange?.(next);
  }

  async function browse() {
    const picked = kind === "file" ? await pickFile(title) : await pickFolder(title, value || undefined);
    if (picked) update(picked);
  }
</script>

<div class="path-input">
  <input
    type="text"
    {value}
    {placeholder}
    spellcheck="false"
    oninput={(e) => update(e.currentTarget.value)}
  />
  <button type="button" onclick={browse}>{kind === "file" ? "Choose…" : "Browse…"}</button>
</div>
