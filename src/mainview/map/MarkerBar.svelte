<script lang="ts">
  import { MARKER_TYPES, type MarkerType } from "../../core/map/markerTypes";
  import { arrowNav } from "../ui/keyboard";
  import MarkerGlyph from "./MarkerGlyph.svelte";

  let { type, onChange }: { type: MarkerType; onChange: (type: MarkerType) => void } = $props();

  const label = (value: MarkerType) => value[0]!.toUpperCase() + value.slice(1);
</script>

<div class="marker-bar" role="toolbar" aria-label="Marker types" use:arrowNav={{ selector: "button", orientation: "horizontal" }}>
  {#each MARKER_TYPES as value (value)}
    <button
      class:active={type === value}
      aria-pressed={type === value}
      aria-label={label(value)}
      title={label(value)}
      onclick={() => onChange(value)}
    >
      <MarkerGlyph type={value} />
    </button>
  {/each}
</div>

<style>
  .marker-bar {
    position: absolute;
    top: var(--space-sm);
    left: 0;
    right: 0;
    width: fit-content;
    margin-inline: auto;
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 4px;
    border: var(--rule-hair) solid var(--color-rule);
    border-radius: 999px;
    background: var(--color-paper);
  }

  button {
    width: 36px;
    padding: 0;
    border-color: transparent;
  }

  button.active {
    background: var(--color-accent-soft);
    color: var(--color-accent-soft-ink);
  }
</style>
