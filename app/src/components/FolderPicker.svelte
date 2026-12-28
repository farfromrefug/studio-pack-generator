<script lang="ts">
  import { pickFolder } from "../lib/api";
  import { app } from "../lib/app.svelte";

  let { onchange }: { onchange?: () => void } = $props();

  async function browse() {
    const folder = await pickFolder("Output folder", app.outputFolder || undefined);
    if (folder) select(folder);
  }

  function select(folder: string) {
    app.setOutputFolder(folder);
    onchange?.();
  }
</script>

<div class="actions">
  <select
    style="min-width: 280px; width: auto"
    value={app.outputFolder}
    onchange={(e) => select(e.currentTarget.value)}
  >
    {#each app.knownOutputFolders as folder}<option value={folder}>{folder}</option>{/each}
  </select>
  <button onclick={browse}>Browse…</button>
</div>
