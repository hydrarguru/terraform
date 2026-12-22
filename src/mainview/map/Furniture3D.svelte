<script lang="ts">
  import { onMount } from "svelte";
  import { Copy, Move3d, Rotate3d, Scaling, RotateCcw, RotateCw, Trash2, X } from "@lucide/svelte";
  import type { MapDocument } from "../../core/map/vector";
  import type { FurnitureType } from "../../core/map/interior";
  import type { TransformControlsMode } from "three/addons/controls/TransformControls.js";
  import { duplicateFurniture, deleteFurniture, furnitureIds, interiorLayerAt, moveFurniture, placeFurniture } from "../../core/map/furniture";
  import { transformShapes } from "../../core/map/ops";
  import type { createScene3d } from "./scene3d";
  import FurnitureBar from "./FurnitureBar.svelte";

  let { scene, canvas, doc, onCommit, onSelect, freeMove }: {
    scene: ReturnType<typeof createScene3d>;
    canvas: HTMLCanvasElement;
    doc: MapDocument;
    onCommit: (doc: MapDocument) => void;
    onSelect: (ids: string[]) => void;
    freeMove: boolean;
  } = $props();

  const modes = [
    { mode: "translate", label: "Move (G)", icon: Move3d },
    { mode: "rotate", label: "Rotate (T)", icon: Rotate3d },
    { mode: "scale", label: "Scale (S)", icon: Scaling },
  ] as const;
  let mode = $state<TransformControlsMode>("translate");
  $effect(() => scene.setGizmoMode(mode));

  const hints = {
    translate: "Drag an arrow or the selection",
    rotate: "Drag a ring to rotate · R to turn 45°",
    scale: "Drag a handle to scale · Center scales all axes",
  };

  let placing = $state<FurnitureType | null>(null);
  let turn = $state(0);
  $effect(() => scene.turnGhost(turn));
  let selected = $state.raw<string[]>([]);
  const pieces = $derived(selected.map(id => furnitureIds(doc, id)).filter(parts => parts.length));
  const roots = $derived(pieces.map(parts => parts[0]!));
  const ids = $derived(pieces.flat());
  $effect(() => scene.setPlacement(placing));
  const layer = $derived(doc.layers.find(l => l.visible && !l.locked && l.shapes.some(s => s.part)));
  let drag = $state.raw<{
    pointer: number;
    gizmo: boolean;
    base: MapDocument;
    x: number;
    y: number;
    clientX: number;
    clientY: number;
  }>();

  $effect(() => {
    scene.selectFurniture(freeMove ? [] : roots);
  });

  $effect(() => {
    if (drag && (drag.base !== doc || freeMove)) cancelDrag();
    if (freeMove || !layer) placing = null;
  });

  $effect(() => {
    canvas.style.cursor = drag ? "grabbing" : placing ? "crosshair" : "";
    canvas.style.setProperty("--cursor", !drag && placing ? "var(--cursor-crosshair)" : "");
  });

  function select(next: string[], parts?: string[]) {
    selected = next;
    onSelect(parts ?? ids);
  }

  function choose(type: FurnitureType) {
    if (drag) return;
    select([]);
    placing = placing === type ? null : type;
    turn = 0;
    canvas.focus();
  }

  function cancelDrag() {
    if (!drag) return;
    if (canvas.hasPointerCapture(drag.pointer)) canvas.releasePointerCapture(drag.pointer);
    if (drag.gizmo) scene.cancelGizmo();
    drag = undefined;
    scene.previewMove(0, 0);
  }

  export function cancelEdit() {
    if (drag) cancelDrag();
    else if (placing) placing = null;
    else if (selected.length) select([]);
    else return false;
    return true;
  }

  function start(event: PointerEvent) {
    if (freeMove || event.button !== 0 || !event.isPrimary || drag) return;
    const { clientX, clientY } = event;
    const gizmo = !event.shiftKey && !placing && ids.length > 0 && scene.startGizmo(clientX, clientY);
    const point = gizmo ? { x: 0, y: 0 } : scene.ground(clientX, clientY);
    if (!point) return;
    if (!placing && !gizmo) {
      const hit = scene.pick(clientX, clientY);
      const id = furnitureIds(doc, hit)[0];
      if (event.shiftKey && id) {
        select(roots.includes(id) ? roots.filter(root => root !== id) : [...roots, id]);
        event.stopImmediatePropagation();
        canvas.focus();
        return;
      }
      if (!id) {
        if (!event.shiftKey) select([]);
        return;
      }
      if (!roots.includes(id)) select([id]);
    }
    event.stopImmediatePropagation();
    event.preventDefault();
    canvas.focus();
    canvas.setPointerCapture(event.pointerId);
    drag = { gizmo, pointer: event.pointerId, base: doc, ...point, clientX, clientY };
  }

  function offset(event: PointerEvent) {
    if (!drag || drag.pointer !== event.pointerId || drag.base !== doc) return;
    const point = scene.ground(event.clientX, event.clientY);
    if (!point) return;
    const moved = Math.hypot(event.clientX - drag.clientX, event.clientY - drag.clientY) >= 3;
    return { point, dx: moved ? point.x - drag.x : 0, dy: moved ? point.y - drag.y : 0 };
  }

  function preview(event: PointerEvent) {
    if (placing) {
      scene.positionGhost(event.clientX, event.clientY);
      return;
    }
    if (!drag || drag.gizmo) {
      if (!freeMove && !placing && (!drag || drag.pointer === event.pointerId)) scene.hoverGizmo(event.clientX, event.clientY);
      return;
    }
    const delta = offset(event);
    if (delta && !placing) scene.previewMove(delta.dx, delta.dy);
  }

  function finish(event: PointerEvent) {
    if (!drag || drag.pointer !== event.pointerId) return;
    if (drag.gizmo) {
      const next = drag.base === doc ? scene.finishGizmo(doc) : doc;
      cancelDrag();
      if (next !== doc) onCommit(next);
      return;
    }
    const delta = offset(event);
    cancelDrag();
    if (!delta || document.elementFromPoint(event.clientX, event.clientY) !== canvas) return;
    if (placing) {
      const placed = placeFurniture(doc, interiorLayerAt(doc, delta.point) ?? layer, placing, delta.point, turn);
      if (placed) onCommit(placed.doc);
    } else if (ids.length && (delta.dx || delta.dy)) {
      onCommit(moveFurniture(doc, ids, delta.dx, delta.dy));
    }
  }

  function rotate(direction: number) {
    if (!ids.length || drag) return;
    onCommit(transformShapes(doc, ids, { angle: direction * Math.PI / 4 }));
    canvas.focus();
  }

  function setMode(next: TransformControlsMode) {
    if (drag) return;
    mode = next;
    canvas.focus();
  }

  function duplicate() {
    if (drag || !roots.length) return;
    const copy = duplicateFurniture(doc, roots);
    if (!copy) return;
    onCommit(copy.doc);
    select(copy.roots, copy.shapeIds);
    canvas.focus();
  }

  function remove() {
    if (drag || !roots.length) return;
    const next = deleteFurniture(doc, roots);
    if (next !== doc) onCommit(next);
    select([]);
    canvas.focus();
  }

  function shortcut(event: KeyboardEvent) {
    if (event.altKey || freeMove || drag) return;
    const key = event.key.toLowerCase();
    if (placing && key === "r" && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      turn += (event.shiftKey ? -1 : 1) * Math.PI / 4;
      return;
    }
    if (!ids.length) return;
    if (key === "d" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      if (!event.repeat) duplicate();
      return;
    }
    if (key === "delete" || key === "backspace") {
      event.preventDefault();
      remove();
      return;
    }
    if (event.ctrlKey || event.metaKey) return;
    if (key === "r") rotate(event.shiftKey ? -1 : 1);
    else if (key === "g") setMode("translate");
    else if (key === "t") setMode("rotate");
    else if (key === "s") setMode("scale");
    else return;
    event.preventDefault();
  }

  onMount(() => {
    const listeners = new AbortController();
    const options = { signal: listeners.signal, capture: true };
    canvas.addEventListener("pointerdown", start, options);
    canvas.addEventListener("pointermove", preview, options);
    canvas.addEventListener("pointerleave", () => scene.positionGhost(), options);
    canvas.addEventListener("pointerup", finish, options);
    canvas.addEventListener("lostpointercapture", cancelDrag, options);
    canvas.addEventListener("pointercancel", cancelDrag, options);
    canvas.addEventListener("keydown", shortcut, options);
    window.addEventListener("blur", cancelDrag, options);
    return () => listeners.abort();
  });
</script>

{#if !freeMove}
  <div class="furnish">
    {#if layer}
      <div class="rail">
        <FurnitureBar vertical type={placing} onChange={choose} />
        {#if placing}
          <button title="Cancel (Esc)" aria-label="Cancel placement" onclick={cancelEdit}><X size={16} /></button>
        {/if}
      </div>
    {/if}
    {#if ids.length}
      <div class="rail" role="group" aria-label="Edit furniture">
        {#each modes as tool (tool.mode)}
          {@const Icon = tool.icon}
          <button title={tool.label} aria-label={tool.label} aria-pressed={mode === tool.mode} onclick={() => setMode(tool.mode)}><Icon size={17} /></button>
        {/each}
        <hr />
        <button title="Rotate left 45° (Shift+R)" aria-label="Rotate left 45°" onclick={() => rotate(-1)}><RotateCcw size={16} /></button>
        <button title="Rotate right 45° (R)" aria-label="Rotate right 45°" onclick={() => rotate(1)}><RotateCw size={16} /></button>
        <hr />
        <button title="Duplicate (⌘/Ctrl+D)" aria-label="Duplicate furniture" onclick={duplicate}><Copy size={16} /></button>
        <button title="Delete (Backspace)" aria-label="Delete furniture" onclick={remove}><Trash2 size={16} /></button>
        <button title="Deselect (Esc)" aria-label="Cancel furniture edit" onclick={cancelEdit}><X size={16} /></button>
      </div>
    {/if}
  </div>
  <span role="status">
    {#if !layer}
      Show and unlock an interior layer in 2D to edit
    {:else if placing}
      Click to place {placing} · R to turn 45° · Esc to finish
    {:else if ids.length}
      {roots.length} selected · {hints[mode]} · Shift-click to toggle
    {:else}
      Choose furniture · Shift-click to select multiple
    {/if}
  </span>
{/if}

<style>
  .furnish {
    position: absolute;
    top: var(--space-sm);
    left: var(--space-sm);
    max-height: calc(100% - 2 * var(--space-sm));
    overflow-y: auto;
    display: flex;
    align-items: flex-start;
    gap: 6px;
  }

  .rail, span {
    border: var(--rule-hair) solid var(--color-rule);
    border-radius: 20px;
    background: var(--color-paper);
    color: var(--color-ink-2);
    font-size: var(--text-sm);
  }

  .rail {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    padding: 4px;
  }

  span {
    position: absolute;
    bottom: var(--space-sm);
    padding: 6px var(--space-md);
    pointer-events: none;
  }

  button { width: 36px; padding: 0; border-color: transparent; }
  button[aria-pressed="true"] { background: var(--color-accent-soft); color: var(--color-accent-soft-ink); }
  hr { width: 24px; margin: 2px 0; border: 0; border-top: 1px solid var(--color-rule); }
</style>
