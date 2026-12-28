<script lang="ts">
  import { packFileUrl } from "../lib/api";

  let { path, available }: { path: string; available: boolean } = $props();
  let url = $state<string | null>(null);

  $effect(() => {
    let current: string | null = null;
    let cancelled = false;
    url = null;
    if (available) {
      packFileUrl(path, "thumbnail.png")
        .then((u) => {
          if (cancelled) URL.revokeObjectURL(u);
          else url = current = u;
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
      if (current) URL.revokeObjectURL(current);
    };
  });
</script>

{#if url}<img src={url} alt="" />{:else}<span>{available ? "…" : "No thumbnail"}</span>{/if}
