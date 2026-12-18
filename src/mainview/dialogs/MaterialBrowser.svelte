<script lang="ts">
  import { Download } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { cubicOut } from "svelte/easing";
  import { fade, fly } from "svelte/transition";
  import type { PatchMaterialHit, SavedPatchMaterial } from "../../shared/patchMaterials";
  import { api } from "../state/api";
  import { modal } from "../ui/keyboard";

  let { onClose }: { onClose: () => void } = $props();

  let saved = $state<SavedPatchMaterial[]>([]);
  let query = $state("");
  let searched = $state("");
  let hits = $state<PatchMaterialHit[]>([]);
  let cursor = $state<string | null>(null);
  let searching = $state(false);
  let reading = $state(true);
  let searchError = $state("");
  let libraryError = $state("");
  let downloadError = $state("");
  let downloading = $state<string | null>(null);
  const savedIds = $derived(new Set(saved.map(({ id }) => id)));

  onMount(() => {
    void api.listPatchMaterials({}).then(
      (library) => {
        saved = [...library.filter(({ id }) => !savedIds.has(id)), ...saved].sort(byTitle);
        reading = false;
      },
      () => {
        libraryError = "Could not read the offline material library.";
        reading = false;
      },
    );
    void search();
  });

  function byTitle(a: SavedPatchMaterial, b: SavedPatchMaterial) {
    return a.title.localeCompare(b.title);
  }

  async function search(more = false) {
    if (searching) return;
    searching = true;
    searchError = "";
    if (!more) {
      searched = query.trim();
      cursor = null;
      hits = [];
    }
    try {
      const page = await api.searchPatchMaterials({ query: searched, cursor: cursor ?? undefined });
      const seen = new Set(hits.map(({ id }) => id));
      hits = [...hits, ...page.hits.filter(({ id }) => !seen.has(id))];
      cursor = page.nextCursor;
    } catch (error) {
      searchError = `Could not search Patch. ${error instanceof Error ? error.message : "Try again when online."}`;
    } finally {
      searching = false;
    }
  }

  async function download(id: string) {
    if (downloading || savedIds.has(id)) return;
    downloadError = "";
    downloading = id;
    try {
      const material = await api.downloadPatchMaterial({ id });
      if (!savedIds.has(material.id)) saved = [...saved, material].sort(byTitle);
    } catch (error) {
      downloadError = `Could not download the material. ${error instanceof Error ? error.message : "Try again."}`;
    } finally {
      downloading = null;
    }
  }
</script>

<svelte:window onkeydown={(event) => event.key === "Escape" && onClose()} />

<div class="backdrop" role="presentation" transition:fade|global={{ duration: 150 }} onclick={(event) => event.target === event.currentTarget && onClose()}>
  <div class="dialog browser" role="dialog" aria-modal="true" aria-labelledby="material-browser-title" use:modal transition:fly|global={{ y: 12, duration: 200, easing: cubicOut }}>
    <h2 id="material-browser-title">Material Browser</h2>
    <div class="browser-columns">
      <section aria-labelledby="patch-catalog-title">
        <h3 id="patch-catalog-title">Patch catalog</h3>
        <form class="search" onsubmit={(event) => { event.preventDefault(); void search(); }}>
          <input bind:value={query} data-autofocus aria-label="Search Patch materials" placeholder="Grass, marble, wood…" maxlength="200" />
          <button type="submit" disabled={searching}>Search</button>
        </form>
        <p class="muted">CC0 materials</p>
        {#if searching}<p role="status">Searching Patch…</p>{/if}
        {#if searchError}<p role="alert">{searchError}</p>{/if}
        {#if downloadError}<p role="alert">{downloadError}</p>{/if}
        {#if hits.length > 0}
          <ul aria-label="Material search results">
            {#each hits as hit (hit.id)}
              <li class="result">
                {#if hit.thumbnail}<img src={hit.thumbnail} alt="" width="42" height="42" loading="lazy" referrerpolicy="no-referrer" />{/if}
                <span class="result-label">{hit.title}<small>{hit.source}</small></span>
                {#if savedIds.has(hit.id)}
                  <span class="muted">Downloaded</span>
                {:else}
                  <button type="button" disabled={downloading !== null} aria-label={`Download ${hit.title}`} onclick={() => void download(hit.id)}>
                    {#if downloading === hit.id}
                      Downloading…
                    {:else}
                      <Download class="button-icon" size={14} aria-hidden="true" />
                      Download
                    {/if}
                  </button>
                {/if}
              </li>
            {/each}
          </ul>
        {:else if !searching && !searchError}
          <p role="status">No materials found.</p>
        {/if}
        {#if cursor}<button type="button" disabled={searching} onclick={() => void search(true)}>Load more</button>{/if}
      </section>
      <section aria-labelledby="saved-materials-title">
        <h3 id="saved-materials-title">Downloaded in this world</h3>
        {#if reading}<p role="status">Loading materials…</p>{/if}
        {#if libraryError}<p role="alert">{libraryError}</p>{/if}
        {#if saved.length > 0}
          <ul aria-label="Downloaded materials">
            {#each saved as material (material.id)}
              <li>{material.title}<small>{material.credit}</small></li>
            {/each}
          </ul>
        {:else if !reading && !libraryError}
          <p class="muted">Downloaded materials appear in both generators and are available offline.</p>
        {/if}
      </section>
    </div>
    <div class="row"><button type="button" onclick={onClose}>Close</button></div>
  </div>
</div>

<style>
  .browser {
    width: min(840px, calc(100vw - 2 * var(--space-lg)));
    max-height: calc(100vh - 2 * var(--space-lg));
    overflow: auto;
  }
  .browser-columns {
    display: grid;
    grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
    gap: var(--space-lg);
  }
  section {
    display: grid;
    align-content: start;
    gap: var(--space-xs);
    min-width: 0;
  }
  .search {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: var(--space-xs);
  }
  ul {
    display: grid;
    gap: var(--space-xs);
    max-height: 18rem;
    overflow: auto;
    padding: 0;
    margin: 0;
    list-style: none;
  }
  li {
    padding-block: var(--space-xs);
    border-bottom: var(--rule-hair) solid var(--color-rule);
    overflow-wrap: anywhere;
  }
  .result {
    display: flex;
    align-items: center;
    gap: var(--space-xs);
  }
  img {
    flex-shrink: 0;
    object-fit: cover;
    border-radius: var(--radius-card);
  }
  .result-label {
    flex: 1;
    min-width: 0;
  }
  small {
    display: block;
  }
  h3, p {
    margin: 0;
  }
  .muted, small {
    color: var(--color-muted);
    font-size: var(--text-xs);
  }
  @media (max-width: 650px) {
    .browser-columns {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
