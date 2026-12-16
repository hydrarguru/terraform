<script lang="ts">
  import { Lock, LockOpen } from "@lucide/svelte";
  import EyeIcon from "../ui/EyeIcon.svelte";
  import { type MapDocument, layerColor } from "../../core/map/vector";

  let {
    doc,
    activeLayerId,
    onSelect,
    onToggle,
  }: {
    doc: MapDocument;
    activeLayerId: string;
    onSelect: (id: string) => void;
    onToggle: (id: string, flag: "visible" | "locked", value: boolean) => void;
  } = $props();

  const topFirst = $derived(doc.layers.map((layer, index) => ({ layer, index })).reverse());
</script>

<aside class="interior-layers" aria-label="Interior layers">
  <h3>Interior layers</h3>
  <ul>
    {#each topFirst as { layer, index } (layer.id)}
      <li class="layer" class:active={layer.id === activeLayerId} class:hidden={!layer.visible} style:--layer-color={layerColor(layer, index)}>
        <button class="name" onclick={() => onSelect(layer.id)}>{layer.name}</button>
        <span class="count" title="Objects">{layer.shapes.length}</span>
        <button
          aria-label={layer.visible ? "Hide layer" : "Show layer"}
          aria-pressed={!layer.visible}
          onclick={() => onToggle(layer.id, "visible", !layer.visible)}
        >
          <EyeIcon open={layer.visible} />
        </button>
        <button
          aria-label={layer.locked ? "Unlock layer" : "Lock layer"}
          aria-pressed={layer.locked}
          onclick={() => onToggle(layer.id, "locked", !layer.locked)}
        >
          {#if layer.locked}<Lock size={14} aria-hidden="true" />{:else}<LockOpen size={14} aria-hidden="true" />{/if}
        </button>
      </li>
    {/each}
  </ul>
</aside>

<style>
  .interior-layers {
    min-height: 0;
    overflow-y: auto;
    pointer-events: auto;
    padding: var(--space-xs);
    border: var(--rule-hair) solid var(--color-rule);
    border-radius: var(--radius-card);
    background: var(--color-paper);
  }

  h3 {
    margin: 0 0 var(--space-2xs);
    font-size: var(--text-sm);
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .layer {
    display: flex;
    align-items: center;
    gap: var(--space-2xs);
    border-radius: var(--radius-card);
  }

  .layer.active {
    background: color-mix(in srgb, var(--layer-color) 20%, var(--color-paper));
  }

  .layer.hidden .name {
    opacity: 0.5;
  }

  .name {
    flex: 1;
    min-width: 0;
    text-align: left;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .count {
    font-size: var(--text-xs);
    color: var(--color-muted);
  }
</style>
