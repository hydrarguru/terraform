<script lang="ts">
  import { onMount } from "svelte";
  import { ENTRY_TYPES, type EntryType } from "../core/entry";
  import type { EntrySummary } from "../shared/api";
  import { api } from "./api";
  import { describeError, runAfterFlush } from "./editing";
  import EntryEditor from "./EntryEditor.svelte";
  import EntryList from "./EntryList.svelte";
  import NewEntryDialog from "./NewEntryDialog.svelte";

  let worldPath = $state<string | null>(null);
  let loaded = $state(false);
  let entries = $state<EntrySummary[]>([]);
  let tags = $state<{ tag: string; count: number }[]>([]);
  let visibleNames = $state<string[]>([]);
  let query = $state("");
  let type = $state<EntryType | "">("");
  let tag = $state("");
  let selected = $state<string | null>(null);
  let creating = $state(false);
  let editor = $state<{ flush(): Promise<void> }>();

  const visible = $derived(entries.filter((e) => visibleNames.includes(e.name)));

  async function runSearch() {
    const filter = { type: type || undefined, tag: tag || undefined };
    visibleNames = await api.search({ query, filter });
  }

  async function reload() {
    entries = await api.list({});
    tags = await api.tags({});
    await runSearch();
  }

  async function openWorld(path: string | null) {
    worldPath = path;
    selected = null;
    if (path) await reload();
  }

  const afterSave = (action: () => void | Promise<void>) =>
    runAfterFlush(() => editor?.flush() ?? Promise.resolve(), action);

  const navigate = (name: string | null) => afterSave(() => void (selected = name));

  async function chooseWorld() {
    await afterSave(async () => {
      const path = await api.pickWorld({});
      if (path) await openWorld(path);
    });
  }

  async function create(name: string, newType: EntryType): Promise<string | null> {
    if (!(await afterSave(() => {}))) return "Save the open entry first (see the error above it).";
    const result = await api.create({ name, type: newType });
    if ("error" in result) return describeError(result.error);
    creating = false;
    await reload();
    selected = result.name;
    return null;
  }

  onMount(async () => {
    await openWorld(await api.currentWorld({}));
    loaded = true;
  });

  $effect(() => {
    if (worldPath) runSearch();
  });
</script>

{#if !loaded}
  <main class="center"></main>
{:else if !worldPath}
  <main class="center">
    <h1>Terra Editor</h1>
    <p>Choose a folder for your world. Each entry is saved there as a Markdown file.</p>
    <button class="primary" onclick={chooseWorld}>Choose world folder</button>
  </main>
{:else}
  <main class="layout">
    <aside class="sidebar">
      <div class="toolbar">
        <input type="search" placeholder="Search" bind:value={query} />
        <button class="primary" onclick={() => (creating = true)}>New</button>
      </div>
      <div class="filters">
        <select bind:value={type} aria-label="Type filter">
          <option value="">All types</option>
          {#each ENTRY_TYPES as option (option)}
            <option value={option}>{option}</option>
          {/each}
        </select>
        <select bind:value={tag} aria-label="Tag filter">
          <option value="">All tags</option>
          {#each tags as t (t.tag)}
            <option value={t.tag}>{t.tag} ({t.count})</option>
          {/each}
        </select>
      </div>
      <EntryList
        entries={visible}
        {selected}
        onSelect={navigate}
        onNew={() => (creating = true)}
      />
      <button class="link" onclick={chooseWorld}>{worldPath}</button>
    </aside>
    <section class="content">
      {#if selected}
        {#key selected}
          <EntryEditor
            bind:this={editor}
            name={selected}
            names={entries.map((e) => e.name)}
            onNavigate={navigate}
            onChanged={reload}
            onRenamed={async (newName) => {
              await reload();
              selected = newName;
            }}
            onDeleted={async () => {
              selected = null;
              await reload();
            }}
          />
        {/key}
      {:else}
        <p class="hint">Select an entry or create a new one.</p>
      {/if}
    </section>
  </main>
  {#if creating}
    <NewEntryDialog onCreate={create} onCancel={() => (creating = false)} />
  {/if}
{/if}
