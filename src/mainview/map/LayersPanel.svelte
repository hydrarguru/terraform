<script lang="ts">
  import { cubicOut } from "svelte/easing";
  import { fade, fly } from "svelte/transition";
  import {
    ArrowDown,
    ArrowUp,
    ChevronRight,
    Contrast,
    Layers,
    Lock,
    LockOpen,
    PanelRightClose,
    Palette,
    Pencil,
    Plus,
    Trash2,
  } from "@lucide/svelte";
  import EyeIcon from "../ui/EyeIcon.svelte";
  import { type MapDocument, type Shape, layerColor } from "../../core/map/vector";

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
    onReorder,
    onRemove,
    onPickShape,
    renamingShapeId = $bindable(),
    onRenameShapes,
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
    onReorder: (id: string, toIndex: number) => void;
    onRemove: (id: string) => void;
    onPickShape: (id: string) => void;
    selectedIds: string[];
    renamingShapeId: string | null;
    onRenameShapes: (ids: string[], name: string) => void;
  } = $props();

  let expanded = $state<Record<string, boolean>>({});
  let editing = $state<string | null>(null);
  let editingObject = $state<string | null>(null);

  $effect(() => {
    if (!renamingShapeId) return;
    const layer = doc.layers.find((candidate) => candidate.shapes.some((shape) => shape.id === renamingShapeId));
    const object = layer && objectsOf(layer.shapes).find(({ members }) => members.some((member) => member.id === renamingShapeId));
    if (layer && object) {
      expanded[layer.id] = true;
      editingObject = object.shape.id;
    }
    renamingShapeId = null;
  });

  const DRAG_THRESHOLD = 4;
  let pressed: { id: string; x: number; y: number } | null = null;
  let dragId = $state<string | null>(null);
  let dropAt = $state<{ id: string; above: boolean } | null>(null);
  let swallowClick = false;

  function pressLayer(event: PointerEvent, layer: { id: string; locked: boolean }) {
    const onField = (event.target as Element).closest("input");
    if (event.button !== 0 || layer.locked || editing === layer.id || onField) return;
    pressed = { id: layer.id, x: event.clientX, y: event.clientY };
  }

  function dragLayer(event: PointerEvent) {
    if (!pressed) return;
    if (!dragId && Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) < DRAG_THRESHOLD) return;
    dragId = pressed.id;
    const row = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-layer-id]");
    if (!row) {
      dropAt = null;
      return;
    }
    const rect = row.getBoundingClientRect();
    dropAt = { id: row.dataset.layerId!, above: event.clientY < rect.top + rect.height / 2 };
  }

  function releaseLayer() {
    if (dragId) {
      swallowClick = true;
      setTimeout(() => (swallowClick = false));
      finishDrag();
    }
    pressed = dragId = dropAt = null;
  }

  function finishDrag() {
    const target = dropAt;
    const id = dragId;
    if (!id || !target || id === target.id) return;
    const from = doc.layers.findIndex((layer) => layer.id === id);
    const targetIndex = doc.layers.findIndex((layer) => layer.id === target.id);
    const toIndex = targetIndex - (from < targetIndex ? 1 : 0) + (target.above ? 1 : 0);
    if (toIndex !== from) onReorder(id, toIndex);
  }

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

  function finishObjectRename(members: Shape[], name: string, current: string) {
    if (editingObject === null) return;
    editingObject = null;
    onRenameShapes(members.map((member) => member.id), name.trim() === current ? "" : name);
  }

  function autoLabel(shape: Shape, position: number) {
    const kind = shape.role === "sea" ? "Sea" : shape.role === "lake" ? "Lake" : shape.role === "contour" ? "Contour" : shape.closed ? "Land" : "Path";
    return `${kind} ${position + 1}`;
  }

  const shapeLabel = (shape: Shape, position: number) => shape.name ?? autoLabel(shape, position);
</script>

<svelte:window onpointermove={dragLayer} onpointerup={releaseLayer} onpointercancel={releaseLayer} />

{#if !open}
  <button class="layers-reopen" transition:fade={{ duration: 120 }} aria-label="Show layers" title="Show layers (K)" aria-keyshortcuts="K" onclick={onToggleOpen}>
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
        <button aria-label="Hide layers" title="Hide layers (K)" aria-keyshortcuts="K" onclick={onToggleOpen}>
          <PanelRightClose size={14} aria-hidden="true" />
        </button>
      </span>
    </header>
    <ul class="layer-list" onclickcapture={(event) => swallowClick && event.stopPropagation()}>
      {#each topFirst as { layer, index } (layer.id)}
        {@const active = layer.id === activeLayerId}
        <li
          class="layer"
          class:active
          class:hidden={!layer.visible}
          class:dragging={dragId === layer.id}
          class:drop-above={dropAt?.id === layer.id && dropAt.above}
          class:drop-below={dropAt?.id === layer.id && !dropAt.above}
          style:--layer-color={layerColor(layer, index)}
          data-layer-id={layer.id}
        >
          <div class="main" role="group" onpointerdown={(event) => pressLayer(event, layer)}>
            <button
              class="chevron"
              aria-label={expanded[layer.id] ? "Hide layer objects" : "Show layer objects"}
              aria-expanded={!!expanded[layer.id]}
              onclick={() => (expanded[layer.id] = !expanded[layer.id])}
            >
              <ChevronRight size={14} aria-hidden="true" />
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
              <EyeIcon open={layer.visible} />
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
              <button aria-label="Move layer up" title="Move up" disabled={layer.locked || index === doc.layers.length - 1} onclick={() => onMove(layer.id, 1)}>
                <ArrowUp size={14} aria-hidden="true" />
              </button>
              <button aria-label="Move layer down" title="Move down" disabled={layer.locked || index === 0} onclick={() => onMove(layer.id, -1)}>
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
                  {#if editingObject === shape.id}
                    <input
                      class="rename"
                      aria-label="Object name"
                      value={shapeLabel(shape, position)}
                      use:focusAndSelect
                      onblur={(e) => finishObjectRename(members, e.currentTarget.value, autoLabel(shape, position))}
                      onkeydown={(e) => {
                        if (e.key === "Enter") e.currentTarget.blur();
                        else if (e.key === "Escape") editingObject = null;
                      }}
                    />
                  {:else}
                    <button class="object" onclick={() => onPickShape(shape.id)} ondblclick={() => (editingObject = shape.id)}>
                      {shapeLabel(shape, position)}
                    </button>
                    <button class="object-rename" aria-label="Rename object" title="Rename object" onclick={() => (editingObject = shape.id)}>
                      <Pencil size={12} aria-hidden="true" />
                    </button>
                  {/if}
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
    min-height: 0;
    overflow-y: auto;
    pointer-events: auto;
    padding: var(--space-xs);
    border: var(--rule-hair) solid var(--color-rule);
    border-radius: var(--radius-card);
    background: var(--color-paper);
  }

  .layers-reopen {
    align-self: flex-end;
    width: 36px;
    pointer-events: auto;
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

  .layer {
    position: relative;
  }

  .main {
    user-select: none;
  }

  .layer.dragging {
    opacity: 0.4;
  }

  .layer.drop-above::before,
  .layer.drop-below::after {
    content: "";
    position: absolute;
    left: 4px;
    right: 4px;
    height: 2px;
    border-radius: 1px;
    background: var(--color-ink);
    pointer-events: none;
  }

  .layer.drop-above::before {
    top: -2px;
  }

  .layer.drop-below::after {
    bottom: -2px;
  }

  .layer.active {
    background: color-mix(in srgb, var(--layer-color) 20%, var(--color-paper));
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

  .rename:focus-visible {
    outline: none;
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

  .chevron:hover {
    background: color-mix(in srgb, var(--layer-color) 14%, transparent);
  }

  .chevron :global(svg) {
    transition: transform 150ms ease;
  }

  .chevron[aria-expanded="true"] :global(svg) {
    transform: rotate(90deg);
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

  .objects li {
    display: flex;
    align-items: center;
    border-radius: 8px;
  }

  .objects li:hover {
    background: color-mix(in srgb, var(--layer-color) 14%, transparent);
  }

  .objects .rename {
    flex: 1;
    min-width: 0;
  }

  .object,
  .object-rename {
    border-color: transparent;
    border-radius: 8px;
  }

  .object:hover,
  .object-rename:hover {
    background: transparent;
  }

  .object-rename {
    flex: none;
    opacity: 0;
    transition: opacity 120ms ease;
  }

  .objects li:hover .object-rename,
  .picked .object-rename,
  .object-rename:focus-visible {
    opacity: 1;
  }

  .object {
    flex: 1;
    min-width: 0;
    width: 100%;
    justify-content: flex-start;
    font-size: var(--text-sm);
  }

  .objects li.picked {
    background: color-mix(in srgb, var(--layer-color) 24%, transparent);
  }

  .picked .object {
    font-weight: 700;
  }

  .empty {
    padding: 2px 4px;
    color: var(--color-muted);
    font-size: var(--text-sm);
  }
</style>
