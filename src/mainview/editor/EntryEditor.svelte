<script lang="ts">
  import { fade, slide } from "svelte/transition";
  import {
    BookOpen,
    Bold,
    Brackets,
    Columns2,
    Code,
    Heading1,
    Heading2,
    Heading3,
    Italic,
    Link,
    List,
    ListOrdered,
    Map as MapIcon,
    PenLine,
    Quote,
    Redo2,
    Strikethrough,
    Tag,
    Undo2,
  } from "@lucide/svelte";
  import { onDestroy, onMount, tick, type Component } from "svelte";
  import type { Entry } from "../../core/entries/entry";
  import { makeResolver } from "../../core/entries/index";
  import { api } from "../state/api";
  import { canHaveInterior } from "../../core/map/markerTypes";
  import { previewSvg } from "../../core/map/preview";
  import { caretPoint } from "./caret";
  import SidebarToggle from "../shell/SidebarToggle.svelte";
  import TagInput from "./TagInput.svelte";
  import { createAutosave, describeError, linkAction } from "./editing";
  import {
    continueList,
    indentList,
    indentText,
    linePrefix,
    link,
    toggleList,
    wrap,
    type Edit,
  } from "./formatting";
  import TypeIcon from "../ui/TypeIcon.svelte";
  import { imageFileName, insertImageMarkdown, isImageFile, safeImageName } from "./images";
  import LinkSuggestions from "./LinkSuggestions.svelte";
  import { renderMarkdown } from "./markdown";
  import { readEntryMode } from "../state/preferences";
  import { shortcut } from "../state/shortcuts";
  import { countText } from "./textStats";
  import { activeLinkQuery, applySuggestion, suggestNames } from "./wikilinks";

  const SUGGESTION_ROW_HEIGHT = 30;
  const COLUMN_WIDTH_KEY = "terra.editor.column";
  const SPLIT_RATIO_KEY = "terra.editor.split-ratio";
  const MIN_SPLIT_RATIO = 0.2;
  const MODES = ["preview", "write", "split"];
  const PANE_EDGE_PX = 12;
  const MIN_COLUMN = 512;
  const MAX_COLUMN = 1600;

  let {
    name,
    names,
    known,
    onNavigate,
    onChanged,
    onRenamed,
    onCreateRequested,
    sidebarOpen,
    onToggleSidebar,
  }: {
    name: string;
    names: string[];
    known: string[];
    onNavigate: (target: string) => void;
    onChanged: () => void;
    onRenamed: (newName: string) => void;
    onCreateRequested: (name: string) => void;
    sidebarOpen: boolean;
    onToggleSidebar: () => void;
  } = $props();

  let entry = $state<Entry | null>(null);
  let renaming = $state(false);
  let newName = $state("");
  let message = $state<string | null>(null);
  let saveError = $state<string | null>(null);
  let saving = $state(false);
  let lastSaved = $state<Date | null>(null);
  let columnWidth = $state<number | null>(Number(localStorage.getItem(COLUMN_WIDTH_KEY)) || null);
  let draggingColumn = $state(false);
  const clampRatio = (ratio: number) => Math.min(1 - MIN_SPLIT_RATIO, Math.max(MIN_SPLIT_RATIO, ratio));
  let splitRatio = $state(clampRatio(Number(localStorage.getItem(SPLIT_RATIO_KEY)) || 0.5));
  let overSplitEdge = $state(false);
  let overPaneEdge = $state(false);
  let choices = $state<string[]>([]);
  let textarea = $state<HTMLTextAreaElement>();
  let pane = $state<HTMLElement>();
  let dropdown = $state({ left: 0, top: 0 });
  let preview = $state<HTMLElement>();
  let mode = $state<"write" | "preview" | "split">("preview");
  let interiorSvg = $state<string | null>(null);
  let interiorOpen = $state(false);
  let caret = 0;
  let suggestions = $state<string[]>([]);
  let suggestionIndex = $state(0);
  let linkStart = $state(0);
  const imageCache = new Map<string, string>();

  const describeFailure = (error: unknown) =>
    `Couldn't save your changes: ${error instanceof Error ? error.message : String(error)}`;

  const autosave = createAutosave(
    async (value: Entry) => {
      await api.save({ entry: value });
      saveError = null;
      saving = false;
      lastSaved = new Date();
      onChanged();
    },
    500,
    (error) => (saveError = describeFailure(error)),
  );

  export async function flush() {
    try {
      await autosave.flush();
    } catch (error) {
      saveError = describeFailure(error);
      throw error;
    }
  }

  async function flushed(): Promise<boolean> {
    try {
      await flush();
      return true;
    } catch {
      return false;
    }
  }


  const stats = $derived(countText(entry?.body ?? ""));
  const savedAt = $derived(lastSaved?.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));

  function isOnPaneEdge(event: PointerEvent) {
    const box = pane!.getBoundingClientRect();
    return event.clientX < box.left + PANE_EDGE_PX || event.clientX > box.right - PANE_EDGE_PX;
  }

  function isOnSplitEdge(event: PointerEvent) {
    if (!textarea || !preview) return false;
    return (
      event.clientX > textarea.getBoundingClientRect().right - PANE_EDGE_PX &&
      event.clientX < preview.getBoundingClientRect().left
    );
  }

  function hoverPane(event: PointerEvent) {
    if (draggingColumn) return;
    overSplitEdge = mode === "split" && isOnSplitEdge(event);
    overPaneEdge = mode === "split" ? overSplitEdge : isOnPaneEdge(event);
  }

  function dragPane(event: PointerEvent) {
    if (mode === "split") return isOnSplitEdge(event) ? dragSplit(event) : undefined;
    if (!isOnPaneEdge(event)) return;
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = columnWidth ?? pane!.parentElement!.clientWidth;
    const grabbedRight = event.clientX > pane!.getBoundingClientRect().left + PANE_EDGE_PX;
    pane!.setPointerCapture(event.pointerId);
    draggingColumn = true;
    const move = (e: PointerEvent) => {
      const delta = grabbedRight ? e.clientX - startX : startX - e.clientX;
      columnWidth = Math.round(Math.min(MAX_COLUMN, Math.max(MIN_COLUMN, startWidth + 2 * delta)));
    };
    const stop = () => {
      draggingColumn = false;
      pane!.removeEventListener("pointermove", move);
      pane!.removeEventListener("pointerup", stop);
      if (columnWidth) localStorage.setItem(COLUMN_WIDTH_KEY, String(columnWidth));
    };
    pane!.addEventListener("pointermove", move);
    pane!.addEventListener("pointerup", stop);
  }

  function dragSplit(event: PointerEvent) {
    event.preventDefault();
    pane!.setPointerCapture(event.pointerId);
    draggingColumn = true;
    const left = textarea!.getBoundingClientRect().left;
    const width = preview!.getBoundingClientRect().right - left;
    const move = (e: PointerEvent) => (splitRatio = clampRatio((e.clientX - left) / width));
    const stop = () => {
      draggingColumn = false;
      overSplitEdge = false;
      overPaneEdge = false;
      pane!.removeEventListener("pointermove", move);
      pane!.removeEventListener("pointerup", stop);
      localStorage.setItem(SPLIT_RATIO_KEY, String(splitRatio));
    };
    pane!.addEventListener("pointermove", move);
    pane!.addEventListener("pointerup", stop);
  }

  const paneColumns = $derived(
    { preview: "0fr 1fr", write: "1fr 0fr", split: `${splitRatio}fr ${1 - splitRatio}fr` }[mode],
  );

  const html = $derived(entry ? renderMarkdown(entry.body, makeResolver(names)) : "");

  $effect(() => {
    if (mode !== "write" && html) preview?.querySelectorAll("img").forEach(loadImage);
  });

  async function loadImage(img: HTMLImageElement) {
    const fileName = imageFileName(img.getAttribute("src") ?? "");
    if (!fileName) return;
    if (!imageCache.has(fileName)) imageCache.set(fileName, await api.readImage({ fileName }));
    img.src = imageCache.get(fileName)!;
  }

  const toBase64 = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve((reader.result as string).split(",")[1]!);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });

  async function addImages(files: File[]) {
    for (const file of files) {
      const stored = await api.addImage({
        fileName: safeImageName(file.name),
        base64: await toBase64(file),
      });
      const alt = stored.replace(/\.[^.]*$/, "");
      const result = insertImageMarkdown(entry!.body, textarea!.selectionStart, stored, alt);
      entry!.body = result.body;
      changed();
    }
  }

  function handleImageEvent(event: ClipboardEvent | DragEvent) {
    const transfer = "clipboardData" in event ? event.clipboardData : event.dataTransfer;
    const files = [...(transfer?.files ?? [])].filter(isImageFile);
    if (files.length === 0) return;
    event.preventDefault();
    addImages(files).catch((error) => (message = `Couldn't add the image: ${error}`));
  }

  onMount(async () => {
    entry = await api.read({ name });
    mode = entry.body.trim() === "" ? "write" : readEntryMode(localStorage);
  });

  onMount(() => {
    void api.readMapSvg({ name }).then((text) => (interiorSvg = previewSvg(text)));
  });

  onMount(() => {
    const onKeydown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "e") {
        event.preventDefault();
        void toggleMode();
      }
    };
    window.addEventListener("keydown", onKeydown);
    return () => window.removeEventListener("keydown", onKeydown);
  });

  const toggleMode = () => setMode(mode === "preview" ? "write" : "preview");

  async function setMode(next: typeof mode) {
    if (textarea) {
      caret = textarea.selectionStart;
      closeSuggestions();
    }
    mode = next;
    if (next === "preview") return;
    await tick();
    textarea?.focus();
    textarea?.setSelectionRange(caret, caret);
    trackCaret();
  }

  onDestroy(() => void autosave.flush().catch(() => {}));

  function changeBody(event: Event) {
    if (!entry) return;
    entry.body = (event.currentTarget as HTMLTextAreaElement).value;
    changed();
    refreshSuggestions();
    trackCaret();
  }

  function trackCaret() {
    caret = textarea?.selectionStart ?? caret;
  }

  function placeDropdown(from: number, rows: number) {
    const point = caretPoint(textarea!, from);
    const height = rows * SUGGESTION_ROW_HEIGHT + 12;
    const below = textarea!.offsetTop + point.top + point.lineHeight;
    const flip = below + height > pane!.clientHeight && textarea!.offsetTop + point.top > height;
    dropdown = {
      left: Math.max(0, textarea!.offsetLeft + point.left),
      top: flip ? below - point.lineHeight - height : below,
    };
  }

  function closeSuggestions() {
    suggestions = [];
    suggestionIndex = 0;
  }

  function refreshSuggestions() {
    const lookup = mode !== "preview" && textarea && activeLinkQuery(entry?.body ?? "", textarea.selectionStart);
    if (!lookup) return closeSuggestions();
    linkStart = lookup.start;
    suggestions = suggestNames(
      names.filter((candidate) => candidate !== name),
      lookup.query,
    );
    suggestionIndex = 0;
    placeDropdown(lookup.start - 2, suggestions.length);
  }

  function onEditorKeyup(event: KeyboardEvent) {
    if (["ArrowUp", "ArrowDown", "Enter", "Tab", "Escape"].includes(event.key)) return;
    refreshSuggestions();
    trackCaret();
  }

  function onEditorKeydown(event: KeyboardEvent) {
    const format = FORMAT_BUTTONS.find((button) => matchesShortcut(event, button.keys));
    if (format) {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) applyFormat(format.edit);
      return;
    }
    if (suggestions.length === 0) {
      if (!entry || !textarea || event.isComposing) return;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const modifier = event.metaKey || event.ctrlKey || event.altKey;
      if (event.key === "Enter" && !event.shiftKey && !modifier) {
        const edit = continueList(entry.body, start, end);
        if (!edit) return;
        event.preventDefault();
        applyFormat(() => edit);
      } else if (event.key === "Tab" && !modifier) {
        event.preventDefault();
        const direction = event.shiftKey ? "out" : "in";
        const edit =
          indentList(entry.body, start, end, direction) ??
          indentText(entry.body, start, end, direction);
        if (edit) applyFormat(() => edit);
      }
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      suggestionIndex = (suggestionIndex + step + suggestions.length) % suggestions.length;
    } else if (event.key === "Enter" || event.key === "Tab") {
      event.preventDefault();
      void acceptSuggestion(suggestions[suggestionIndex]!);
    } else if (event.key === "Escape") {
      event.preventDefault();
      closeSuggestions();
    }
  }

  async function acceptSuggestion(suggested: string) {
    if (!entry || !textarea) return;
    const result = applySuggestion(entry.body, textarea.selectionStart, linkStart, suggested);
    entry.body = result.body;
    closeSuggestions();
    changed();
    await tick();
    textarea.focus();
    textarea.setSelectionRange(result.caret, result.caret);
    caret = result.caret;
  }

  type FormatButton = {
    icon: Component;
    title: string;
    keys: string[];
    edit: (body: string, from: number, to: number) => Edit;
  };

  const FORMAT_BUTTONS: FormatButton[] = [
    { icon: Bold, title: "Bold", keys: ["Mod", "B"], edit: (b, s, e) => wrap(b, s, e, "**", "bold") },
    { icon: Italic, title: "Italic", keys: ["Mod", "I"], edit: (b, s, e) => wrap(b, s, e, "*", "italic") },
    { icon: Strikethrough, title: "Strikethrough", keys: ["Mod", "Shift", "X"], edit: (b, s, e) => wrap(b, s, e, "~~", "text") },
    { icon: Heading1, title: "Heading 1", keys: ["Mod", "Alt", "1"], edit: (b, s, e) => linePrefix(b, s, e, "# ", true) },
    { icon: Heading2, title: "Heading 2", keys: ["Mod", "Alt", "2"], edit: (b, s, e) => linePrefix(b, s, e, "## ", true) },
    { icon: Heading3, title: "Heading 3", keys: ["Mod", "Alt", "3"], edit: (b, s, e) => linePrefix(b, s, e, "### ", true) },
    { icon: List, title: "Bullet list", keys: ["Mod", "Shift", "8"], edit: (b, s, e) => toggleList(b, s, e, "bullet") },
    { icon: ListOrdered, title: "Numbered list", keys: ["Mod", "Shift", "7"], edit: (b, s, e) => toggleList(b, s, e, "ordered") },
    { icon: Quote, title: "Quote", keys: ["Mod", "Shift", "9"], edit: (b, s, e) => linePrefix(b, s, e, "> ") },
    { icon: Code, title: "Inline code", keys: ["Mod", "Shift", "C"], edit: (b, s, e) => wrap(b, s, e, "`", "code") },
    { icon: Link, title: "Link", keys: ["Mod", "K"], edit: (b, s, e) => link(b, s, e) },
    { icon: Brackets, title: "Entry link", keys: ["Mod", "Shift", "K"], edit: (b, s, e) => wrap(b, s, e, "[[", "Name") },
  ];

  const keyCode = (key: string) => (/^\d$/.test(key) ? `Digit${key}` : `Key${key}`);

  const matchesShortcut = (event: KeyboardEvent, keys: string[]) =>
    (event.metaKey || event.ctrlKey) &&
    event.shiftKey === keys.includes("Shift") &&
    event.altKey === keys.includes("Alt") &&
    event.code === keyCode(keys.at(-1)!);

  const buttonTitle = (button: FormatButton) => `${button.title} (${shortcut(button.keys)})`;

  function applyFormat(edit: (body: string, from: number, to: number) => Edit) {
    if (!entry || !textarea) return;
    const result = edit(entry.body, textarea.selectionStart, textarea.selectionEnd);
    textarea.focus();
    textarea.setSelectionRange(result.from, result.to);
    if (result.text === "") {
      if (result.from !== result.to) document.execCommand("delete");
    } else {
      document.execCommand("insertText", false, result.text);
    }
    textarea.setSelectionRange(...result.select);
    trackCaret();
  }

  function history(command: "undo" | "redo") {
    textarea?.focus();
    document.execCommand(command);
  }

  function changed() {
    if (!entry) return;
    saving = true;
    autosave.schedule($state.snapshot(entry));
  }

  function followLink(event: MouseEvent) {
    const anchor = (event.target as HTMLElement).closest<HTMLElement>("a");
    if (!anchor) return;
    event.preventDefault();
    const link = anchor.classList.contains("wikilink") ? anchor : null;
    if (!link) return;
    const action = linkAction(makeResolver(names), link.dataset.target!);
    if (action.kind === "open") return onNavigate(action.name);
    if (action.kind === "choose") return void (choices = action.names);
    onCreateRequested(action.name);
  }

  function startRename() {
    newName = name;
    message = null;
    renaming = true;
  }

  function focusAndSelect(input: HTMLInputElement) {
    input.focus();
    input.select();
  }

  async function submitRename() {
    if (!renaming) return;
    renaming = false;
    const next = newName.trim();
    if (next === "" || next === name) return;
    if (!(await flushed())) return;
    const result = await api.rename({ oldName: name, newName: next });
    if ("error" in result) return void (message = describeError(result.error));
    onRenamed(next);
  }

  function onTitleKeydown(event: KeyboardEvent) {
    if (event.key === "Enter") void submitRename();
    else if (event.key === "Escape") renaming = false;
  }

</script>

{#if entry}
  <article class="editor">
    <div class="editor-main">
      <div class="entry-bar">
        <SidebarToggle open={sidebarOpen} onToggle={onToggleSidebar} />
        <div class="segmented" role="group" aria-label="Mode" style:--index={MODES.indexOf(mode)}>
          <button
            aria-pressed={mode === "preview"}
            onclick={() => mode !== "preview" && setMode("preview")}
            title="Toggle Read/Write ({shortcut(['Mod', 'E'])})"><BookOpen class="button-icon" size={16} aria-hidden="true" /><span>Read</span></button
          >
          <button
            aria-pressed={mode === "write"}
            onclick={() => mode !== "write" && setMode("write")}
            title="Toggle Read/Write ({shortcut(['Mod', 'E'])})"><PenLine class="button-icon" size={16} aria-hidden="true" /><span>Write</span></button
          >
          <button aria-pressed={mode === "split"} onclick={() => setMode("split")} title="Write and preview side by side"
            ><Columns2 class="button-icon" size={16} aria-hidden="true" /><span>Split</span></button
          >
        </div>
        {#if canHaveInterior(entry.type)}
        <button
          class="preview-interior"
          aria-pressed={interiorOpen}
          disabled={!interiorSvg}
          onclick={() => (interiorOpen = !interiorOpen)}
          title={interiorSvg ? "Show this entry's interior map" : "No interior map drawn for this entry"}
          ><MapIcon class="button-icon" size={16} aria-hidden="true" /><span>Preview interior</span></button
        >
        {/if}
        <span class="save-state" class:failed={saveError} role="status">
          {saveError ? "Not saved" : saving ? "Saving…" : savedAt ? `Saved ${savedAt}` : "Saved"}
        </span>
      </div>

      <div class="page" class:split={mode === "split"} style:max-width={columnWidth && mode !== "split" ? `calc(${columnWidth}px + 2 * var(--space-xl))` : undefined}>
        <div class="column">
          {#if saveError || message || choices.length > 0}
            <div class="notices">
              {#if saveError}<p class="error">{saveError}</p>{/if}
              {#if message}<p class="error">{message}</p>{/if}
              {#if choices.length > 0}
                <p class="choices">
                  Which one?
                  {#each choices as choice (choice)}
                    <button class="link" onclick={() => onNavigate(choice)}>{choice}</button>
                  {/each}
                </p>
              {/if}
            </div>
          {/if}

          <header class="entry-title">
            <h1>
              {#if renaming}
                <input
                  class="title-input"
                  aria-label="Entry name"
                  bind:value={newName}
                  use:focusAndSelect
                  onblur={submitRename}
                  onkeydown={onTitleKeydown}
                />
              {:else}
                <button class="title-button" title="Click to rename" onclick={startRename}>{entry.name}</button>
              {/if}
            </h1>
            <div class="tags">
              <span class="tag tag-type"><TypeIcon type={entry.type} size={13} />{entry.type}</span>
              <Tag size={14} class="tags-icon" aria-hidden="true" />
              <TagInput
                tags={entry.tags}
                {known}
                onchange={(next) => {
                  entry!.tags = next;
                  changed();
                }}
              />
            </div>
          </header>

          {#if mode !== "preview"}
            <div class="format-bar" role="toolbar" aria-label="Formatting" transition:slide={{ duration: 180 }}>
              <button title="Undo ({shortcut(['Mod', 'Z'])})" onmousedown={(e) => e.preventDefault()} onclick={() => history("undo")} aria-label="Undo"><Undo2 size={17} aria-hidden="true" /></button>
              <button title="Redo ({shortcut(['Mod', 'Shift', 'Z'])})" onmousedown={(e) => e.preventDefault()} onclick={() => history("redo")} aria-label="Redo"><Redo2 size={17} aria-hidden="true" /></button>
              <span class="separator"></span>
              {#each FORMAT_BUTTONS as button (button.title)}
                {@const Icon = button.icon}
                <button
                  title={buttonTitle(button)}
                  aria-label={button.title}
                  onmousedown={(e) => e.preventDefault()}
                  onclick={() => applyFormat(button.edit)}><Icon size={17} aria-hidden="true" /></button
                >
              {/each}
            </div>
          {/if}
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div
            class="pane"
            class:split={mode === "split"}
            class:over-split-edge={overSplitEdge || (mode === "split" && draggingColumn)}
            style:grid-template-columns={paneColumns}
            class:on-edge={overPaneEdge || draggingColumn}
            class:dragging={draggingColumn}
            bind:this={pane}
            onpointermove={hoverPane}
            onpointerleave={() => {
              overPaneEdge = false;
              overSplitEdge = false;
            }}
            onpointerdown={dragPane}
          >
            {#if mode !== "preview"}
              <textarea
                transition:fade={{ duration: 180 }}
                aria-label="Entry text"
                bind:this={textarea}
                value={entry.body}
                oninput={changeBody}
                onkeydown={onEditorKeydown}
                onkeyup={onEditorKeyup}
                onclick={refreshSuggestions}
                onpaste={handleImageEvent}
                ondrop={handleImageEvent}
                ondragover={(e) => e.preventDefault()}
                placeholder="Write here. Link other entries with [[Name]]."
              ></textarea>
              <LinkSuggestions
                names={suggestions}
                selected={suggestionIndex}
                position={dropdown}
                onAccept={acceptSuggestion}
                label="Link suggestions"
              />
            {/if}
            {#if mode !== "write"}
              <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
              <div class="preview" transition:fade={{ duration: 180 }} bind:this={preview} onclick={followLink}>{@html html}</div>
            {/if}
          </div>
        </div>
      </div>
      <div class="editor-status" aria-label="Word and character count">
        <span>{stats.words} {stats.words === 1 ? "word" : "words"}</span>
        <span>{stats.characters} {stats.characters === 1 ? "character" : "characters"}</span>
      </div>
    </div>
    {#if interiorOpen && interiorSvg}
      <aside class="interior-preview" aria-label="Interior map preview" transition:slide={{ axis: "x", duration: 180 }}>
        <img alt="Interior map of {entry.name}" src="data:image/svg+xml;utf8,{encodeURIComponent(interiorSvg)}" />
      </aside>
    {/if}
  </article>
{/if}
