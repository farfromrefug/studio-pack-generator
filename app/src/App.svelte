<script lang="ts">
  import { onMount } from "svelte";
  import { app, type Page } from "./lib/app.svelte";
  import { runs } from "./lib/runs.svelte";
  import Cache from "./pages/Cache.svelte";
  import Configs from "./pages/Configs.svelte";
  import Packs from "./pages/Packs.svelte";
  import Settings from "./pages/Settings.svelte";
  import Templates from "./pages/Templates.svelte";

  const pages: { id: Page; label: string }[] = [
    { id: "configs", label: "Configs" },
    { id: "templates", label: "Templates" },
    { id: "packs", label: "Packs" },
    { id: "cache", label: "Cache" },
    { id: "settings", label: "Settings" },
  ];

  let ready = $state(false);
  let failure = $state<string | null>(null);

  onMount(async () => {
    try {
      await app.init();
      await runs.listen();
      ready = true;
    } catch (e) {
      failure = String(e);
    }
  });
</script>

{#if failure}
  <div class="content"><div class="warning">Can't start : {failure}</div></div>
{:else if ready}
  <div class="layout">
    <nav class="sidebar">
      <div class="brand">Studio Pack Generator</div>
      {#each pages as page}
        <button class={{ active: app.page === page.id }} onclick={() => (app.page = page.id)}>
          {page.label}
          {#if page.id === "configs" && runs.active.length}<span class="badge">{runs.active.length}</span>{/if}
        </button>
      {/each}
    </nav>
    <main class="content">
      <!-- the pages stay mounted : a run keeps its panel and a form its state -->
      <div hidden={app.page !== "configs"}><Configs /></div>
      {#if app.page === "templates"}<Templates />{/if}
      {#if app.page === "packs"}<Packs />{/if}
      {#if app.page === "cache"}<Cache />{/if}
      {#if app.page === "settings"}<Settings />{/if}
    </main>
  </div>
  {#if app.notice}
    <div class={["toast", { error: app.notice.kind === "error" }]} role="status">{app.notice.text}</div>
  {/if}
{/if}
