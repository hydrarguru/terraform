<script lang="ts">
  import type { EntrySummary } from "../shared/api";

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
    <button class="primary" onclick={onNew}>New entry</button>
  </div>
{:else}
  <ul class="entry-list">
    {#each entries as entry (entry.name)}
      <li>
        <button class:active={entry.name === selected} onclick={() => onSelect(entry.name)}>
          <span class="name">{entry.name}</span>
          <span class="type type-{entry.type}">{entry.type}</span>
        </button>
      </li>
    {/each}
  </ul>
{/if}
