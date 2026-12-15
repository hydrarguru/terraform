<script lang="ts">
  import { Plus } from "@lucide/svelte";
  import type { EntrySummary } from "../shared/api";
  import TypeIcon from "./TypeIcon.svelte";
  import { arrowNav } from "./keyboard";

  let {
    entries,
    selected,
    onSelect,
    onNew,
  }: {
    entries: EntrySummary[];
    selected: string | null;
    onSelect: (name: string) => void;
    onNew: () => void;
  } = $props();
</script>

{#if entries.length === 0}
  <div class="empty">
    <p>No entries yet.</p>
    <button class="primary" onclick={onNew}><Plus size={16} aria-hidden="true" />New entry</button>
  </div>
{:else}
  <ul class="entry-list" use:arrowNav={{ selector: "button", orientation: "vertical" }}>
    {#each entries as entry (entry.name)}
      <li>
        <button class:active={entry.name === selected} title={entry.type} onclick={() => onSelect(entry.name)}>
          <TypeIcon type={entry.type} class="type-icon" />
          <span class="name">{entry.name}</span>
        </button>
      </li>
    {/each}
  </ul>
{/if}
