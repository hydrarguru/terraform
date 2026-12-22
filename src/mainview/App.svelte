<script lang="ts">
  import { arrowNav } from "./ui/keyboard";
  import { FolderOpen, Map as MapIcon, Plus, Settings, X } from "@lucide/svelte";
  import { onMount, tick } from "svelte";
  import type { EntryType } from "../core/entries/entry";
  import type { EntrySummary } from "../shared/api";
  import { cursorProperties } from "./map/cursors";
  import { accentColor, readAccentHue, saveAccentHue } from "./ui/accent";
  import { api, onBeforeClose, onUpdateReady } from "./state/api";
  import { describeError, runAfterFlush } from "./editor/editing";
  import EntryEditor from "./editor/EntryEditor.svelte";
  import EntryList from "./shell/EntryList.svelte";
  import TypeIcon from "./ui/TypeIcon.svelte";
  import { typeFilterOptions } from "./ui/typeOptions";
  import Select from "./ui/Select.svelte";
  import SidebarToggle from "./shell/SidebarToggle.svelte";
  import WindowControls from "./shell/WindowControls.svelte";
  import { IS_WINDOWS } from "./state/shortcuts";
  import NewEntryDialog from "./dialogs/NewEntryDialog.svelte";
  import SettingsDialog from "./dialogs/SettingsDialog.svelte";
  import Splash from "./shell/Splash.svelte";
  import { shortcut } from "./state/shortcuts";
  import { isSidebarOpen, setSidebarOpen } from "./shell/sidebar";
  import { closeTab, cycleTab, openTab, readOpenTabs, renameTab, saveOpenTabs } from "./shell/tabs";
  import {
    EDITOR_FONT_STACKS,
    readCursorFill,
    readGridSize,
    readShowButtonIcons,
    readCursorMode,
    readReadingFont,
    readTheme,
    readUiFont,
    readWritingFont,
    readZoom,
    resolveTheme,
    saveCursorFill,
    saveGridSize,
    saveShowButtonIcons,
    saveCursorMode,
    saveReadingFont,
    saveTheme,
    saveUiFont,
    saveWritingFont,
    saveZoom,
  } from "./state/preferences";
  import { nextZoom, ZOOM_KEYS } from "./state/zoom";

  type LoadReport = (progress: number, message: string) => void;

  let worldPath = $state<string | null>(null);
  let loaded = $state(false);
  let splashing = $state(true);
  let loadStatus = $state({ progress: 0, message: "Starting up" });
  let entries = $state<EntrySummary[]>([]);
  let tags = $state<{ tag: string; count: number }[]>([]);
  let visibleNames = $state<string[]>([]);
  let query = $state("");
  let type = $state<EntryType | "">("");
  let tag = $state("");
  let selected = $state<string | null>(null);
  let tabs = $state<string[]>([]);
  let tabsWorld = $state<string | null>(null);
  let creating = $state(false);
  let mapOpen = $state(false);
  let openMap = $state<string | null>(null);
  let mapRevision = $state(0);
  let pendingName = $state<string | null>(null);
  let editor = $state<{ flush(): Promise<void> }>();
  let mapCanvas = $state<{ flush(): Promise<void> }>();
  let sidebarOpen = $state(isSidebarOpen(localStorage));
  let accentHue = $state(readAccentHue(localStorage));
  let settingsOpen = $state(false);
  let theme = $state(readTheme(localStorage));
  let zoomLevel = $state(readZoom(localStorage));
  let cursorMode = $state(readCursorMode(localStorage));
  let cursorFill = $state(readCursorFill(localStorage));
  let showButtonIcons = $state(readShowButtonIcons(localStorage));
  let gridSize = $state(readGridSize(localStorage));
  let uiFont = $state(readUiFont(localStorage));
  let writingFont = $state(readWritingFont(localStorage));
  let readingFont = $state(readReadingFont(localStorage));
  const systemDark = window.matchMedia("(prefers-color-scheme: dark)");
  let systemPrefersDark = $state(systemDark.matches);
  systemDark.addEventListener("change", (event) => (systemPrefersDark = event.matches));
  let layerColor = $state<string | null>(null);
  const cursorColor = $derived(
    (mapOpen && layerColor) || accentColor(accentHue, resolveTheme(theme, systemPrefersDark) === "dark"),
  );

  $effect(() => {
    document.documentElement.dataset.theme = resolveTheme(theme, systemPrefersDark);
    saveTheme(localStorage, theme);
  });

  $effect(() => {
    if (cursorMode !== "custom") return;
    const root = document.documentElement;
    const properties = Object.entries(cursorProperties(cursorColor, cursorFill === "filled"));
    root.dataset.customCursor = "";
    for (const [name, value] of properties) root.style.setProperty(name, value);
    return () => delete root.dataset.customCursor;
  });
  $effect(() => saveCursorMode(localStorage, cursorMode));
  $effect(() => saveCursorFill(localStorage, cursorFill));
  $effect(() => saveGridSize(localStorage, gridSize));
  $effect(() => {
    document.documentElement.dataset.buttonIcons = showButtonIcons ? "shown" : "hidden";
    saveShowButtonIcons(localStorage, showButtonIcons);
  });
  $effect(() => {
    document.documentElement.style.setProperty("--font-ui", EDITOR_FONT_STACKS[uiFont]);
    saveUiFont(localStorage, uiFont);
  });
  $effect(() => {
    document.documentElement.style.setProperty("--font-writing", EDITOR_FONT_STACKS[writingFont]);
    saveWritingFont(localStorage, writingFont);
  });
  $effect(() => {
    document.documentElement.style.setProperty("--font-reading", EDITOR_FONT_STACKS[readingFont]);
    saveReadingFont(localStorage, readingFont);
  });

  $effect(() => {
    void api.setZoom({ level: zoomLevel });
    saveZoom(localStorage, zoomLevel);
  });

  $effect(() => {
    document.documentElement.style.setProperty("--accent-hue", String(accentHue));
    saveAccentHue(localStorage, accentHue);
  });

  const toggleSidebar = () => {
    sidebarOpen = !sidebarOpen;
    setSidebarOpen(localStorage, sidebarOpen);
  };

  function toggleMap() {
    mapOpen = !mapOpen;
    if (mapOpen) sidebarOpen = false;
  }

  const worldName = $derived(worldPath?.split(/[\\/]/).filter(Boolean).pop() ?? "");
  const visible = $derived(entries.filter((e) => visibleNames.includes(e.name)));

  async function runSearch() {
    const filter = { type: type || undefined, tag: tag || undefined };
    visibleNames = await api.search({ query, filter });
  }

  async function reload(report: LoadReport = () => {}) {
    report(0.35, "Reading entries");
    entries = await api.list({});
    report(0.6, "Collecting tags");
    tags = await api.tags({});
    report(0.8, "Building the search index");
    await runSearch();
  }

  $effect(() => {
    if (tabsWorld) saveOpenTabs(localStorage, tabsWorld, { tabs, selected, mapOpen });
  });

  async function openWorld(path: string | null, report: LoadReport = () => {}) {
    worldPath = path;
    tabsWorld = null;
    selected = null;
    tabs = [];
    mapOpen = false;
    openMap = null;
    if (!path) return;
    await reload(report);
    report(0.95, "Restoring open tabs");
    ({ tabs, selected, mapOpen } = readOpenTabs(localStorage, path, entries.map((e) => e.name)));
    if (mapOpen) sidebarOpen = false;
    tabsWorld = path;
  }

  const afterSave = (action: () => void | Promise<void>) =>
    runAfterFlush(() => editor?.flush() ?? Promise.resolve(), action);

  onBeforeClose(() => afterSave(() => {}));

  let readyVersion = $state<string | null>(null);
  let updateBannerDismissed = $state(false);
  onUpdateReady((version) => (readyVersion = version));

  function show(name: string | null) {
    if (name) mapOpen = false;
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

  async function switchMap(name: string | null) {
    await mapCanvas?.flush();
    openMap = name;
    await tick();
  }

  async function leaveInterior(name: string) {
    if (openMap === name) await switchMap(null);
  }

  async function renameEntry(oldName: string, newName: string): Promise<string | null> {
    if (!(await afterSave(() => {}))) return "Save the open entry first (see the error above it).";
    await leaveInterior(oldName);
    await mapCanvas?.flush();
    const result = await api.rename({ oldName, newName });
    if ("error" in result) return describeError(result.error);
    await reload();
    mapRevision++;
    tabs = renameTab(tabs, oldName, newName);
    if (selected === oldName) selected = newName;
    return null;
  }

  async function deleteEntry(name: string) {
    if (!(await afterSave(() => {}))) return;
    await leaveInterior(name);
    await api.remove({ name });
    ({ tabs, selected } = closeTab(tabs, name, selected));
    await reload();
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

  async function createLinkedEntry(name: string, newType: EntryType): Promise<string | null> {
    const result = await api.create({ name, type: newType });
    if ("error" in result) return describeError(result.error);
    await reload();
    return null;
  }

  onMount(() => {
    const onKeydown = (event: KeyboardEvent) => {
      const modifier = event.metaKey || event.ctrlKey;
      if (modifier && event.key in ZOOM_KEYS) {
        event.preventDefault();
        zoomLevel = nextZoom(zoomLevel, ZOOM_KEYS[event.key]);
        return;
      }
      if (event.repeat) return;
      if (modifier && event.key === ",") {
        event.preventDefault();
        settingsOpen = true;
      } else if (modifier && !event.shiftKey && event.key.toLowerCase() === "b") {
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
      try {
        const report: LoadReport = (progress, message) => (loadStatus = { progress, message });
        report(0.1, "Finding your world");
        await openWorld(await api.currentWorld({}), report);
        report(1, "Ready");
      } finally {
        loaded = true;
      }
    })();
    return () => window.removeEventListener("keydown", onKeydown);
  });

  $effect(() => {
    if (worldPath) runSearch();
  });
</script>

{#if splashing}
  <Splash ready={loaded} {...loadStatus} onDone={() => (splashing = false)} />
{/if}
{#if !loaded}
  <main class="center"></main>
{:else if !worldPath}
  <main class="center">
    <h1>Terraform</h1>
    <p>Choose a folder for your world. Each entry is saved there as a Markdown file.</p>
    <button class="primary" onclick={chooseWorld}>Choose world folder</button>
  </main>
{:else}
  <main class="layout" class:closed={!sidebarOpen} class:overlay={mapOpen}>
    <div class="titlebar electrobun-webkit-app-region-drag">
      {#if IS_WINDOWS}<WindowControls />{/if}
    </div>
    <aside class="sidebar" aria-label="Entries" inert={!sidebarOpen}>
      <div class="sidebar-head">
        <p class="world" title={worldPath}>{worldName}</p>
        <button class="primary" onclick={() => (creating = true)}><Plus class="button-icon" size={16} aria-hidden="true" />New entry</button>
      </div>
      <input type="search" placeholder="Search entries" aria-label="Search entries" bind:value={query} />
      <div class="chips" role="group" aria-label="Filters">
        <Select class={type !== "" ? "chosen" : ""} bind:value={type} label="Type filter" options={typeFilterOptions}>
          {#snippet icon(value)}<TypeIcon type={value} size={14} />{/snippet}
        </Select>
        {#if tags.length > 0}
          <Select
            class={tag !== "" ? "chosen" : ""}
            bind:value={tag}
            label="Tag filter"
            options={[
              { value: "", label: "any tag" },
              ...tags.map((t) => ({ value: t.tag, label: `${t.tag} (${t.count})` })),
            ]}
          />
        {/if}
      </div>
      <EntryList
        entries={visible}
        {selected}
        onSelect={navigate}
        onNew={() => (creating = true)}
        onRename={renameEntry}
        onDelete={deleteEntry}
      />
      <div class="sidebar-foot">
        <button class="settings-button" onclick={chooseWorld} aria-label="Choose another world folder" title="Choose another world folder ({worldPath})">
          <FolderOpen size={16} aria-hidden="true" />
        </button>
        <button class="settings-button" class:active={mapOpen} onclick={() => afterSave(toggleMap)} aria-label="Map" aria-pressed={mapOpen} title="Map">
          <MapIcon size={16} aria-hidden="true" />
        </button>
        <button class="settings-button" onclick={() => (settingsOpen = true)} aria-label="Settings" title="Settings ({shortcut(['Mod', ','])})">
          <Settings size={16} aria-hidden="true" />
        </button>
      </div>
    </aside>
    {#if mapOpen && sidebarOpen}
      <div class="sidebar-backdrop" role="presentation" onclick={toggleSidebar}></div>
    {/if}
    <section class="content">
      {#snippet mapLoading(failed = false)}
        <div class="entry-bar">
          <SidebarToggle open={sidebarOpen} onToggle={toggleSidebar} />
        </div>
        {#if failed}
          <p class="hint" role="alert">The map could not load.</p>
        {:else}
          <p class="hint" role="status">Loading map…</p>
        {/if}
      {/snippet}
      {#if mapOpen}
        {#key `${openMap}:${mapRevision}`}
          {#if openMap}
            {#await import("./map/InteriorView.svelte")}
              {@render mapLoading()}
            {:then { default: InteriorView }}
              <InteriorView
                {sidebarOpen}
                onToggleSidebar={toggleSidebar}
                {cursorMode}
                {cursorFill}
                {cursorColor}
                onLayerColor={(color) => (layerColor = color)}
                {gridSize}
                onGridSizeChange={(size) => (gridSize = size)}
                {entries}
                onOpenEntry={(name) => afterSave(() => show(name))}
                onCreateEntry={createLinkedEntry}
                onDeleteEntry={deleteEntry}
                mapName={openMap}
                onOpenMap={(name) => afterSave(() => switchMap(name))}
                onBackToWorld={() => afterSave(() => switchMap(null))}
                bind:this={mapCanvas}
              />
            {:catch}
              {@render mapLoading(true)}
            {/await}
          {:else}
            {#await import("./map/MapCanvas.svelte")}
              {@render mapLoading()}
            {:then { default: MapCanvas }}
              <MapCanvas
                {sidebarOpen}
                onToggleSidebar={toggleSidebar}
                {cursorMode}
                {cursorFill}
                {cursorColor}
                onLayerColor={(color) => (layerColor = color)}
                {gridSize}
                onGridSizeChange={(size) => (gridSize = size)}
                {entries}
                onOpenEntry={(name) => afterSave(() => show(name))}
                onCreateEntry={createLinkedEntry}
                onDeleteEntry={deleteEntry}
                mapName={null}
                onOpenMap={(name) => afterSave(() => switchMap(name))}
                bind:this={mapCanvas}
              />
            {:catch}
              {@render mapLoading(true)}
            {/await}
          {/if}
        {/key}
      {:else}
      {#if tabs.length > 0}
        <div class="tabs" role="tablist" aria-label="Open entries" use:arrowNav={{ selector: 'button[role="tab"]', orientation: "horizontal" }}>
          {#each tabs as tab (tab)}
            <div class="tab" class:active={tab === selected} role="presentation">
              <button
                role="tab"
                aria-selected={tab === selected}
                title="{tab} ({shortcut(['Ctrl', 'Tab'])} to switch)"
                onclick={() => navigate(tab)}
              >
                <span class="name">{tab}</span>
              </button>
              <button class="tab-close" aria-label="Close {tab}" title="Close ({shortcut(['Mod', 'W'])})" onclick={() => close(tab)}>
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
            known={tags.map((t) => t.tag)}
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
          />
        {/key}
      {:else}
        <div class="entry-bar">
          <SidebarToggle open={sidebarOpen} onToggle={toggleSidebar} />
        </div>
        <p class="hint">Select an entry or create a new one.</p>
      {/if}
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
{#if settingsOpen}
  <SettingsDialog
    bind:accentHue
    bind:theme
    bind:zoomLevel
    bind:cursorMode
    bind:cursorFill
    bind:gridSize
    bind:showButtonIcons
    bind:uiFont
    bind:writingFont
    bind:readingFont
    {worldPath}
    {readyVersion}
    onChangeWorld={chooseWorld}
    onClose={() => (settingsOpen = false)}
  />
{/if}
{#if readyVersion && !updateBannerDismissed}
  <div class="update-banner" role="status">
    <span>Terraform {readyVersion} is ready.</span>
    <button class="primary" onclick={() => api.applyUpdate({})}>Restart to update</button>
    <button aria-label="Dismiss" onclick={() => (updateBannerDismissed = true)}>
      <X size={14} aria-hidden="true" />
    </button>
  </div>
{/if}
