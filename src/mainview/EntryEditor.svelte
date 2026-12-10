<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { ENTRY_TYPES, type Entry, type EntryType } from "../core/entry";
  import { makeResolver } from "../core/index";
  import { api } from "./api";
  import { createAutosave, parseTags } from "./editing";
  import { renderMarkdown } from "./markdown";
  import { arePromptsHidden, promptsFor, setPromptsHidden } from "./prompts";

  let {
    name,
    names,
    onNavigate,
    onChanged,
  }: {
    name: string;
    names: string[];
    onNavigate: (target: string) => void;
    onChanged: () => void;
  } = $props();

  let entry = $state<Entry | null>(null);
  let tagText = $state("");
  let promptsHidden = $state(false);

  const autosave = createAutosave(async (value: Entry) => {
    await api.save({ entry: value });
    onChanged();
  }, 500);

  const html = $derived(entry ? renderMarkdown(entry.body, makeResolver(names)) : "");

  onMount(async () => {
    entry = await api.read({ name });
    tagText = entry.tags.join(", ");
    promptsHidden = arePromptsHidden(localStorage, entry.type);
  });

  onDestroy(() => void autosave.flush());

  function changeBody(event: Event) {
    if (!entry) return;
    entry.body = (event.currentTarget as HTMLTextAreaElement).value;
    changed();
  }

  function changed() {
    if (entry) autosave.schedule($state.snapshot(entry));
  }

  function changeType(event: Event) {
    if (!entry) return;
    entry.type = (event.currentTarget as HTMLSelectElement).value as EntryType;
    promptsHidden = arePromptsHidden(localStorage, entry.type);
    changed();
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
    const link = (event.target as HTMLElement).closest<HTMLElement>("a.wikilink");
    if (!link) return;
    event.preventDefault();
    onNavigate(link.dataset.target!);
  }
</script>

{#if entry}
  <article class="editor">
    <header>
      <h1>{entry.name}</h1>
      <div class="meta">
        <select value={entry.type} onchange={changeType} aria-label="Type">
          {#each ENTRY_TYPES as option (option)}
            <option value={option}>{option}</option>
          {/each}
        </select>
        <input
          class="tags"
          placeholder="tags, separated by commas"
          bind:value={tagText}
          onblur={commitTags}
          onkeydown={(e) => e.key === "Enter" && commitTags()}
        />
      </div>
    </header>

    {#if promptsHidden}
      <button class="link" onclick={togglePrompts}>Show prompts</button>
    {:else}
      <aside class="prompts">
        <ul>
          {#each promptsFor(entry.type) as prompt (prompt)}
            <li>{prompt}</li>
          {/each}
        </ul>
        <button class="link" onclick={togglePrompts}>Hide prompts</button>
      </aside>
    {/if}

    <div class="panes">
      <textarea
        aria-label="Entry text"
        value={entry.body}
        oninput={changeBody}
        placeholder="Write here. Link other entries with [[Name]]."
      ></textarea>
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <div class="preview" onclick={followLink}>{@html html}</div>
    </div>
  </article>
{/if}
