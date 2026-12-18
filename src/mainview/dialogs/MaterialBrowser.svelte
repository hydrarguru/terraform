<script lang="ts">
  import DialogHeader from "./DialogHeader.svelte";
  import MaterialSphere from "../map/MaterialSphere.svelte";
  import { Download, Info, Search, Trash2, X } from "@lucide/svelte";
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
  let confirming = $state<string | null>(null);
  let deleting = $state(false);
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

  async function deleteDownload(id: string) {
    deleting = true;
    libraryError = "";
    try {
      await api.deletePatchMaterial({ id });
      saved = saved.filter(material => material.id !== id);
      confirming = null;
    } catch {
      libraryError = "Could not delete the downloaded material. Try again.";
    } finally {
      deleting = false;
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
    <DialogHeader id="material-browser-title" title="Material Browser" onClose={onClose} />
    <div class="browser-columns">
      <section aria-labelledby="patch-catalog-title">
        <h3 id="patch-catalog-title">Patch catalog</h3>
        <form class="search" onsubmit={(event) => { event.preventDefault(); void search(); }}>
          <input bind:value={query} data-autofocus aria-label="Search Patch materials" placeholder="Grass, marble, wood…" maxlength="200" />
          <button type="submit" class="quiet" aria-label="Search" disabled={searching}>
            <Search size={17} aria-hidden="true" />
          </button>
        </form>
        <p class="muted">CC0 materials</p>
        {#if searching}<p role="status">Searching Patch…</p>{/if}
        {#if searchError}<p role="alert">{searchError}</p>{/if}
        {#if downloadError}<p role="alert">{downloadError}</p>{/if}
        {#if hits.length > 0}
          <ul aria-label="Material search results">
            {#each hits as hit (hit.id)}
              <li class="result">
                {#if hit.thumbnail}
                  <img src={hit.thumbnail} alt="" width="84" height="84" loading="lazy" referrerpolicy="no-referrer" />
                {:else}
                  <span class="muted">No preview</span>
                {/if}
                <span class="result-label">{hit.title}</span>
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
              <li class="result">
                <MaterialSphere id={material.id} size={84} />
                <span class="result-label">{material.title}</span>
                <div class="tile-actions">
                  {#if confirming === material.id}
                    <button class="danger" disabled={deleting} aria-label="Confirm deletion of {material.title}" onclick={() => deleteDownload(material.id)}>Delete</button>
                    <button class="quiet" disabled={deleting} aria-label="Cancel deletion" onclick={() => confirming = null}>
                      <X size={16} aria-hidden="true" />
                    </button>
                  {:else}
                    <div class="attribution">
                      <button class="quiet" aria-label="Attribution for {material.title}" aria-describedby={"credit-" + material.id}>
                        <Info size={17} aria-hidden="true" />
                      </button>
                      <div id={"credit-" + material.id} role="tooltip">{material.credit}</div>
                    </div>
                    <button class="quiet remove" disabled={deleting || reading} aria-label="Delete download of {material.title}" title="Delete download" onclick={() => confirming = material.id}>
                      <Trash2 size={17} aria-hidden="true" />
                    </button>
                  {/if}
                </div>
              </li>
            {/each}
          </ul>
        {:else if !reading && !libraryError}
          <p class="muted">Downloaded materials appear in the Materials pane and are available offline.</p>
        {/if}
      </section>
    </div>
  </div>
</div>

<style>
  .browser {
    gap: var(--space-lg);
    padding: clamp(20px, 3vw, 36px);
    width: min(1080px, calc(100vw - 2 * var(--space-lg)));
    max-height: calc(100vh - 2 * var(--space-lg));
    overflow: auto;
  }
  .browser-columns {
    display: grid;
    position: relative;
    grid-template-columns: minmax(0, 11fr) minmax(0, 10fr);
    gap: var(--space-lg);
  }
  section + section {
    border-left: var(--rule-hair) solid var(--color-rule);
    padding-left: var(--space-lg);
  }
  section {
    display: grid;
    align-content: start;
    gap: var(--space-sm);
    min-width: 0;
  }
  .search { position: relative; }
  .search input {
    width: 100%;
    min-height: 42px;
    padding-right: 44px;
  }
  .search button {
    position: absolute;
    top: 50%;
    right: 3px;
    transform: translateY(-50%);
  }
  .search button, .tile-actions button.quiet {
    width: 36px;
    padding: 0;
  }
  .tile-actions {
    display: flex;
    align-items: center;
    gap: var(--space-2xs);
  }
  .tile-actions .remove:hover { color: var(--color-error); }
  ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 132px), 1fr));
    gap: var(--space-md) var(--space-sm);
    max-height: clamp(15rem, 46vh, 34rem);
    overflow: auto;
    padding: 0;
    margin: 0;
    list-style: none;
  }
  .result {
    display: grid;
    grid-template-rows: 84px 1fr auto;
    grid-template-columns: minmax(0, 1fr);
    justify-items: center;
    align-items: center;
    gap: var(--space-sm);
    padding-block: var(--space-sm);
    text-align: center;
    border-radius: var(--radius-card);
  }
  .result:hover, .result:focus-within {
    background: var(--color-paper-2);
  }
  img {
    object-fit: cover;
    border-radius: var(--radius-card);
  }
  .result-label {
    grid-row: 2;
    overflow-wrap: anywhere;
    font-size: var(--text-sm);
    line-height: 1.35;
    padding-inline: var(--space-xs);
  }
  .result button {
    padding-inline: var(--space-sm);
    font-size: var(--text-sm);
  }
  .result > .muted {
    line-height: 36px;
  }
  [role="tooltip"] {
    display: none;
    position: absolute;
    right: 0;
    bottom: 0;
    text-align: left;
    box-shadow: var(--shadow-card);
    pointer-events: none;
    z-index: 1;
    width: min(28rem, 65vw);
    max-height: 36vh;
    overflow: auto;
    overflow-wrap: anywhere;
    padding: var(--space-sm);
    background: var(--color-paper);
    border: var(--rule-hair) solid var(--color-rule);
    border-radius: var(--radius-card);
    font-size: var(--text-xs);
  }
  .attribution:hover [role="tooltip"], .attribution:focus-within [role="tooltip"] { display: block; }
  h3, p {
    margin: 0;
  }
  .muted {
    color: var(--color-muted);
    font-size: var(--text-xs);
  }
  @media (max-width: 860px) {
    section + section {
      border-left: 0;
      border-top: var(--rule-hair) solid var(--color-rule);
      padding: var(--space-lg) 0 0;
    }
    .browser-columns {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
