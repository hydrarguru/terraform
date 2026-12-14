<script lang="ts">
  import {
    ArrowDown,
    ArrowUp,
    ChevronDown,
    ChevronRight,
    Eye,
    EyeOff,
    Layers,
    Lock,
    LockOpen,
    PanelRightClose,
    Contrast,
    Palette,
    Plus,
    Trash2,
  } from "@lucide/svelte";
  import { type MapDocument, type Shape, layerColor } from "../core/vector";

  let {
    open,
    onToggleOpen,
    showColors,
    onToggleColors,
    dimOthers,
    onToggleDim,
    onColor,
    doc,
    activeLayerId,
    onSelect,
    onAdd,
    onRename,
    onToggle,
    onMove,
    onRemove,
    onPickShape,
    selectedIds,
  }: {
    open: boolean;
    onToggleOpen: () => void;
    showColors: boolean;
    onToggleColors: () => void;
    dimOthers: boolean;
    onToggleDim: () => void;
    onColor: (id: string, color: string) => void;
    doc: MapDocument;
    activeLayerId: string;
    onSelect: (id: string) => void;
    onAdd: () => void;
    onRename: (id: string, name: string) => void;
    onToggle: (id: string, flag: "visible" | "locked", value: boolean) => void;
    onMove: (id: string, delta: 1 | -1) => void;
    onRemove: (id: string) => void;
    onPickShape: (id: string) => void;
    selectedIds: string[];
  } = $props();

  let expanded = $state<Record<string, boolean>>({});

  function objectsOf(shapes: Shape[]) {
    const seen = new Set<string>();
    return shapes.flatMap((shape) => {
      if (shape.group && seen.has(shape.group)) return [];
      if (shape.group) seen.add(shape.group);
      const members = shape.group ? shapes.filter((other) => other.group === shape.group) : [shape];
      return [{ shape, members }];
    });
  }

  function shapeLabel(shape: Shape, position: number) {
    const kind = shape.role === "sea" ? "Sea" : shape.role === "lake" ? "Lake" : shape.closed ? "Land" : "Path";
    return `${kind} ${position + 1}`;
  }

  const topFirst = $derived(doc.layers.map((layer, index) => ({ layer, index })).reverse());
</script>

{#if !open}
  <button class="layers-reopen" aria-label="Show layers" title="Show layers (L)" onclick={onToggleOpen}>
    <Layers size={16} aria-hidden="true" />
  </button>
{:else}
<aside class="layers" aria-label="Layers">
  <header>
    <h3>Layers</h3>
    <span class="header-actions">
      <button
        aria-label="Outline shapes in their layer colour"
        title="Outline shapes in their layer colour"
        aria-pressed={showColors}
        class:on={showColors}
        onclick={onToggleColors}
      >
        <Palette size={14} aria-hidden="true" />
      </button>
      <button
        aria-label="Dim shapes outside the active layer"
        title="Dim shapes outside the active layer"
        aria-pressed={dimOthers}
        class:on={dimOthers}
        onclick={onToggleDim}
      >
        <Contrast size={14} aria-hidden="true" />
      </button>
      <button aria-label="Add layer" title="Add layer" onclick={onAdd}><Plus size={14} aria-hidden="true" /></button>
      <button aria-label="Hide layers" title="Hide layers (L)" onclick={onToggleOpen}>
        <PanelRightClose size={14} aria-hidden="true" />
      </button>
    </span>
  </header>
  <ul>
    {#each topFirst as { layer, index } (layer.id)}
      <li class:active={layer.id === activeLayerId} style:--layer-color={layerColor(layer, index)}>
        <button
          aria-label={expanded[layer.id] ? "Hide layer objects" : "Show layer objects"}
          aria-expanded={!!expanded[layer.id]}
          onclick={() => (expanded[layer.id] = !expanded[layer.id])}
        >
          {#if expanded[layer.id]}<ChevronDown size={14} aria-hidden="true" />{:else}<ChevronRight size={14} aria-hidden="true" />{/if}
        </button>
        <input
          type="color"
          class="swatch"
          aria-label="Layer colour"
          title="Layer colour"
          value={layerColor(layer, index)}
          onchange={(e) => onColor(layer.id, e.currentTarget.value)}
        />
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
        <button aria-label="Delete layer" onclick={() => onRemove(layer.id)}>
          <Trash2 size={14} aria-hidden="true" />
        </button>
        <button class="select" aria-label="Make active layer" aria-pressed={layer.id === activeLayerId} onclick={() => onSelect(layer.id)}>
          Use
        </button>
      </li>
      {#if expanded[layer.id]}
        <li class="objects">
          <ul>
            {#each objectsOf(layer.shapes) as { shape, members }, position (shape.id)}
              <li class:picked={members.some((member) => selectedIds.includes(member.id))}>
                <button class="object" onclick={() => onPickShape(shape.id)}>{shapeLabel(shape, position)}</button>
              </li>
            {:else}
              <li class="empty">No objects</li>
            {/each}
          </ul>
        </li>
      {/if}
    {/each}
  </ul>
</aside>
{/if}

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

  .layers-reopen {
    position: absolute;
    top: var(--space-sm);
    right: var(--space-sm);
    width: 36px;
    padding: 0;
    background: var(--color-paper);
    box-shadow: var(--shadow-card);
  }

  .header-actions {
    display: flex;
    gap: 2px;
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

  .swatch {
    flex: none;
    width: 18px;
    height: 18px;
    min-height: 0;
    padding: 0;
    border: 2px solid var(--layer-color);
    border-radius: 50%;
    background: transparent;
    cursor: pointer;
  }

  .swatch::-webkit-color-swatch-wrapper {
    padding: 0;
  }

  .swatch::-webkit-color-swatch {
    border: none;
    border-radius: 50%;
  }

  button.on {
    background: var(--color-accent-soft);
    color: var(--color-accent-soft-ink);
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

  .objects {
    padding: 0 0 0 var(--space-lg, 24px);
  }

  .objects ul {
    flex: 1;
    max-height: 160px;
    overflow-y: auto;
  }

  .object {
    flex: 1;
    text-align: left;
    font-size: var(--text-sm);
  }

  .picked {
    background: var(--color-accent-soft);
  }

  .empty {
    color: var(--color-muted);
    font-size: var(--text-sm);
  }

  .select {
    font-size: var(--text-sm);
  }
</style>
