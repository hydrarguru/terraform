<script lang="ts">
  import {
    BookOpen,
    Bold,
    Brackets,
    CircleQuestionMark,
    Code,
    Heading1,
    Heading2,
    Heading3,
    Italic,
    Link,
    List,
    ListOrdered,
    PenLine,
    Quote,
    Redo2,
    Strikethrough,
    Tag,
    TextCursorInput,
    Trash2,
    Undo2,
  } from "@lucide/svelte";
  import { onDestroy, onMount, tick, type Component } from "svelte";
  import type { Entry } from "../core/entry";
  import { makeResolver } from "../core/index";
  import { api } from "./api";
  import { caretPoint } from "./caret";
  import Backlinks from "./Backlinks.svelte";
  import SidebarToggle from "./SidebarToggle.svelte";
  import { createAutosave, describeError, linkAction, parseTags } from "./editing";
  import { linePrefix, link, wrap, type Edit } from "./formatting";
  import { TYPE_ICONS } from "./icons";
  import { imageFileName, insertImageMarkdown, isImageFile, safeImageName } from "./images";
  import LinkSuggestions from "./LinkSuggestions.svelte";
  import { renderMarkdown } from "./markdown";
  import { readEntryMode } from "./preferences";
  import { shortcut } from "./shortcuts";
  import { arePromptsHidden, promptsFor, setPromptsHidden } from "./prompts";
  import { activeLinkQuery, applySuggestion, suggestNames } from "./wikilinks";

  const SUGGESTION_ROW_HEIGHT = 30;

  let {
    name,
    names,
    onNavigate,
    onChanged,
    onRenamed,
    onDeleted,
    onCreateRequested,
    sidebarOpen,
    onToggleSidebar,
  }: {
    name: string;
    names: string[];
    onNavigate: (target: string) => void;
    onChanged: () => void;
    onRenamed: (newName: string) => void;
    onDeleted: () => void;
    onCreateRequested: (name: string) => void;
    sidebarOpen: boolean;
    onToggleSidebar: () => void;
  } = $props();

  let entry = $state<Entry | null>(null);
  let tagText = $state("");
  let promptsHidden = $state(false);
  let backlinks = $state<string[]>([]);
  let renaming = $state(false);
  let newName = $state("");
  let confirmingDelete = $state(false);
  let message = $state<string | null>(null);
  let saveError = $state<string | null>(null);
  let saving = $state(false);
  let railOpen = $state(false);

  const toggleRail = () => (railOpen = !railOpen);
  let choices = $state<string[]>([]);
  let textarea = $state<HTMLTextAreaElement>();
  let pane = $state<HTMLElement>();
  let dropdown = $state({ left: 0, top: 0 });
  let preview = $state<HTMLElement>();
  let mode = $state<"write" | "preview">("preview");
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
      onChanged();
    },
    500,
    (error) => (saveError = describeFailure(error)),
  );

  export async function flush() {
    await autosave.flush();
  }

  async function flushed(): Promise<boolean> {
    try {
      await autosave.flush();
      return true;
    } catch (error) {
      saveError = describeFailure(error);
      return false;
    }
  }

  const article = (word: string) => (/^[aeiou]/.test(word) ? "an" : "a");

  const TypeIcon = $derived(TYPE_ICONS[entry!.type]);
  const html = $derived(entry ? renderMarkdown(entry.body, makeResolver(names)) : "");

  $effect(() => {
    if (mode === "preview" && html) preview?.querySelectorAll("img").forEach(loadImage);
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
    tagText = entry.tags.join(", ");
    mode = entry.body.trim() === "" ? "write" : readEntryMode(localStorage);
    promptsHidden = arePromptsHidden(localStorage, entry.type);
    backlinks = await api.backlinks({ name });
  });

  onMount(() => {
    const onKeydown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "e") {
        event.preventDefault();
        void toggleMode();
      }
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === "b") {
        event.preventDefault();
        if (!event.repeat) toggleRail();
      }
    };
    window.addEventListener("keydown", onKeydown);
    return () => window.removeEventListener("keydown", onKeydown);
  });

  async function toggleMode() {
    if (mode === "write") {
      caret = textarea?.selectionStart ?? 0;
      closeSuggestions();
      mode = "preview";
      return;
    }
    mode = "write";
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
    const lookup = mode === "write" && textarea && activeLinkQuery(entry?.body ?? "", textarea.selectionStart);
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
    if (suggestions.length === 0) return;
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

  const FORMAT_BUTTONS: { icon: Component; title: string; edit: (body: string, from: number, to: number) => Edit }[] = [
    { icon: Bold, title: "Bold", edit: (b, s, e) => wrap(b, s, e, "**", "bold") },
    { icon: Italic, title: "Italic", edit: (b, s, e) => wrap(b, s, e, "*", "italic") },
    { icon: Strikethrough, title: "Strikethrough", edit: (b, s, e) => wrap(b, s, e, "~~", "text") },
    { icon: Heading1, title: "Heading 1", edit: (b, s, e) => linePrefix(b, s, e, "# ", true) },
    { icon: Heading2, title: "Heading 2", edit: (b, s, e) => linePrefix(b, s, e, "## ", true) },
    { icon: Heading3, title: "Heading 3", edit: (b, s, e) => linePrefix(b, s, e, "### ", true) },
    { icon: List, title: "Bullet list", edit: (b, s, e) => linePrefix(b, s, e, "- ") },
    { icon: ListOrdered, title: "Numbered list", edit: (b, s, e) => linePrefix(b, s, e, "1. ") },
    { icon: Quote, title: "Quote", edit: (b, s, e) => linePrefix(b, s, e, "> ") },
    { icon: Code, title: "Inline code", edit: (b, s, e) => wrap(b, s, e, "`", "code") },
    { icon: Link, title: "Link", edit: (b, s, e) => link(b, s, e) },
    { icon: Brackets, title: "Entry link", edit: (b, s, e) => wrap(b, s, e, "[[", "Name") },
  ];

  function applyFormat(edit: (body: string, from: number, to: number) => Edit) {
    if (!entry || !textarea) return;
    const result = edit(entry.body, textarea.selectionStart, textarea.selectionEnd);
    textarea.focus();
    textarea.setSelectionRange(result.from, result.to);
    document.execCommand("insertText", false, result.text);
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

  function commitTags() {
    if (!entry) return;
    entry.tags = parseTags(tagText);
    changed();
  }

  function togglePrompts() {
    if (!entry) return;
    promptsHidden = !promptsHidden;
    setPromptsHidden(localStorage, entry.type, promptsHidden);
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

  async function submitRename(event: SubmitEvent) {
    event.preventDefault();
    if (!(await flushed())) return;
    const result = await api.rename({ oldName: name, newName: newName.trim() });
    if ("error" in result) return void (message = describeError(result.error));
    onRenamed(newName.trim());
  }

  async function confirmDelete() {
    if (!(await flushed())) return;
    await api.remove({ name });
    onDeleted();
  }
</script>

{#if entry}
  <article class="editor" class:rail-closed={!railOpen}>
    <div class="editor-main">
      <div class="entry-bar">
        <SidebarToggle open={sidebarOpen} onToggle={onToggleSidebar} />
        <div class="segmented" role="group" aria-label="Mode">
          <button
            aria-pressed={mode === "preview"}
            onclick={() => mode === "write" && toggleMode()}
            title="Toggle Read/Write ({shortcut(['Mod', 'E'])})"><BookOpen size={16} aria-hidden="true" />Read</button
          >
          <button
            aria-pressed={mode === "write"}
            onclick={() => mode === "preview" && toggleMode()}
            title="Toggle Read/Write ({shortcut(['Mod', 'E'])})"><PenLine size={16} aria-hidden="true" />Write</button
          >
        </div>
        <span class="save-state" class:failed={saveError} role="status">
          {saveError ? "Not saved" : saving ? "Saving…" : "Saved"}
        </span>
        <div class="actions">
          <button class="quiet" onclick={() => ((renaming = !renaming), (newName = name), (message = null))}>
            <TextCursorInput size={16} aria-hidden="true" />Rename
          </button>
          {#if confirmingDelete}
            <span class="confirm">
              Delete forever?
              <button class="danger" onclick={confirmDelete}>Delete</button>
              <button class="quiet" onclick={() => (confirmingDelete = false)}>Cancel</button>
            </span>
          {:else}
            <button class="quiet" onclick={() => (confirmingDelete = true)}><Trash2 size={16} aria-hidden="true" />Delete</button>
          {/if}
        </div>
        <SidebarToggle side="right" open={railOpen} onToggle={toggleRail} />
      </div>

      <div class="page">
        <div class="column">
          {#if renaming || saveError || message || choices.length > 0}
            <div class="notices">
              {#if renaming}
                <form class="rename" onsubmit={submitRename}>
                  <input bind:value={newName} aria-label="New name" />
                  <button type="submit" class="primary" disabled={newName.trim() === ""}>Save name</button>
                </form>
              {/if}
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
            <h1>{entry.name}</h1>
            <div class="tags">
              <span class="tag tag-type"><TypeIcon size={13} aria-hidden="true" />{entry.type}</span>
              <Tag size={14} class="tags-icon" aria-hidden="true" />
              <input
                aria-label="Tags"
                placeholder="add tags, separated by commas"
                bind:value={tagText}
                onblur={commitTags}
                onkeydown={(e) => e.key === "Enter" && commitTags()}
              />
            </div>
          </header>

          {#if mode === "write"}
            <div class="format-bar" role="toolbar" aria-label="Formatting">
              <button title="Undo ({shortcut(['Mod', 'Z'])})" onmousedown={(e) => e.preventDefault()} onclick={() => history("undo")} aria-label="Undo"><Undo2 size={17} aria-hidden="true" /></button>
              <button title="Redo ({shortcut(['Mod', 'Shift', 'Z'])})" onmousedown={(e) => e.preventDefault()} onclick={() => history("redo")} aria-label="Redo"><Redo2 size={17} aria-hidden="true" /></button>
              <span class="separator"></span>
              {#each FORMAT_BUTTONS as button (button.title)}
                {@const Icon = button.icon}
                <button
                  title={button.title}
                  aria-label={button.title}
                  onmousedown={(e) => e.preventDefault()}
                  onclick={() => applyFormat(button.edit)}><Icon size={17} aria-hidden="true" /></button
                >
              {/each}
            </div>
          {/if}
          <div class="pane" bind:this={pane}>
            {#if mode === "write"}
              <textarea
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
              />
            {:else}
              <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
              <div class="preview" bind:this={preview} onclick={followLink}>{@html html}</div>
            {/if}
          </div>
        </div>
      </div>
    </div>
    {#if railOpen}
      <aside class="rail" aria-label="About this entry">
        <Backlinks names={backlinks} onOpen={onNavigate} />
        <section class="prompts" aria-labelledby="prompts-head">
          <div class="rail-head">
            <h2 id="prompts-head"><CircleQuestionMark size={16} aria-hidden="true" />Prompts for {article(entry.type)} {entry.type}</h2>
            <button class="link muted" onclick={togglePrompts}>{promptsHidden ? "Show" : "Hide"}</button>
          </div>
          {#if !promptsHidden}
            <ul>
              {#each promptsFor(entry.type) as prompt (prompt)}
                <li>{prompt}</li>
              {/each}
            </ul>
          {/if}
        </section>
      </aside>
    {/if}
  </article>
{/if}
