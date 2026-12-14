<script lang="ts">
  import { onMount } from "svelte";
  import type { Anchor, MapDocument, Shape } from "../core/vector";
  import { emptyDocument, newId } from "../core/vector";
  import { createHistory } from "../core/history";
  import {
    type AnchorPart,
    addLayer,
    addShape,
    deleteAnchor,
    findShape,
    moveAnchorPart,
    moveShape,
    removeLayer,
    removeShape,
    renameLayer,
    reorderLayer,
    setLayerFlag,
    updateShape,
  } from "../core/ops";
  import { type PenState, penDrag, penFinish, penPress, penUndo } from "../core/pen";
  import { pickAnchorPart, pickShape, selectableIds } from "../core/pick";
  import { parseSvg, serializeSvg } from "../core/svg";
  import { type Camera, type Viewport, panBy, screenToWorld, zoomAt } from "../core/viewCamera";
  import type { Preset } from "../core/terrain";
  import { api } from "./api";
  import { createDebouncedSaver } from "./debounce";
  import { drawOverlay } from "./overlayRenderer";
  import { createSceneRenderer } from "./sceneRenderer";
  import GenerateDialog from "./GenerateDialog.svelte";
  import { generateInWorker } from "./generateWorker";
  import LayersPanel from "./LayersPanel.svelte";
  import PropertiesBar, { type StylePatch } from "./PropertiesBar.svelte";
  import SidebarToggle from "./SidebarToggle.svelte";
  import Toolbar, { type Tool } from "./Toolbar.svelte";

  type Point = { x: number; y: number };
  type AnchorRef = { shapeId: string; index: number; part: AnchorPart };
  type Drag =
    | { kind: "pan"; x: number; y: number }
    | { kind: "move"; start: Point; base: MapDocument; ids: string[] }
    | { kind: "anchor"; base: MapDocument; ref: AnchorRef; grab: Point }
    | { kind: "marquee"; start: Point; end: Point; additive: boolean; base: string[] }
    | { kind: "pen" };

  let { sidebarOpen, onToggleSidebar }: { sidebarOpen: boolean; onToggleSidebar: () => void } =
    $props();

  const SAVE_DELAY_MS = 1000;
  const WHEEL_SENSITIVITY = 0.0015;
  const PICK_PIXELS = 6;
  const PEN_CLOSE_PIXELS = 8;
  const TOOL_KEYS: Record<string, Tool> = { v: "select", a: "direct", p: "pen", h: "hand" };

  let sceneCanvas: HTMLCanvasElement;
  let overlayCanvas: HTMLCanvasElement;
  let stage: HTMLDivElement;
  const initial = emptyDocument();
  let doc = $state.raw<MapDocument>(initial);
  let tool = $state<Tool>("select");
  let selectedIds = $state.raw<string[]>([]);
  let selectedAnchor = $state.raw<AnchorRef | null>(null);
  let pen = $state.raw<PenState>(null);
  let activeLayerId = $state(initial.layers[0]!.id);
  let style = $state({ fill: "#6a9a55", stroke: "#2d4a28", strokeWidth: 2 });
  let generating = $state(false);
  let loading = $state(true);
  let saveError = $state<string | null>(null);

  let camera: Camera = { x: 0, y: 0, zoom: 1 };
  let viewport: Viewport = { width: 1, height: 1 };
  let cursor: Point | null = null;
  let history = createHistory(initial);
  let drag: Drag | null = null;
  let spaceHeld = false;
  let frame = 0;
  let sceneDirty = false;
  let overlayDirty = false;

  const renderer = createSceneRenderer();

  const saver = createDebouncedSaver(async () => {
    try {
      await api.writeMapSvg({ svg: serializeSvg(doc) });
      saveError = null;
    } catch (error) {
      saveError = error instanceof Error ? error.message : String(error);
    }
  }, SAVE_DELAY_MS);

  function invalidate(scene: boolean) {
    sceneDirty ||= scene;
    overlayDirty = true;
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      const ratio = window.devicePixelRatio || 1;
      if (sceneDirty) {
        const background = getComputedStyle(stage).getPropertyValue("--color-paper-2").trim() || "#222";
        renderer.draw(sceneCanvas.getContext("2d")!, camera, viewport, ratio, background);
      }
      if (overlayDirty) {
        drawOverlay(overlayCanvas.getContext("2d")!, {
          camera,
          viewport,
          ratio,
          selected: selectedIds.flatMap((id) => findShape(doc, id)?.shape ?? []),
          showAnchors: tool === "direct",
          selectedAnchor,
          pen,
          cursor: tool === "pen" ? cursor : null,
          marquee: drag?.kind === "marquee" ? drag : null,
        });
      }
      sceneDirty = overlayDirty = false;
    });
  }

  function apply(next: MapDocument) {
    doc = next;
    renderer.setDocument(next);
    selectedIds = selectedIds.filter((id) => findShape(next, id));
    if (selectedAnchor && !findShape(next, selectedAnchor.shapeId)) selectedAnchor = null;
    if (!next.layers.some((layer) => layer.id === activeLayerId)) activeLayerId = next.layers[0]!.id;
    invalidate(true);
    saver.schedule();
  }

  function commit(next: MapDocument) {
    history.commit(next);
    apply(next);
  }

  const firstSelected = $derived(selectedIds.length > 0 ? (findShape(doc, selectedIds[0]!)?.shape ?? null) : null);

  function restyle(patch: StylePatch) {
    style = { ...style, ...Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== null)) };
    commit(selectedIds.reduce((next, id) => updateShape(next, id, (shape) => ({ ...shape, ...patch })), doc));
  }

  function removeLayerAndActivateNeighbour(layerId: string) {
    const index = doc.layers.findIndex((layer) => layer.id === layerId);
    const next = removeLayer(doc, layerId);
    if (next === doc) return;
    if (layerId === activeLayerId) activeLayerId = next.layers[Math.min(index, next.layers.length - 1)]!.id;
    commit(next);
  }

  function moveLayer(layerId: string, delta: 1 | -1) {
    const index = doc.layers.findIndex((layer) => layer.id === layerId);
    commit(reorderLayer(doc, layerId, index + delta));
  }

  async function generate(params: { preset: Preset; seed: number; size: number }) {
    const layer = activeLayer();
    if (!layer || layer.locked) throw new Error("Select an unlocked layer first.");
    const origin = screenToWorld(camera, viewport.width / 2, viewport.height / 2);
    const shapes = await generateInWorker({ ...params, origin });
    commit(shapes.reduce((next, shape) => addShape(next, layer.id, shape), doc));
    selectedIds = shapes.map((shape) => shape.id);
  }

  function undo() {
    if (pen) {
      pen = penUndo(pen);
      invalidate(false);
      return;
    }
    const previous = history.undo();
    if (previous) apply(previous);
  }

  function redo() {
    if (pen) return;
    const next = history.redo();
    if (next) apply(next);
  }

  function resize() {
    const rect = stage.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    const first = viewport.width === 1 && viewport.height === 1;
    viewport = { width: Math.max(1, rect.width), height: Math.max(1, rect.height) };
    for (const canvas of [sceneCanvas, overlayCanvas]) {
      canvas.width = Math.round(viewport.width * ratio);
      canvas.height = Math.round(viewport.height * ratio);
    }
    if (first) camera = { ...camera, x: -viewport.width / 2, y: -viewport.height / 2 };
    invalidate(true);
  }

  const screenPoint = (event: { clientX: number; clientY: number }) => {
    const rect = overlayCanvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const worldPoint = (event: { clientX: number; clientY: number }): Point => {
    const screen = screenPoint(event);
    return screenToWorld(camera, screen.x, screen.y);
  };

  const tolerance = () => PICK_PIXELS / camera.zoom;

  function pickAt(point: Point): string | null {
    const reach = tolerance();
    const candidates = renderer.query({
      minX: point.x - reach,
      minY: point.y - reach,
      maxX: point.x + reach,
      maxY: point.y + reach,
    });
    return pickShape(doc, candidates, point.x, point.y, reach);
  }

  const activeLayer = () => doc.layers.find((layer) => layer.id === activeLayerId);

  function addDrawnShape(anchors: Anchor[], closed: boolean) {
    const shape: Shape = {
      id: newId(),
      anchors,
      closed,
      fill: closed ? style.fill : null,
      stroke: style.stroke,
      strokeWidth: style.strokeWidth,
    };
    commit(addShape(doc, activeLayerId, shape));
    selectedIds = [shape.id];
  }

  function finishPen() {
    const anchors = penFinish(pen);
    pen = null;
    if (anchors) addDrawnShape(anchors, false);
    else invalidate(false);
  }

  function partPosition(anchor: Anchor, part: AnchorPart): Point {
    if (part === "in") return { x: anchor.x + anchor.inX, y: anchor.y + anchor.inY };
    if (part === "out") return { x: anchor.x + anchor.outX, y: anchor.y + anchor.outY };
    return { x: anchor.x, y: anchor.y };
  }

  function pressSelect(point: Point, additive: boolean) {
    const id = pickAt(point);
    if (!id) {
      if (!additive) selectedIds = [];
      selectedAnchor = null;
      drag = { kind: "marquee", start: point, end: point, additive, base: selectedIds };
      invalidate(false);
      return;
    }
    if (additive) {
      selectedIds = selectedIds.includes(id) ? selectedIds.filter((s) => s !== id) : [...selectedIds, id];
    } else if (!selectedIds.includes(id)) {
      selectedIds = [id];
    }
    selectedAnchor = null;
    drag = { kind: "move", start: point, base: doc, ids: selectedIds };
    invalidate(false);
  }

  function pressDirect(point: Point) {
    for (const shapeId of selectedIds) {
      const shape = findShape(doc, shapeId)?.shape;
      const hit = shape && pickAnchorPart(shape, point.x, point.y, tolerance());
      if (!shape || !hit) continue;
      const position = partPosition(shape.anchors[hit.index]!, hit.part);
      selectedAnchor = { shapeId, ...hit };
      drag = {
        kind: "anchor",
        base: doc,
        ref: selectedAnchor,
        grab: { x: position.x - point.x, y: position.y - point.y },
      };
      invalidate(false);
      return;
    }
    const id = pickAt(point);
    selectedIds = id ? [id] : [];
    selectedAnchor = null;
    invalidate(false);
  }

  function pressPen(point: Point) {
    const layer = activeLayer();
    if (!layer || layer.locked || !layer.visible) return;
    const result = penPress(pen, point, PEN_CLOSE_PIXELS / camera.zoom);
    if (result.closed) {
      pen = null;
      addDrawnShape(result.closed, true);
      return;
    }
    pen = result.state;
    drag = { kind: "pen" };
    invalidate(false);
  }

  function onPointerDown(event: PointerEvent) {
    if (event.button === 2) return;
    overlayCanvas.setPointerCapture(event.pointerId);
    if (tool === "hand" || spaceHeld || event.button === 1) {
      drag = { kind: "pan", x: event.clientX, y: event.clientY };
      return;
    }
    const point = worldPoint(event);
    if (tool === "select") pressSelect(point, event.shiftKey);
    else if (tool === "direct") pressDirect(point);
    else pressPen(point);
  }

  function marqueeSelection({ start, end, additive, base }: { start: Point; end: Point; additive: boolean; base: string[] }) {
    const hits = selectableIds(
      doc,
      renderer.query({
        minX: Math.min(start.x, end.x),
        minY: Math.min(start.y, end.y),
        maxX: Math.max(start.x, end.x),
        maxY: Math.max(start.y, end.y),
      }),
    );
    return additive ? [...new Set([...base, ...hits])] : hits;
  }

  function onPointerMove(event: PointerEvent) {
    const point = worldPoint(event);
    cursor = point;
    if (!drag) {
      if (tool === "pen" && pen) invalidate(false);
      return;
    }
    if (drag.kind === "pan") {
      camera = panBy(camera, event.clientX - drag.x, event.clientY - drag.y);
      drag = { kind: "pan", x: event.clientX, y: event.clientY };
      invalidate(true);
    } else if (drag.kind === "move") {
      const { start, base, ids } = drag;
      const dx = point.x - start.x;
      const dy = point.y - start.y;
      apply(ids.reduce((next, id) => updateShape(next, id, (shape) => moveShape(shape, dx, dy)), base));
    } else if (drag.kind === "marquee") {
      drag = { ...drag, end: point };
      selectedIds = marqueeSelection(drag);
      invalidate(false);
    } else if (drag.kind === "anchor") {
      const { base, ref, grab } = drag;
      apply(
        updateShape(base, ref.shapeId, (shape) =>
          moveAnchorPart(shape, ref.index, ref.part, point.x + grab.x, point.y + grab.y),
        ),
      );
    } else {
      pen = penDrag(pen, point);
      invalidate(false);
    }
  }

  function onPointerUp() {
    if (drag && (drag.kind === "move" || drag.kind === "anchor") && doc !== drag.base) {
      history.commit(doc);
    }
    const wasMarquee = drag?.kind === "marquee";
    drag = null;
    if (wasMarquee) invalidate(false);
  }

  function onWheel(event: WheelEvent) {
    event.preventDefault();
    const screen = screenPoint(event);
    camera = zoomAt(camera, screen.x, screen.y, Math.exp(-event.deltaY * WHEEL_SENSITIVITY));
    invalidate(true);
  }

  function deleteSelection() {
    if (selectedAnchor && tool === "direct") {
      const { shapeId, index } = selectedAnchor;
      const shape = findShape(doc, shapeId)?.shape;
      if (!shape) return;
      const trimmed = deleteAnchor(shape, index);
      selectedAnchor = null;
      commit(trimmed ? updateShape(doc, shapeId, () => trimmed) : removeShape(doc, shapeId));
      return;
    }
    if (selectedIds.length === 0) return;
    commit(selectedIds.reduce((next, id) => removeShape(next, id), doc));
  }

  function onKeyDown(event: KeyboardEvent) {
    const target = event.target;
    if (target instanceof HTMLElement && /INPUT|SELECT|TEXTAREA/.test(target.tagName)) return;
    const modifier = event.metaKey || event.ctrlKey;
    const key = event.key.toLowerCase();
    if (modifier && key === "z") {
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
    } else if (modifier && key === "y") {
      event.preventDefault();
      redo();
    } else if (modifier) {
      return;
    } else if (key === " ") {
      event.preventDefault();
      spaceHeld = true;
    } else if (key === "delete" || key === "backspace") {
      event.preventDefault();
      deleteSelection();
    } else if (key === "escape") {
      pen = null;
      selectedIds = [];
      selectedAnchor = null;
      invalidate(false);
    } else if (key === "enter" && pen) {
      finishPen();
    } else if (TOOL_KEYS[key]) {
      setTool(TOOL_KEYS[key]);
    }
  }

  function onKeyUp(event: KeyboardEvent) {
    if (event.key === " ") spaceHeld = false;
  }

  function setTool(next: Tool) {
    if (tool === "pen" && next !== "pen" && pen) finishPen();
    tool = next;
    invalidate(false);
  }

  onMount(() => {
    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    resize();
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    void api
      .readMapSvg({})
      .then((text) => {
        const loaded = text === null ? emptyDocument() : parseSvg(text);
        history = createHistory(loaded);
        doc = loaded;
        activeLayerId = loaded.layers[0]!.id;
        renderer.setDocument(loaded);
      })
      .catch((error) => {
        saveError = error instanceof Error ? error.message : String(error);
      })
      .finally(() => {
        loading = false;
        invalidate(true);
      });
    return () => {
      void saver.flush();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  });
</script>

<div class="entry-bar">
  <SidebarToggle open={sidebarOpen} onToggle={onToggleSidebar} />
  <h2 class="map-title">Map</h2>
  <button onclick={() => (generating = true)}>Generate island</button>
  {#if saveError}<span class="error" role="alert">Could not save the map: {saveError}</span>{/if}
</div>
<div class="map-stage" bind:this={stage}>
  <canvas class="scene" bind:this={sceneCanvas}></canvas>
  <canvas
    class="overlay tool-{tool}"
    bind:this={overlayCanvas}
    onwheel={onWheel}
    onpointerdown={onPointerDown}
    onpointermove={onPointerMove}
    onpointerup={onPointerUp}
    onpointercancel={onPointerUp}
    ondblclick={() => tool === "pen" && finishPen()}
  ></canvas>
  <Toolbar {tool} onChange={setTool} />
  {#if firstSelected}<PropertiesBar shape={firstSelected} onChange={restyle} />{/if}
  <LayersPanel
    {doc}
    {activeLayerId}
    onSelect={(id) => (activeLayerId = id)}
    onAdd={() => commit(addLayer(doc, `Layer ${doc.layers.length + 1}`))}
    onRename={(id, name) => commit(renameLayer(doc, id, name))}
    onToggle={(id, flag, value) => commit(setLayerFlag(doc, id, flag, value))}
    onMove={moveLayer}
    onRemove={removeLayerAndActivateNeighbour}
  />
  {#if loading}<p class="hint map-loading">Loading map</p>{/if}
</div>
{#if generating}<GenerateDialog onGenerate={generate} onClose={() => (generating = false)} />{/if}

<style>
  .map-title {
    margin: 0;
    font-size: var(--text-md);
  }

  .map-stage {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: hidden;
  }

  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    touch-action: none;
  }

  .scene {
    pointer-events: none;
  }

  .tool-select,
  .tool-direct {
    cursor: default;
  }

  .tool-pen {
    cursor: crosshair;
  }

  .tool-hand {
    cursor: grab;
  }

  .map-loading {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    margin: 0;
    pointer-events: none;
  }
</style>
