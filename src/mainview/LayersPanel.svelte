<script lang="ts">
  import { ArrowDown, ArrowUp, Eye, EyeOff, Lock, LockOpen, Plus, Trash2 } from "@lucide/svelte";
  import type { MapDocument } from "../core/vector";

  let {
    doc,
    activeLayerId,
    onSelect,
    onAdd,
    onRename,
    onToggle,
    onMove,
    onRemove,
  }: {
    doc: MapDocument;
    activeLayerId: string;
    onSelect: (id: string) => void;
    onAdd: () => void;
    onRename: (id: string, name: string) => void;
    onToggle: (id: string, flag: "visible" | "locked", value: boolean) => void;
    onMove: (id: string, delta: 1 | -1) => void;
    onRemove: (id: string) => void;
  } = $props();

  const topFirst = $derived(doc.layers.map((layer, index) => ({ layer, index })).reverse());
</script>

<aside class="layers" aria-label="Layers">
  <header>
    <h3>Layers</h3>
    <button aria-label="Add layer" title="Add layer" onclick={onAdd}><Plus size={14} aria-hidden="true" /></button>
  </header>
  <ul>
    {#each topFirst as { layer, index } (layer.id)}
      <li class:active={layer.id === activeLayerId}>
        <button
          aria-label={layer.visible ? "Hide layer" : "Show layer"}
          aria-pressed={!layer.visible}
          onclick={() => onToggle(layer.id, "visible", !layer.visible)}
        >
          {#if layer.visible}<Eye size={14} aria-hidden="true" />{:else}<EyeOff size={14} aria-hidden="true" />{/if}
        </button>
        <button
          aria-label={layer.locked ? "Unlock layer" : "Lock layer"}
          aria-pressed={layer.locked}
          onclick={() => onToggle(layer.id, "locked", !layer.locked)}
        >
          {#if layer.locked}<Lock size={14} aria-hidden="true" />{:else}<LockOpen size={14} aria-hidden="true" />{/if}
        </button>
        <input
          aria-label="Layer name"
          value={layer.name}
          onfocus={() => onSelect(layer.id)}
          onchange={(e) => onRename(layer.id, e.currentTarget.value.trim() || layer.name)}
        />
        <button aria-label="Move layer up" disabled={index === doc.layers.length - 1} onclick={() => onMove(layer.id, 1)}>
          <ArrowUp size={14} aria-hidden="true" />
        </button>
        <button aria-label="Move layer down" disabled={index === 0} onclick={() => onMove(layer.id, -1)}>
          <ArrowDown size={14} aria-hidden="true" />
        </button>
        <button aria-label="Delete layer" disabled={doc.layers.length === 1} onclick={() => onRemove(layer.id)}>
          <Trash2 size={14} aria-hidden="true" />
        </button>
        <button class="select" aria-label="Make active layer" aria-pressed={layer.id === activeLayerId} onclick={() => onSelect(layer.id)}>
          Use
        </button>
      </li>
    {/each}
  </ul>
</aside>

<style>
  .layers {
    position: absolute;
    top: var(--space-sm);
    right: var(--space-sm);
    width: 320px;
    max-height: calc(100% - 2 * var(--space-sm));
    overflow-y: auto;
    padding: var(--space-xs);
    border: var(--rule-hair) solid var(--color-rule);
    border-radius: var(--radius-card);
    background: var(--color-paper);
    box-shadow: var(--shadow-card);
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  h3 {
    margin: 0;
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

  li {
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 2px;
    border-radius: var(--radius-card);
  }

  li.active {
    background: var(--color-accent-soft);
  }

  input {
    flex: 1;
    min-width: 0;
  }

  button {
    padding: 2px 4px;
    border-color: transparent;
  }

  .select {
    font-size: var(--text-sm);
  }
</style>
