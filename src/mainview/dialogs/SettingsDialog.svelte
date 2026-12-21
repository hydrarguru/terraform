<script lang="ts">
  import DialogHeader from "./DialogHeader.svelte";
  import { cubicOut } from "svelte/easing";
  import { fade, fly } from "svelte/transition";
  import { modal } from "../ui/keyboard";
  import { Minus, Plus } from "@lucide/svelte";
  import { api } from "../state/api";
  import { ACCENTS } from "../ui/accent";
  import {
    EDITOR_FONT_STACKS,
    EDITOR_FONTS,
    readEntryMode,
    saveEntryMode,
    type CursorFill,
    type CursorMode,
    type EditorFont,
    type EntryMode,
    type GridSize,
    GRID_SIZES,
    type Theme,
  } from "../state/preferences";
  import Select from "../ui/Select.svelte";
  import { shortcut } from "../state/shortcuts";
  import { nextZoom } from "../state/zoom";
  import { settingsCursor } from "../map/cursors";

  let {
    accentHue = $bindable(),
    theme = $bindable(),
    zoomLevel = $bindable(),
    cursorMode = $bindable(),
    cursorFill = $bindable(),
    cursorColor,
    gridSize = $bindable(),
    showButtonIcons = $bindable(),
    uiFont = $bindable(),
    writingFont = $bindable(),
    readingFont = $bindable(),
    worldPath,
    readyVersion,
    onChangeWorld,
    onClose,
  }: {
    accentHue: number;
    theme: Theme;
    zoomLevel: number;
    cursorMode: CursorMode;
    cursorFill: CursorFill;
    cursorColor: string;
    gridSize: GridSize;
    showButtonIcons: boolean;
    uiFont: EditorFont;
    writingFont: EditorFont;
    readingFont: EditorFont;
    worldPath: string | null;
    readyVersion: string | null;
    onChangeWorld: () => void;
    onClose: () => void;
  } = $props();

  let appInfo = $state<{ version: string; updatesEnabled: boolean } | null>(null);
  api.appVersion({}).then((info) => (appInfo = info));

  let updateState = $state<"idle" | "checking" | "downloading" | "current" | "ready" | "failed">("idle");
  let updateError = $state("");
  $effect(() => {
    if (readyVersion) updateState = "ready";
  });

  function failUpdate(error: string) {
    updateError = error;
    updateState = "failed";
  }

  async function checkForUpdates() {
    updateState = "checking";
    const found = await api.checkForUpdate({});
    if ("error" in found) return failUpdate(found.error);
    if (!found.available) return void (updateState = "current");
    updateState = "downloading";
    const downloaded = await api.downloadUpdate({});
    if ("error" in downloaded) return failUpdate(downloaded.error);
    updateState = "ready";
  }

  const UPDATE_STATUS: Record<typeof updateState, string> = {
    idle: "",
    checking: "Checking…",
    downloading: "Downloading…",
    current: "Up to date",
    ready: "",
    failed: "",
  };

  let entryMode = $state(readEntryMode(localStorage));
  $effect(() => saveEntryMode(localStorage, entryMode));

  const THEME_LABELS: Record<Theme, string> = { system: "System", light: "Light", dark: "Dark" };
  const CURSOR_LABELS: Record<CursorMode, string> = { custom: "Custom", native: "Native" };
  const FILL_LABELS: Record<CursorFill, string> = { outline: "Outline", filled: "Filled" };
  const gridLabel = (size: GridSize) => (size === "off" ? "Off" : size);
  const FONT_LABELS: Record<EditorFont, string> = {
    epilogue: "Epilogue",
    inter: "Inter",
    literata: "Literata",
    newsreader: "Newsreader",
    "jetbrains-mono": "JetBrains Mono",
  };
  const fontStyle = (font: EditorFont) => `font-family: ${EDITOR_FONT_STACKS[font]}`;
  const FONT_OPTIONS = EDITOR_FONTS.map((value) => ({ value, label: FONT_LABELS[value] }));
  const MODE_LABELS: Record<EntryMode, string> = { preview: "Read", write: "Write", split: "Split" };
  const dialogCursor = $derived(settingsCursor(cursorMode, cursorFill, cursorColor));
  const SHORTCUTS: [string, string[]][] = [
    ["Open settings", ["Mod", ","]],
    ["Toggle sidebar", ["Mod", "B"]],
    ["Toggle links and prompts", ["Mod", "Shift", "B"]],
    ["Switch Read/Write", ["Mod", "E"]],
    ["Close entry tab", ["Mod", "W"]],
    ["Next tab", ["Ctrl", "Tab"]],
    ["Previous tab", ["Ctrl", "Shift", "Tab"]],
    ["Zoom in", ["Mod", "="]],
    ["Zoom out", ["Mod", "−"]],
    ["Reset zoom", ["Mod", "0"]],
  ];
</script>

<svelte:window onkeydown={(event) => event.key === "Escape" && onClose()} />

<div class="backdrop" class:settings-custom-cursor={dialogCursor !== undefined} style:cursor={dialogCursor} role="presentation" transition:fade|global={{ duration: 150 }} onclick={(event) => event.target === event.currentTarget && onClose()}>
  <div class="dialog settings" role="dialog" transition:fly|global={{ y: 12, duration: 200, easing: cubicOut }} aria-modal="true" aria-labelledby="settings-title" use:modal>
    <DialogHeader id="settings-title" title="Settings" onClose={onClose} />

    <section aria-labelledby="appearance-title">
      <h3 id="appearance-title">Appearance</h3>
      <div class="setting">
        <span id="theme-label">Theme</span>
        <div class="segmented" role="group" aria-labelledby="theme-label">
          {#each Object.entries(THEME_LABELS) as [value, label] (value)}
            <button aria-pressed={theme === value} onclick={() => (theme = value as Theme)}>{label}</button>
          {/each}
        </div>
      </div>
      <div class="setting">
        <span id="button-icons-label">Button icons</span>
        <div class="segmented" role="group" aria-labelledby="button-icons-label">
          <button aria-pressed={showButtonIcons} onclick={() => (showButtonIcons = true)}>Show</button>
          <button aria-pressed={!showButtonIcons} onclick={() => (showButtonIcons = false)}>Hide</button>
        </div>
      </div>
      <div class="setting">
        <span>Interface font</span>
        <Select options={FONT_OPTIONS} bind:value={uiFont} label="Interface font" optionStyle={fontStyle} />
      </div>
      <div class="setting">
        <span id="accent-label">Accent colour</span>
        <div class="accents" role="radiogroup" aria-labelledby="accent-label">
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
      </div>
      <div class="setting">
        <span id="zoom-label">Zoom</span>
        <div class="segmented" role="group" aria-labelledby="zoom-label">
          <button aria-label="Zoom out" onclick={() => (zoomLevel = nextZoom(zoomLevel, -1))}>
            <Minus size={14} aria-hidden="true" />
          </button>
          <button class="zoom-level" title="Reset to 100%" onclick={() => (zoomLevel = nextZoom(zoomLevel, 0))}>
            {Math.round(zoomLevel * 100)}%
          </button>
          <button aria-label="Zoom in" onclick={() => (zoomLevel = nextZoom(zoomLevel, 1))}>
            <Plus size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>

    <section aria-labelledby="editing-title">
      <h3 id="editing-title">Editing</h3>
      <div class="setting">
        <div>
          <span id="mode-label">Open entries in</span>
          <p class="note">Empty entries always open in Write.</p>
        </div>
        <div class="segmented" role="group" aria-labelledby="mode-label">
          {#each Object.entries(MODE_LABELS) as [value, label] (value)}
            <button aria-pressed={entryMode === value} onclick={() => (entryMode = value as EntryMode)}>{label}</button>
          {/each}
        </div>
      </div>
      <div class="setting">
        <span>Writing font</span>
        <Select options={FONT_OPTIONS} bind:value={writingFont} label="Writing font" optionStyle={fontStyle} />
      </div>
      <div class="setting">
        <span>Reading font</span>
        <Select options={FONT_OPTIONS} bind:value={readingFont} label="Reading font" optionStyle={fontStyle} />
      </div>
    </section>

    <section aria-labelledby="map-title">
      <h3 id="map-title">Map</h3>
      <div class="setting">
        <div>
          <span id="cursor-label">Cursor</span>
          <p class="note">Custom cursors follow the active tool and layer colour.</p>
        </div>
        <div class="segmented" role="group" aria-labelledby="cursor-label">
          {#each Object.entries(CURSOR_LABELS) as [value, label] (value)}
            <button aria-pressed={cursorMode === value} onclick={() => (cursorMode = value as CursorMode)}>{label}</button>
          {/each}
        </div>
      </div>
      <div class="setting">
        <span id="cursor-fill-label">Cursor style</span>
        <div class="segmented" role="group" aria-labelledby="cursor-fill-label">
          {#each Object.entries(FILL_LABELS) as [value, label] (value)}
            <button aria-pressed={cursorFill === value} disabled={cursorMode === "native"} onclick={() => (cursorFill = value as CursorFill)}>{label}</button>
          {/each}
        </div>
      </div>
      <div class="setting">
        <div>
          <span id="grid-label">Grid</span>
          <p class="note">Helper lines every N map px. Hidden when zoomed out too far.</p>
        </div>
        <div class="segmented" role="group" aria-labelledby="grid-label">
          {#each GRID_SIZES as size (size)}
            <button aria-pressed={gridSize === size} onclick={() => (gridSize = size)}>{gridLabel(size)}</button>
          {/each}
        </div>
      </div>
    </section>

    <section aria-labelledby="world-title">
      <h3 id="world-title">World</h3>
      <div class="setting">
        <span class="path" title={worldPath}>{worldPath}</span>
        <button onclick={onChangeWorld}>Change…</button>
      </div>
    </section>

    <section aria-labelledby="updates-title">
      <h3 id="updates-title">Updates</h3>
      <div class="setting">
        <span>Version {appInfo?.version ?? ""}</span>
        {#if updateState === "ready"}
          <button class="primary" onclick={() => api.applyUpdate({})}>Restart to update</button>
        {:else}
          <button
            disabled={!appInfo?.updatesEnabled || updateState === "checking" || updateState === "downloading"}
            onclick={checkForUpdates}
          >
            {appInfo && !appInfo.updatesEnabled ? "Updates are off in dev builds" : "Check for updates"}
          </button>
        {/if}
      </div>
      <p class="note" aria-live="polite">
        {updateState === "failed" ? `Couldn't check: ${updateError}` : UPDATE_STATUS[updateState]}
      </p>
    </section>

    <section aria-labelledby="shortcuts-title">
      <h3 id="shortcuts-title">Keyboard shortcuts</h3>
      <dl class="shortcuts">
        {#each SHORTCUTS as [action, keys] (action)}
          <div>
            <dt>{action}</dt>
            <dd><kbd>{shortcut(keys)}</kbd></dd>
          </div>
        {/each}
      </dl>
    </section>

  </div>
</div>

<style>
  :global(.settings-custom-cursor button) { cursor: inherit; }
</style>
