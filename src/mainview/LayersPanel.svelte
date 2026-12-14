<script lang="ts">
  import { cubicOut } from "svelte/easing";
  import { fade, fly } from "svelte/transition";
  import {
    ArrowDown,
    ArrowUp,
    ChevronDown,
    ChevronRight,
    Contrast,
    Eye,
    EyeOff,
    Layers,
    Lock,
    LockOpen,
    PanelRightClose,
    Palette,
    Pencil,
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
    showLocked,
    onToggleLocked,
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
    showLocked: boolean;
    onToggleLocked: () => void;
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
  let editing = $state<string | null>(null);

  const topFirst = $derived(doc.layers.map((layer, index) => ({ layer, index })).reverse());

  function focusAndSelect(input: HTMLInputElement) {
    input.focus();
    input.select();
  }

  function finishRename(id: string, name: string, current: string) {
    editing = null;
    onRename(id, name.trim() || current);
  }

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
</script>

{#if !open}
  <button class="layers-reopen" transition:fade={{ duration: 120 }} aria-label="Show layers" title="Show layers (L)" onclick={onToggleOpen}>
    <Layers size={16} aria-hidden="true" />
  </button>
{:else}
  <aside class="layers" aria-label="Layers" transition:fly={{ x: 24, duration: 200, easing: cubicOut }}>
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
        <button
          aria-label="Always outline locked shapes"
          title="Always outline locked shapes"
          aria-pressed={showLocked}
          class:on={showLocked}
          onclick={onToggleLocked}
        >
          <Lock size={14} aria-hidden="true" />
        </button>
        <button aria-label="Add layer" title="Add layer" onclick={onAdd}><Plus size={14} aria-hidden="true" /></button>
        <button aria-label="Hide layers" title="Hide layers (L)" onclick={onToggleOpen}>
          <PanelRightClose size={14} aria-hidden="true" />
        </button>
      </span>
    </header>
    <ul class="layer-list">
      {#each topFirst as { layer, index } (layer.id)}
        {@const active = layer.id === activeLayerId}
        <li class="layer" class:active class:hidden={!layer.visible} style:--layer-color={layerColor(layer, index)}>
          <div class="main">
            <button
              class="chevron"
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
            {#if editing === layer.id}
              <input
                class="rename"
                aria-label="Layer name"
                value={layer.name}
                use:focusAndSelect
                onblur={(e) => finishRename(layer.id, e.currentTarget.value, layer.name)}
                onkeydown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                  else if (e.key === "Escape") editing = null;
                }}
              />
            {:else}
              <button
                class="name"
                aria-pressed={active}
                title="Click to make active, double-click to rename"
                onclick={() => onSelect(layer.id)}
                ondblclick={() => (editing = layer.id)}
              >
                {layer.name}
              </button>
            {/if}
            <span class="count" title="Objects">{objectsOf(layer.shapes).length}</span>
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
          </div>
          {#if active}
            <div class="actions">
              <button aria-label="Rename layer" title="Rename layer" onclick={() => (editing = layer.id)}>
                <Pencil size={14} aria-hidden="true" />
              </button>
              <button aria-label="Move layer up" title="Move up" disabled={index === doc.layers.length - 1} onclick={() => onMove(layer.id, 1)}>
                <ArrowUp size={14} aria-hidden="true" />
              </button>
              <button aria-label="Move layer down" title="Move down" disabled={index === 0} onclick={() => onMove(layer.id, -1)}>
                <ArrowDown size={14} aria-hidden="true" />
              </button>
              <button class="remove" aria-label="Delete layer" title="Delete layer" onclick={() => onRemove(layer.id)}>
                <Trash2 size={14} aria-hidden="true" />
              </button>
            </div>
          {/if}
          {#if expanded[layer.id]}
            <ul class="objects">
              {#each objectsOf(layer.shapes) as { shape, members }, position (shape.id)}
                <li class:picked={members.some((member) => selectedIds.includes(member.id))}>
                  <button class="object" onclick={() => onPickShape(shape.id)}>{shapeLabel(shape, position)}</button>
                </li>
              {:else}
                <li class="empty">No objects</li>
              {/each}
            </ul>
          {/if}
        </li>
      {/each}
    </ul>
  </aside>
{/if}

<style>
  .layers {
    position: absolute;
    top: var(--space-sm);
    right: var(--space-sm);
    width: 264px;
    max-height: calc(100% - 2 * var(--space-sm));
    overflow-y: auto;
    padding: var(--space-xs);
    border: var(--rule-hair) solid var(--color-rule);
    border-radius: var(--radius-card);
    background: var(--color-paper);
  }

  .layers-reopen {
    position: absolute;
    top: var(--space-sm);
    right: var(--space-sm);
    width: 36px;
    padding: 0;
    background: var(--color-paper);
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-bottom: var(--space-2xs);
  }

  .header-actions {
    display: flex;
    gap: 2px;
  }

  h3 {
    margin: 0;
    font-size: var(--text-sm);
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .layer-list {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .layer {
    border-radius: var(--radius-card);
  }

  .layer.active {
    background: var(--color-accent-soft);
  }

  .layer.hidden .name {
    opacity: 0.5;
  }

  .main,
  .actions {
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 2px;
  }

  .actions {
    justify-content: flex-end;
    padding-top: 0;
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

  .name,
  .rename {
    flex: 1;
    min-width: 0;
  }

  .name:hover {
    background: transparent;
  }

  .name {
    overflow: hidden;
    justify-content: flex-start;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 500;
  }

  .layer.active .name {
    font-weight: 700;
  }

  .count {
    min-width: 1.5ch;
    text-align: right;
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
    color: var(--color-muted);
  }

  button {
    padding: 2px 4px;
    border-color: transparent;
  }

  button.on {
    background: var(--color-accent-soft);
    color: var(--color-accent-soft-ink);
  }

  .remove:hover {
    color: var(--color-error);
  }

  .objects {
    max-height: 160px;
    margin: 0 2px 2px 28px;
    overflow-y: auto;
  }

  .object {
    width: 100%;
    justify-content: flex-start;
    font-size: var(--text-sm);
  }

  .picked {
    border-radius: var(--radius-card);
    background: var(--color-paper);
    font-weight: 700;
  }

  .empty {
    padding: 2px 4px;
    color: var(--color-muted);
    font-size: var(--text-sm);
  }
</style>
