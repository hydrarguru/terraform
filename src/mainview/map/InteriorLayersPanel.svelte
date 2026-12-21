<script lang="ts">
  import { ChevronRight, Lock, LockOpen, Pencil } from "@lucide/svelte";
  import EyeIcon from "../ui/EyeIcon.svelte";
  import { type MapDocument, type Shape, layerColor } from "../../core/map/vector";

  let {
    doc,
    activeLayerId,
    onSelect,
    onToggle,
    selectedIds,
    onPick,
    onRenameShapes,
    onRename,
    renamingShapeId,
    onRenameHandled,
  }: {
    doc: MapDocument;
    activeLayerId: string;
    onSelect: (id: string) => void;
    onToggle: (id: string, flag: "visible" | "locked", value: boolean) => void;
    selectedIds: string[];
    onPick: (id: string) => void;
    onRenameShapes: (ids: string[], name: string) => void;
    onRename: (id: string, name: string) => void;
    renamingShapeId: string | null;
    onRenameHandled: () => void;
  } = $props();

  let expanded = $state<Record<string, boolean>>({});
  let editingObject = $state<string | null>(null);
  let editingLayer = $state<string | null>(null);

  $effect(() => {
    if (!renamingShapeId) return;
    const layer = doc.layers.find((candidate) => candidate.shapes.some((shape) => shape.id === renamingShapeId));
    const object = layer && objectsOf(layer.shapes).find(({ members }) => members.some((member) => member.id === renamingShapeId));
    if (layer && object) {
      expanded[layer.id] = true;
      editingObject = object.shape.id;
    }
    onRenameHandled();
  });

  function finishLayerRename(id: string, name: string, current: string) {
    editingLayer = null;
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

  const label = (shape: Shape, position: number) => shape.name ?? `Object ${position + 1}`;

  function focusAndSelect(input: HTMLInputElement) {
    input.focus();
    input.select();
  }

  function finishRename(members: Shape[], name: string) {
    editingObject = null;
    onRenameShapes(members.map((member) => member.id), name);
  }

  const topFirst = $derived(doc.layers.map((layer, index) => ({ layer, index })).reverse());
</script>

<aside class="interior-layers" aria-label="Interior layers">
  <h3>Interior layers</h3>
  <ul>
    {#each topFirst as { layer, index } (layer.id)}
      <li class="layer" class:active={layer.id === activeLayerId} class:hidden={!layer.visible} style:--layer-color={layerColor(layer, index)}>
        <div class="row">
        {#if editingLayer === layer.id}
          <input
            class="rename layer-rename"
            aria-label="Layer name"
            value={layer.name}
            use:focusAndSelect
            onblur={(e) => finishLayerRename(layer.id, e.currentTarget.value, layer.name)}
            onkeydown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              else if (e.key === "Escape") editingLayer = null;
            }}
          />
        {:else}
          <button
            class="name"
            aria-expanded={!!expanded[layer.id]}
            title="Click to expand, double-click to rename"
            onclick={() => {
              onSelect(layer.id);
              expanded[layer.id] = !expanded[layer.id];
            }}
            ondblclick={() => (editingLayer = layer.id)}
          >
            <ChevronRight size={12} aria-hidden="true" />
            {layer.name}
          </button>
        {/if}
        <span class="count" title="Objects">{objectsOf(layer.shapes).length}</span>
        <button aria-label="Rename layer" title="Rename layer" onclick={() => (editingLayer = layer.id)}>
          <Pencil size={14} aria-hidden="true" />
        </button>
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
        {#if expanded[layer.id]}
          <ul class="objects">
            {#each objectsOf(layer.shapes) as { shape, members }, position (shape.id)}
              <li class:picked={members.some((member) => selectedIds.includes(member.id))}>
                {#if editingObject === shape.id}
                  <input
                    class="rename"
                    aria-label="Object name"
                    value={label(shape, position)}
                    use:focusAndSelect
                    onblur={(e) => finishRename(members, e.currentTarget.value)}
                    onkeydown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                      else if (e.key === "Escape") editingObject = null;
                    }}
                  />
                {:else}
                  <button class="object" title="Click to select, double-click to rename" onclick={() => onPick(shape.id)} ondblclick={() => (editingObject = shape.id)}>
                    {label(shape, position)}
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
    gap: var(--space-2xs);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .layer {
    overflow: hidden;
    border: var(--rule-hair) solid var(--layer-color);
    border-radius: var(--radius-card);
    background: color-mix(in srgb, var(--layer-color) 25%, var(--color-paper));
  }

  .row {
    display: flex;
    align-items: stretch;
  }

  .row > * {
    display: flex;
    align-items: center;
    padding: 2px var(--space-2xs);
    border: none;
    border-radius: 0;
    background: none;
  }

  .row button:hover {
    background: color-mix(in srgb, var(--layer-color) 15%, transparent);
  }

  .objects {
    max-height: 10rem;
    overflow-y: auto;
    margin: 0;
    padding: 0 0 var(--space-2xs);
    gap: 1px;
  }

  .name :global(svg) {
    flex: none;
    transition: transform 120ms;
  }

  .name[aria-expanded="true"] :global(svg) {
    transform: rotate(90deg);
  }

  .objects .object {
    display: flex;
    justify-content: flex-start;
    width: 100%;
    min-height: 0;
    padding: 2px var(--space-2xs) 2px var(--space-xs);
    border: none;
    border-radius: 0;
    background: none;
    text-align: left;
    font-size: var(--text-xs);
  }

  .objects .picked {
    background: color-mix(in srgb, var(--layer-color) 30%, var(--color-paper));
  }

  .objects .empty {
    font-size: var(--text-xs);
    color: var(--color-muted);
  }

  .rename {
    width: 100%;
    font-size: var(--text-xs);
  }

  .rename:focus-visible {
    outline: none;
  }

  .row > .layer-rename {
    flex: 1;
    min-width: 0;
    margin: 2px;
    font-size: var(--text-sm);
  }

  .layer.active {
    background: color-mix(in srgb, var(--layer-color) 50%, var(--color-paper));
  }

  .layer.hidden .name {
    opacity: 0.5;
  }

  .row > .name {
    padding-left: 2px;
  }

  .name {
    flex: 1;
    justify-content: flex-start;
    gap: var(--space-2xs);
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
