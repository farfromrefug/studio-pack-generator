<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { api, packFileUrl } from "../lib/api";
  import {
    audioEnded,
    getStage,
    home,
    ok,
    parseStory,
    startPosition,
    wheel,
    wheelIndicator,
    type Position,
    type Story,
  } from "../lib/player";

  let { path }: { path: string } = $props();

  let story = $state<Story | null>(null);
  let position = $state<Position | null>(null);
  let started = $state(false);
  let error = $state<string | null>(null);
  let imageUrl = $state<string | null>(null);
  let playing = $state(false);
  let audioElement = $state<HTMLAudioElement>();
  const urls = new Map<string, Promise<string>>();
  let shown = 0;

  const stage = $derived(story && position ? getStage(story, position) : null);
  const indicator = $derived(story && position ? wheelIndicator(story, position) : null);

  function assetUrl(name: string): Promise<string> {
    let url = urls.get(name);
    if (!url) {
      url = packFileUrl(path, `assets/${name}`);
      urls.set(name, url);
    }
    return url;
  }

  onMount(async () => {
    try {
      story = parseStory(await api.packStory(path));
      position = startPosition(story);
    } catch (e) {
      error = String(e);
    }
  });

  onDestroy(() => {
    audioElement?.pause();
    for (const url of urls.values()) url.then((u) => URL.revokeObjectURL(u));
  });

  // show the stage : image and audio
  $effect(() => {
    const current = stage;
    if (!started || !current || !audioElement) return;
    const ticket = ++shown;
    (async () => {
      try {
        const [image, audio] = await Promise.all([
          current.image ? assetUrl(current.image) : null,
          current.audio ? assetUrl(current.audio) : null,
        ]);
        if (ticket !== shown) return;
        imageUrl = image;
        if (audio) {
          audioElement!.src = audio;
          await audioElement!.play();
        } else {
          audioElement!.removeAttribute("src");
          audioElement!.load();
        }
      } catch (e) {
        if (ticket === shown) error = String(e);
      }
    })();
  });

  function go(next: Position | null) {
    if (next) position = next;
  }

  const actions = {
    ok: () => go(ok(story!, position!)),
    home: () => go(home(story!, position!)),
    previous: () => go(wheel(story!, position!, -1)),
    next: () => go(wheel(story!, position!, 1)),
    togglePause: () => {
      if (!audioElement?.src) return;
      if (audioElement.paused) audioElement.play();
      else audioElement.pause();
    },
  };
</script>

{#if error}
  <div class="warning">{error}</div>
{:else if !story}
  <p class="muted">Loading…</p>
{:else}
  <div class="device">
    <div>
      <div class="screen">
        {#if !started}
          <button class="primary" onclick={() => (started = true)}>▶ Start</button>
        {:else if imageUrl}
          <img src={imageUrl} alt={stage?.name} />
        {:else}
          <span>{stage?.name}</span>
        {/if}
      </div>
      <div class="controls">
        <button disabled={!started || !stage?.controlSettings.wheel} onclick={actions.previous} title="Wheel left">◀</button>
        <button disabled={!started || !stage?.controlSettings.ok} class="ok primary" onclick={actions.ok} title="OK">OK</button>
        <button disabled={!started || !stage?.controlSettings.wheel} onclick={actions.next} title="Wheel right">▶</button>
        <button disabled={!started || !stage?.controlSettings.home} onclick={actions.home} title="Home">⌂</button>
        <button disabled={!started} onclick={actions.togglePause} title="Pause / play">{playing ? "⏸" : "⏯"}</button>
      </div>
      <audio
        bind:this={audioElement}
        onplay={() => (playing = true)}
        onpause={() => (playing = false)}
        onended={() => {
          playing = false;
          go(audioEnded(story!, position!));
        }}
      ></audio>
    </div>
    <div style="flex: 1; min-width: 220px">
      <h2>{story.title}</h2>
      {#if story.description}<p class="muted">{story.description}</p>{/if}
      <p>
        {#if story.podcast}<span class="tag podcast">podcast</span>{/if}
        {#if story.audiobook}<span class="tag audiobook">audiobook</span>{/if}
        <span class="tag">{story.stageNodes.length} stages</span>
      </p>
      {#if started && stage}
        <h3>Now</h3>
        <p><strong>{stage.name}</strong> {#if indicator}<span class="muted">({indicator})</span>{/if}</p>
        <p class="muted small">
          Wheel ◀ ▶ moves in the list, OK enters or plays, ⌂ goes back. The end of a story goes
          on as on the device.
        </p>
      {/if}
    </div>
  </div>
{/if}
