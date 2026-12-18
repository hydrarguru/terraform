<script lang="ts">
  import { Check, PenLine, Plus, Trash2, X } from "@lucide/svelte";
  import type { EntrySummary } from "../../shared/api";
  import TypeIcon from "../ui/TypeIcon.svelte";
  import { arrowNav } from "../ui/keyboard";

  let {
    entries,
    selected,
    onSelect,
    onNew,
    onRename,
    onDelete,
  }: {
    entries: EntrySummary[];
    selected: string | null;
    onSelect: (name: string) => void;
    onNew: () => void;
    onRename: (name: string, newName: string) => Promise<string | null>;
    onDelete: (name: string) => void;
  } = $props();

  let renaming = $state<string | null>(null);
  let draft = $state("");
  let confirmingDelete = $state<string | null>(null);
  let error = $state<string | null>(null);

  function startRename(name: string) {
    confirmingDelete = null;
    error = null;
    draft = name;
    renaming = name;
  }

  const focusAndSelect = (input: HTMLInputElement) => {
    input.focus();
    input.select();
  };

  async function submitRename(name: string) {
    if (renaming !== name) return;
    renaming = null;
    const next = draft.trim();
    if (next === "" || next === name) return;
    error = await onRename(name, next);
  }

  function onRenameKeydown(event: KeyboardEvent, name: string) {
    if (event.key === "Enter") void submitRename(name);
    else if (event.key === "Escape") renaming = null;
  }

  function askDelete(name: string) {
    renaming = null;
    error = null;
    confirmingDelete = name;
  }

  function confirmDelete(name: string) {
    confirmingDelete = null;
    onDelete(name);
  }
</script>

{#if entries.length === 0}
  <div class="empty">
    <p>No entries yet.</p>
    <button class="primary" onclick={onNew}><Plus class="button-icon" size={16} aria-hidden="true" />New entry</button>
  </div>
{:else}
  <ul class="entry-list" use:arrowNav={{ selector: "button", orientation: "vertical" }}>
    {#each entries as entry (entry.name)}
      <li class:active={entry.name === selected}>
        {#if renaming === entry.name}
          <div class="row-edit">
            <TypeIcon type={entry.type} class="type-icon" />
            <input
              aria-label="Entry name"
              bind:value={draft}
              use:focusAndSelect
              onblur={() => submitRename(entry.name)}
              onkeydown={(event) => onRenameKeydown(event, entry.name)}
            />
          </div>
        {:else}
          <button class="entry" class:active={entry.name === selected} title={entry.type} onclick={() => onSelect(entry.name)}>
            <TypeIcon type={entry.type} class="type-icon" />
            <span class="name">{entry.name}</span>
          </button>
          <span class="row-actions" class:open={confirmingDelete === entry.name}>
            {#if confirmingDelete === entry.name}
              <button class="danger" aria-label="Delete {entry.name} forever" title="Delete forever" onclick={() => confirmDelete(entry.name)}><Check size={14} aria-hidden="true" /></button>
              <button aria-label="Cancel delete" title="Cancel" onclick={() => (confirmingDelete = null)}><X size={14} aria-hidden="true" /></button>
            {:else}
              <button aria-label="Rename {entry.name}" title="Rename" onclick={() => startRename(entry.name)}><PenLine size={14} aria-hidden="true" /></button>
              <button aria-label="Delete {entry.name}" title="Delete" onclick={() => askDelete(entry.name)}><Trash2 size={14} aria-hidden="true" /></button>
            {/if}
          </span>
        {/if}
      </li>
    {/each}
  </ul>
  {#if error}<p class="error list-error" role="alert">{error}</p>{/if}
{/if}
