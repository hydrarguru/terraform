<script lang="ts">
  import { Plus } from "@lucide/svelte";
  import type { EntrySummary } from "../shared/api";
  import { TYPE_ICONS } from "./icons";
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
      {@const Icon = TYPE_ICONS[entry.type]}
      <li>
        <button class:active={entry.name === selected} onclick={() => onSelect(entry.name)}>
          <Icon size={16} class="type-icon" aria-hidden="true" />
          <span class="name">{entry.name}</span>
          <span class="type type-{entry.type}">{entry.type}</span>
        </button>
      </li>
    {/each}
  </ul>
{/if}
