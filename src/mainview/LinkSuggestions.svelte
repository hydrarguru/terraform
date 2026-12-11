<script lang="ts">
  let {
    names,
    selected,
    position,
    onAccept,
  }: {
    names: string[];
    selected: number;
    position: { left: number; top: number };
    onAccept: (name: string) => void;
  } = $props();
</script>

{#if names.length > 0}
  <ul
    class="suggestions"
    role="listbox"
    aria-label="Link suggestions"
    style:left="{position.left}px"
    style:top="{position.top}px"
  >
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
