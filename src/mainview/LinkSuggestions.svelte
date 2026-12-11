<script lang="ts">
  let {
    names,
    selected,
    onAccept,
  }: { names: string[]; selected: number; onAccept: (name: string) => void } = $props();
</script>

{#if names.length > 0}
  <ul class="suggestions" role="listbox" aria-label="Link suggestions">
    {#each names as name, index (name)}
      <li>
        <button
          type="button"
          role="option"
          class:active={index === selected}
          aria-selected={index === selected}
          onclick={() => onAccept(name)}
        >
          {name}
        </button>
      </li>
    {/each}
  </ul>
{/if}
