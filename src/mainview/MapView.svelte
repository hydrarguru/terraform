<script lang="ts">
  import { onMount } from "svelte";
  import { type Camera, type ChunkCoord, chunkKey, clampZoom, visibleChunks } from "../core/camera";
  import { type ChunkPayload, type MapInfo, base64ToBytes, bytesToBase64 } from "../core/chunk";
  import type { Preset } from "../core/terrain";
  import { paint, smooth } from "../core/brush";
  import { api } from "./api";
  import { LruCache } from "./chunkCache";
  import { heightsToRgba, thumbnailRgba } from "./chunkRender";
  import { isAddableSlot } from "./chunkTools";
  import { createMapLoader } from "./mapLoader";
  import MapPanel from "./MapPanel.svelte";
  import { createDebouncedSaver, createUndoStack } from "./strokes";
  import { generateInWorker } from "./terrainWorker";
  import type { Tool } from "./MapPanel.svelte";
  import SidebarToggle from "./SidebarToggle.svelte";

  let { sidebarOpen, onToggleSidebar }: { sidebarOpen: boolean; onToggleSidebar: () => void } =
    $props();

  const FULL_DETAIL_MIN_PX = 128;
  const FULL_CACHE_CAPACITY = 400;
  const THUMB_CACHE_CAPACITY = 20000;
  const THUMB_SIZE = 8;
  const REQUEST_MARGIN = 1;
  const OVERLAY_MIN_PX = 24;
  const BRUSH_STRENGTH = 20;
  const SAVE_DELAY_MS = 500;
  const CLICK_TOLERANCE_PX = 4;

  let canvas: HTMLCanvasElement;
  let stage: HTMLDivElement;
  let map = $state<MapInfo | null>(null);
  let indexKeys = new Set<string>();
  let camera: Camera = { x: 0, y: 0, zoom: 2 };
  let viewport = { width: 1, height: 1 };
  let frame = 0;
  let drag: { x: number; y: number; startX: number; startY: number } | null = null;
  let selection = $state<{ coord: ChunkCoord; chunk: ChunkPayload | null } | null>(null);
  let busy = $state(false);
  let failure = $state<string | null>(null);
  let tool = $state<Tool>("pan");
  let radius = $state(6);
  let canUndo = $state(false);
  let editing: { coord: ChunkCoord; heights: Uint8Array } | null = null;
  let stroking = false;
  const undo = createUndoStack();
  const saver = createDebouncedSaver(persist, SAVE_DELAY_MS);

  const fulls = new LruCache<HTMLCanvasElement>(FULL_CACHE_CAPACITY);
  const thumbs = new LruCache<HTMLCanvasElement>(THUMB_CACHE_CAPACITY);

  const chunkSize = () => map?.chunkSize ?? 64;
  const seaLevel = () => map?.seaLevel ?? 128;

  function bitmap(rgba: Uint8ClampedArray, size: number) {
    const element = document.createElement("canvas");
    element.width = element.height = size;
    element.getContext("2d")!.putImageData(new ImageData(rgba as Uint8ClampedArray<ArrayBuffer>, size, size), 0, 0);
    return element;
  }

  const buildThumb = (payload: ChunkPayload) =>
    bitmap(thumbnailRgba(base64ToBytes(payload.heights), chunkSize(), seaLevel()), THUMB_SIZE);

  const buildFullFromHeights = (heights: Uint8Array) =>
    bitmap(heightsToRgba(heights, seaLevel()), chunkSize());

  const buildFull = (payload: ChunkPayload) => buildFullFromHeights(base64ToBytes(payload.heights));

  const loader = createMapLoader({
    capacity: FULL_CACHE_CAPACITY,
    readChunks: (coords) => api.readChunks({ coords }),
    onFetched: (coord, payload) => thumbs.set(chunkKey(coord), buildThumb(payload)),
  });
  loader.onLoaded(() => schedule());

  function schedule() {
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      draw();
    });
  }

  const inIndex = (coords: ChunkCoord[]) => coords.filter((c) => indexKeys.has(chunkKey(c)));

  function requestVisible(detailed: boolean) {
    const near = inIndex(visibleChunks(camera, viewport, chunkSize(), REQUEST_MARGIN));
    const centerX = camera.x + viewport.width / camera.zoom / 2;
    const centerY = camera.y + viewport.height / camera.zoom / 2;
    const distance = (c: ChunkCoord) =>
      Math.hypot((c.x + 0.5) * chunkSize() - centerX, (c.y + 0.5) * chunkSize() - centerY);
    const wanted = detailed
      ? near
      : near.filter((c) => {
          const payload = loader.get(c);
          if (payload && !thumbs.has(chunkKey(c))) thumbs.set(chunkKey(c), buildThumb(payload));
          return !thumbs.has(chunkKey(c));
        });
    loader.request(wanted.sort((a, b) => distance(a) - distance(b)));
  }

  function draw() {
    const ctx = canvas.getContext("2d")!;
    const ratio = window.devicePixelRatio || 1;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = getComputedStyle(stage).getPropertyValue("--color-paper-2") || "#222";
    ctx.fillRect(0, 0, viewport.width, viewport.height);
    const size = chunkSize() * camera.zoom;
    const detailed = size >= FULL_DETAIL_MIN_PX;
    ctx.imageSmoothingEnabled = !detailed;
    for (const coord of inIndex(visibleChunks(camera, viewport, chunkSize()))) {
      const key = chunkKey(coord);
      const left = Math.round((coord.x * chunkSize() - camera.x) * camera.zoom);
      const top = Math.round((coord.y * chunkSize() - camera.y) * camera.zoom);
      const width = Math.round((coord.x * chunkSize() - camera.x) * camera.zoom + size) - left;
      const height = Math.round((coord.y * chunkSize() - camera.y) * camera.zoom + size) - top;
      let image: HTMLCanvasElement | undefined;
      if (detailed) {
        const payload = loader.get(coord);
        image = fulls.get(key) ?? (payload ? buildFull(payload) : undefined);
        if (image && payload && !fulls.has(key)) fulls.set(key, image);
      } else {
        image = thumbs.get(key);
      }
      if (image) ctx.drawImage(image, left, top, width, height);
      else {
        ctx.fillStyle = "rgba(128,128,128,0.25)";
        ctx.fillRect(left, top, width, height);
      }
    }
    drawOverlays(ctx, size);
    requestVisible(detailed);
  }

  const screenRect = (coord: ChunkCoord, size: number) => ({
    left: Math.round((coord.x * chunkSize() - camera.x) * camera.zoom),
    top: Math.round((coord.y * chunkSize() - camera.y) * camera.zoom),
    size: Math.round(size),
  });

  function drawOverlays(ctx: CanvasRenderingContext2D, size: number) {
    if (size >= OVERLAY_MIN_PX) {
      ctx.strokeStyle = "rgba(255,255,255,0.6)";
      ctx.fillStyle = "rgba(255,255,255,0.8)";
      ctx.font = `${Math.min(32, size / 3)}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.setLineDash([6, 4]);
      for (const coord of visibleChunks(camera, viewport, chunkSize())) {
        if (!isAddableSlot(coord, indexKeys)) continue;
        const rect = screenRect(coord, size);
        ctx.strokeRect(rect.left + 2.5, rect.top + 2.5, rect.size - 5, rect.size - 5);
        ctx.fillText("+", rect.left + rect.size / 2, rect.top + rect.size / 2);
      }
      ctx.setLineDash([]);
    }
    if (selection) {
      const rect = screenRect(selection.coord, size);
      ctx.strokeStyle = "#ffd54a";
      ctx.lineWidth = 3;
      ctx.strokeRect(rect.left + 1.5, rect.top + 1.5, rect.size - 3, rect.size - 3);
      ctx.lineWidth = 1;
    }
  }

  function resize() {
    const rect = stage.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    viewport = { width: Math.max(1, rect.width), height: Math.max(1, rect.height) };
    canvas.width = Math.round(viewport.width * ratio);
    canvas.height = Math.round(viewport.height * ratio);
    camera.zoom = clampZoom(camera.zoom, viewport, chunkSize());
    schedule();
  }

  function onWheel(event: WheelEvent) {
    event.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    const worldX = camera.x + px / camera.zoom;
    const worldY = camera.y + py / camera.zoom;
    camera.zoom = clampZoom(camera.zoom * Math.exp(-event.deltaY * 0.0015), viewport, chunkSize());
    camera.x = worldX - px / camera.zoom;
    camera.y = worldY - py / camera.zoom;
    schedule();
  }

  const worldAt = (event: { clientX: number; clientY: number }) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: camera.x + (event.clientX - rect.left) / camera.zoom,
      y: camera.y + (event.clientY - rect.top) / camera.zoom,
    };
  };

  function insideEditedChunk(point: { x: number; y: number }) {
    if (!editing) return false;
    const left = editing.coord.x * chunkSize();
    const top = editing.coord.y * chunkSize();
    return (
      point.x >= left && point.x < left + chunkSize() && point.y >= top && point.y < top + chunkSize()
    );
  }

  function applyBrush(point: { x: number; y: number }) {
    if (!editing) return;
    const stroke = {
      cx: point.x - editing.coord.x * chunkSize() - 0.5,
      cy: point.y - editing.coord.y * chunkSize() - 0.5,
      radius,
      chunkSize: chunkSize(),
    };
    editing.heights =
      tool === "smooth"
        ? smooth(editing.heights, stroke)
        : paint(editing.heights, {
            ...stroke,
            delta: tool === "raise" ? BRUSH_STRENGTH : -BRUSH_STRENGTH,
          });
    fulls.set(chunkKey(editing.coord), buildFullFromHeights(editing.heights));
    saver.schedule();
    schedule();
  }

  function loadEditing(coord: ChunkCoord, payload: ChunkPayload | null) {
    editing = payload ? { coord, heights: base64ToBytes(payload.heights) } : null;
    undo.clear();
    canUndo = false;
  }

  async function persist() {
    if (!editing || selection?.chunk == null) return;
    const { coord, heights } = editing;
    const chunk: ChunkPayload = {
      ...selection.chunk,
      painted: true,
      heights: bytesToBase64(heights),
    };
    try {
      await api.saveChunk({ coord, chunk });
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error);
      return;
    }
    setIndex({
      ...map!,
      chunks: map!.chunks.map((c) => (chunkKey(c) === chunkKey(coord) ? { ...c, painted: true } : c)),
    });
    selection = { coord, chunk };
    refreshChunk(coord, chunk);
  }

  async function closePanel() {
    await saver.flush();
    selection = null;
    editing = null;
    undo.clear();
    canUndo = false;
    schedule();
  }

  async function undoStroke() {
    const previous = undo.pop();
    if (!previous || !editing) return;
    editing.heights = previous;
    canUndo = undo.size > 0;
    fulls.set(chunkKey(editing.coord), buildFullFromHeights(previous));
    schedule();
    saver.schedule();
  }

  function onKeyDown(event: KeyboardEvent) {
    const typing = event.target instanceof HTMLElement && /INPUT|SELECT|TEXTAREA/.test(event.target.tagName);
    if (typing || !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "z") return;
    event.preventDefault();
    void undoStroke();
  }

  function onPointerDown(event: PointerEvent) {
    const point = worldAt(event);
    if (tool !== "pan" && insideEditedChunk(point)) {
      undo.push(editing!.heights);
      canUndo = true;
      stroking = true;
      applyBrush(point);
      canvas.setPointerCapture(event.pointerId);
      return;
    }
    drag = { x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent) {
    if (stroking) {
      const point = worldAt(event);
      if (insideEditedChunk(point)) applyBrush(point);
      return;
    }
    if (!drag) return;
    camera.x -= (event.clientX - drag.x) / camera.zoom;
    camera.y -= (event.clientY - drag.y) / camera.zoom;
    drag = { ...drag, x: event.clientX, y: event.clientY };
    schedule();
  }

  function onPointerUp(event: PointerEvent) {
    if (stroking) {
      stroking = false;
      void saver.flush();
      return;
    }
    const wasClick =
      drag !== null &&
      Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < CLICK_TOLERANCE_PX;
    drag = null;
    if (!wasClick) return;
    const rect = canvas.getBoundingClientRect();
    const cell = {
      x: camera.x + (event.clientX - rect.left) / camera.zoom,
      y: camera.y + (event.clientY - rect.top) / camera.zoom,
    };
    void select({ x: Math.floor(cell.x / chunkSize()), y: Math.floor(cell.y / chunkSize()) });
  }

  async function select(coord: ChunkCoord) {
    await saver.flush();
    failure = null;
    if (indexKeys.has(chunkKey(coord))) {
      const chunk = loader.get(coord) ?? (await api.readChunks({ coords: [coord] }))[0] ?? null;
      selection = { coord, chunk };
      loadEditing(coord, chunk);
    } else if (isAddableSlot(coord, indexKeys)) {
      selection = { coord, chunk: null };
      loadEditing(coord, null);
    } else {
      selection = null;
      loadEditing(coord, null);
    }
    schedule();
  }

  function refreshChunk(coord: ChunkCoord, payload: ChunkPayload) {
    const key = chunkKey(coord);
    thumbs.set(key, buildThumb(payload));
    fulls.delete(key);
    loader.put(coord, payload);
  }

  async function generate(coord: ChunkCoord, preset: Preset, seed: number) {
    busy = true;
    failure = null;
    try {
      const heights = await generateInWorker({ ...coord, seed, preset, chunkSize: chunkSize() });
      const chunk: ChunkPayload = { preset, seed, painted: false, heights: bytesToBase64(heights) };
      await api.saveChunk({ coord, chunk });
      if (!indexKeys.has(chunkKey(coord))) {
        setIndex({ ...map!, chunks: [...map!.chunks, { ...coord, painted: false }] });
      }
      refreshChunk(coord, chunk);
      selection = { coord, chunk };
      loadEditing(coord, chunk);
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error);
    } finally {
      busy = false;
    }
  }

  async function removeSelected() {
    if (!selection) return;
    const { coord } = selection;
    busy = true;
    try {
      await api.removeChunk({ coord });
      setIndex({ ...map!, chunks: map!.chunks.filter((c) => chunkKey(c) !== chunkKey(coord)) });
      thumbs.delete(chunkKey(coord));
      fulls.delete(chunkKey(coord));
      loader.put(coord, null);
      selection = null;
      loadEditing(coord, null);
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error);
    } finally {
      busy = false;
    }
  }

  function setIndex(info: MapInfo) {
    map = info;
    indexKeys = new Set(info.chunks.map(chunkKey));
  }

  function centerOn(coord: ChunkCoord) {
    const half = chunkSize() / 2;
    camera.x = coord.x * chunkSize() + half - viewport.width / camera.zoom / 2;
    camera.y = coord.y * chunkSize() + half - viewport.height / camera.zoom / 2;
  }

  onMount(() => {
    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    resize();
    void api.mapInfo({}).then((info) => {
      setIndex(info);
      centerOn(info.chunks[0] ?? { x: 0, y: 0 });
      schedule();
    });
    window.addEventListener("keydown", onKeyDown);
    return () => {
      void saver.flush();
      window.removeEventListener("keydown", onKeyDown);
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  });
</script>

<div class="entry-bar">
  <SidebarToggle open={sidebarOpen} onToggle={onToggleSidebar} />
  <h2 class="map-title">Map</h2>
</div>
<div class="map-stage" bind:this={stage}>
  <canvas
    bind:this={canvas}
    onwheel={onWheel}
    onpointerdown={onPointerDown}
    onpointermove={onPointerMove}
    onpointerup={onPointerUp}
    onpointercancel={() => (drag = null)}
  ></canvas>
  {#if map && map.chunks.length === 0 && !selection}
    <p class="hint map-empty">This world has no map yet. Click the square to add the first chunk.</p>
  {/if}
  {#if selection}
    {#key chunkKey(selection.coord)}
      <MapPanel
        coord={selection.coord}
        chunk={selection.chunk}
        defaultSeed={map?.seed ?? 1}
        {busy}
        bind:tool
        bind:radius
        {canUndo}
        onUndo={undoStroke}
        error={failure}
        onAdd={(preset, seed) => generate(selection!.coord, preset, seed)}
        onRegenerate={(preset, seed) => generate(selection!.coord, preset, seed)}
        onRemove={removeSelected}
        onClose={closePanel}
      />
    {/key}
  {/if}
</div>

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
    display: block;
    width: 100%;
    height: 100%;
    cursor: grab;
    touch-action: none;
  }

  canvas:active {
    cursor: grabbing;
  }

  .map-empty {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: start center;
    margin: var(--space-lg) 0 0;
    pointer-events: none;
  }
</style>
