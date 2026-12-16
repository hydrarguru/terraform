<script lang="ts">
  let {
    names,
    selected,
    position,
    onAccept,
    label,
    id,
  }: {
    names: string[];
    selected: number;
    position: { left: number; top: number };
    onAccept: (name: string) => void;
    label: string;
    id?: string;
  } = $props();
</script>

{#if names.length > 0}
  <ul
    class="suggestions"
    role="listbox"
    {id}
    aria-label={label}
    style:left="{position.left}px"
    style:top="{position.top}px"
  >
    {#each names as name, index (name)}
      <li>
        <button
          type="button"
          role="option"
          id={id && `${id}-${index}`}
          tabindex="-1"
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
