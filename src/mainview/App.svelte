<script lang="ts">
  import { Layers, Plus, X } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { ENTRY_TYPES, type EntryType } from "../core/entry";
  import type { EntrySummary } from "../shared/api";
  import { ACCENTS, readAccentHue, saveAccentHue } from "./accent";
  import { api } from "./api";
  import { describeError, runAfterFlush } from "./editing";
  import EntryEditor from "./EntryEditor.svelte";
  import EntryList from "./EntryList.svelte";
  import { TYPE_ICONS } from "./icons";
  import SidebarToggle from "./SidebarToggle.svelte";
  import NewEntryDialog from "./NewEntryDialog.svelte";
  import { isSidebarOpen, setSidebarOpen } from "./sidebar";
  import { closeTab, cycleTab, openTab, renameTab } from "./tabs";

  let worldPath = $state<string | null>(null);
  let loaded = $state(false);
  let entries = $state<EntrySummary[]>([]);
  let tags = $state<{ tag: string; count: number }[]>([]);
  let visibleNames = $state<string[]>([]);
  let query = $state("");
  let type = $state<EntryType | "">("");
  let tag = $state("");
  let selected = $state<string | null>(null);
  let tabs = $state<string[]>([]);
  let creating = $state(false);
  let pendingName = $state<string | null>(null);
  let editor = $state<{ flush(): Promise<void> }>();
  let sidebarOpen = $state(isSidebarOpen(localStorage));
  let accentHue = $state(readAccentHue(localStorage));

  $effect(() => {
    document.documentElement.style.setProperty("--accent-hue", String(accentHue));
    saveAccentHue(localStorage, accentHue);
  });

  const toggleSidebar = () => {
    sidebarOpen = !sidebarOpen;
    setSidebarOpen(localStorage, sidebarOpen);
  };

  const worldName = $derived(worldPath?.split(/[\\/]/).filter(Boolean).pop() ?? "");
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
    tabs = [];
    if (path) await reload();
  }

  const afterSave = (action: () => void | Promise<void>) =>
    runAfterFlush(() => editor?.flush() ?? Promise.resolve(), action);

  function show(name: string | null) {
    if (name) tabs = openTab(tabs, name);
    selected = name;
  }

  const navigate = (name: string | null) => afterSave(() => show(name));

  function close(name: string) {
    const next = closeTab(tabs, name, selected);
    if (name !== selected) tabs = next.tabs;
    else
      void afterSave(() => {
        tabs = next.tabs;
        selected = next.selected;
      });
  }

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
    pendingName = null;
    await reload();
    show(result.name);
    return null;
  }

  onMount(() => {
    const onKeydown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if ((event.metaKey || event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === "b") {
        event.preventDefault();
        toggleSidebar();
      } else if (event.ctrlKey && event.key === "Tab") {
        event.preventDefault();
        const next = cycleTab(tabs, selected, event.shiftKey ? -1 : 1);
        if (next !== selected) void navigate(next);
      } else if ((event.metaKey || event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === "w" && selected) {
        event.preventDefault();
        close(selected);
      }
    };
    window.addEventListener("keydown", onKeydown);
    void (async () => {
      await openWorld(await api.currentWorld({}));
      loaded = true;
    })();
    return () => window.removeEventListener("keydown", onKeydown);
  });

  $effect(() => {
    if (worldPath) runSearch();
  });
</script>

{#if !loaded}
  <main class="center"></main>
{:else if !worldPath}
  <main class="center">
    <h1>Terraform</h1>
    <p>Choose a folder for your world. Each entry is saved there as a Markdown file.</p>
    <button class="primary" onclick={chooseWorld}>Choose world folder</button>
  </main>
{:else}
  <main class="layout" class:closed={!sidebarOpen}>
    <div class="titlebar electrobun-webkit-app-region-drag"></div>
    {#if sidebarOpen}
      <aside class="sidebar" aria-label="Entries">
        <div class="sidebar-head">
          <p class="world" title={worldPath}>{worldName}</p>
          <button class="primary" onclick={() => (creating = true)}><Plus size={16} aria-hidden="true" />New entry</button>
        </div>
        <input type="search" placeholder="Search entries" aria-label="Search entries" bind:value={query} />
        <div class="chips" role="group" aria-label="Filter by type">
          <button aria-pressed={type === ""} onclick={() => (type = "")} aria-label="All types" title="All types">
            <Layers size={14} aria-hidden="true" />
          </button>
          {#each ENTRY_TYPES as option (option)}
            {@const Icon = TYPE_ICONS[option]}
            <button aria-pressed={type === option} onclick={() => (type = option)} aria-label={option} title={option}>
              <Icon size={14} aria-hidden="true" />
            </button>
          {/each}
          {#if tags.length > 0}
            <select class:chosen={tag !== ""} bind:value={tag} aria-label="Tag filter">
              <option value="">any tag</option>
              {#each tags as t (t.tag)}
                <option value={t.tag}>{t.tag} ({t.count})</option>
              {/each}
            </select>
          {/if}
        </div>
        <EntryList
          entries={visible}
          {selected}
          onSelect={navigate}
          onNew={() => (creating = true)}
        />
        <div class="accents" role="radiogroup" aria-label="Accent colour">
          {#each ACCENTS as accent (accent.hue)}
            <button
              role="radio"
              aria-checked={accentHue === accent.hue}
              aria-label={accent.name}
              title={accent.name}
              style:--swatch-hue={accent.hue}
              onclick={() => (accentHue = accent.hue)}
            ></button>
          {/each}
        </div>
        <button class="world-path" onclick={chooseWorld} title="Choose another world folder">{worldPath}</button>
      </aside>
    {/if}
    <section class="content">
      {#if tabs.length > 0}
        <div class="tabs" role="tablist" aria-label="Open entries">
          {#each tabs as tab (tab)}
            {@const entryType = entries.find((e) => e.name === tab)?.type}
            {@const Icon = entryType && TYPE_ICONS[entryType]}
            <div class="tab" class:active={tab === selected} role="presentation">
              <button
                role="tab"
                aria-selected={tab === selected}
                title="{tab} (Ctrl+Tab to switch)"
                onclick={() => navigate(tab)}
              >
                {#if Icon}<Icon size={14} aria-hidden="true" />{/if}
                <span class="name">{tab}</span>
              </button>
              <button class="tab-close" aria-label="Close {tab}" title="Close (Cmd/Ctrl+W)" onclick={() => close(tab)}>
                <X size={14} aria-hidden="true" />
              </button>
            </div>
          {/each}
        </div>
      {/if}
      {#if selected}
        {#key selected}
          <EntryEditor
            bind:this={editor}
            {sidebarOpen}
            onToggleSidebar={toggleSidebar}
            name={selected}
            names={entries.map((e) => e.name)}
            onNavigate={navigate}
            onChanged={reload}
            onCreateRequested={(requested) => {
              pendingName = requested;
              creating = true;
            }}
            onRenamed={async (newName) => {
              await reload();
              tabs = renameTab(tabs, selected!, newName);
              selected = newName;
            }}
            onDeleted={async () => {
              ({ tabs, selected } = closeTab(tabs, selected!, selected));
              await reload();
            }}
          />
        {/key}
      {:else}
        <div class="entry-bar">
          <SidebarToggle open={sidebarOpen} onToggle={toggleSidebar} />
        </div>
        <p class="hint">Select an entry or create a new one.</p>
      {/if}
    </section>
  </main>
  {#if creating}
    <NewEntryDialog
      initialName={pendingName ?? undefined}
      onCreate={create}
      onCancel={() => {
        pendingName = null;
        creating = false;
      }}
    />
  {/if}
{/if}
