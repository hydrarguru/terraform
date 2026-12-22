<script lang="ts" module>
  import type { MapDocument as HostDocument } from "../../core/map/vector";

  export type MapHost = {
    doc: HostDocument;
    activeLayerId: string;
    view3d: boolean;
    commit: (next: HostDocument) => void;
    setActiveLayer: (id: string) => void;
    select: (ids: string[]) => void;
    selectedIds: string[];
    jump: (id: string) => void;
    pick: (id: string) => void;
    center: () => { x: number; y: number };
    renamingShapeId: string | null;
    renameHandled: () => void;
  };
</script>

<script lang="ts">
  import { type Snippet, onMount, untrack } from "svelte";
  import type { Anchor, MapDocument, Material, Shape } from "../../core/map/vector";
  import { LINE_KINDS, LINE_PRESETS, type LineKind, nextLineKind } from "../../core/map/lines";
  import { snapToPaths } from "../../core/map/snap";
  import { DEFAULT_MARKER_TYPE, type MarkerType, canHaveInterior, nextMarkerType } from "../../core/map/markerTypes";
  import { addMarker, findMarker, markersInShapes, moveMarker, pickMarker, removeMarker, shiftMarkers, updateMarker } from "../../core/map/markers";
  import type { EntryType } from "../../core/entries/entry";
  import type { EntrySummary } from "../../shared/api";
  import { emptyDocument, layerColor, newId } from "../../core/map/vector";
  import { createHistory } from "../../core/map/history";
  import { rollSeed } from "../../core/map/generate";
  import { mergeableShapes, unionShapes } from "../../core/map/merge";
  import { createSea } from "../../core/map/sea";
  import {
    type AnchorPart,
    addLayer,
    addShape,
    deleteAnchors,
    insertAnchor,
    addTopography,
    bandIdsOf,
    findShape,
    interiorEndpoint,
    bakeInterior,
    connectionLines,
    moveAnchorPart,
    moveAnchors,
    moveShape,
    removeLayer,
    removeShape,
    moveShapesToLayer,
    renameMap,
    replaceShapes,
    setLayerColor,
    renameLayer,
    renameShapes,
    reorderLayer,
    selectionBounds,
    ungroupShapes,
    selectionCenter,
    stretchShapes,
    doorFrame,
    setLayerFlag,
    transformShapes,
    setShapesLocked,
    setShapeLineKind,
    editMaterials,
    updateShape,
  } from "../../core/map/ops";
  import { interiorLayerAt, placeFurniture } from "../../core/map/furniture";
  import { FURNITURE_TYPES, type FurnitureType, drawnPart, nextFurnitureType } from "../../core/map/interior";
  import FurnitureBar from "./FurnitureBar.svelte";
  import { PRIMITIVE_KINDS, type PrimitiveKind, nextPrimitiveKind, primitiveAnchors } from "../../core/map/primitives";
  import { type PenState, penDrag, penFinish, penPress, penUndo } from "../../core/map/pen";
  import { materialTargets, anchorsInRect, nearestShapeCenter, pickAnchorPart, pickShape, selectableIds, shapeSelectionIds } from "../../core/map/pick";
  import { parseSvg, serializeSvg } from "../../core/map/svg";
  import { type Camera, type Viewport, MAX_ZOOM, centerOn, panBy, screenToWorld, viewBounds, zoomAt } from "../../core/geometry/viewCamera";
  import { Box, Dices, DoorOpen, Link2, Unlink, Layers, Lock, LockOpen, Map as MapIcon, MapPin, Merge, Mountain, Pencil, Redo2, Trash2, Undo2, Ungroup, Waves } from "@lucide/svelte";
  import GridMenu from "./GridMenu.svelte";
  import { cubicInOut } from "svelte/easing";
  import { Tween, prefersReducedMotion } from "svelte/motion";
  import { connectionAction, disconnectAction } from "./connectionMenu";
  import { generationAction } from "./generationMenu";
  import ContextMenu, { type MenuGroup, type MenuItem } from "../ui/ContextMenu.svelte";
  import { api } from "../state/api";
  import { createDebouncedSaver } from "../state/debounce";
  import { drawOverlay } from "./overlayRenderer";
  import { createSceneRenderer } from "./sceneRenderer";
  import { type CursorFill, type CursorMode, type GridSize, readShowGrid, saveShowGrid } from "../state/preferences";
  import { cursorStyle, handCursor } from "./cursors";
  import MaterialBrowser from "../dialogs/MaterialBrowser.svelte";
  import GenerateDialog from "../dialogs/GenerateDialog.svelte";
  import MarkerBar from "./MarkerBar.svelte";
  import DeleteMarkerDialog from "../dialogs/DeleteMarkerDialog.svelte";
  import TopographyDialog from "../dialogs/TopographyDialog.svelte";
  import MarkerDialog from "../dialogs/MarkerDialog.svelte";
  import MaterialsPanel from "./MaterialsPanel.svelte";
  import MarkersPanel from "./MarkersPanel.svelte";
  import OpenInteriorDialog from "../dialogs/OpenInteriorDialog.svelte";
  import MergeLayerDialog, { NEW_LAYER } from "../dialogs/MergeLayerDialog.svelte";
  import { type GenerateParams, generateInWorker } from "./generateWorker";
  import { copyClip, pasteClip } from "../../core/map/clipboard";
  import { getClip, setClip } from "../state/clipboard";
  import { ignoresGlobalShortcuts } from "../ui/keyboard";
  import LayersPanel from "./LayersPanel.svelte";
  import TransformBar from "./TransformBar.svelte";
  import PropertiesBar, { type StylePatch } from "./PropertiesBar.svelte";
  import { IS_MAC, shortcut } from "../state/shortcuts";
  import SidebarToggle from "../shell/SidebarToggle.svelte";
  import PathBar from "./PathBar.svelte";
  import ShapeBar from "./ShapeBar.svelte";
  import Scene3D from "./Scene3D.svelte";
  import { type Brush, adjustBrush, extendBrush, finishBrush, startBrush } from "./brush";
  import Toolbar, { type Tool } from "./Toolbar.svelte";
  import { PEN_CLOSE_PIXELS } from "./overlayRenderer";

  type Point = { x: number; y: number };
  type AnchorSelection = Record<string, number[]>;
  type AnchorHandle = { shapeId: string; index: number; part: "in" | "out" };
  type Drag =
    | { kind: "pan"; x: number; y: number }
    | { kind: "move"; start: Point; base: MapDocument; ids: string[]; markerIds: string[]; narrowTo?: string }
    | { kind: "anchor"; base: MapDocument; selection: AnchorSelection; handle: AnchorHandle | null; start: Point; grab: Point }
    | { kind: "anchorMarquee"; start: Point; end: Point; additive: boolean; base: AnchorSelection }
    | { kind: "marquee"; start: Point; end: Point; additive: boolean; base: string[] }
    | { kind: "rotate"; base: MapDocument; ids: string[]; pivot: Point; from: number }
    | { kind: "scale"; base: MapDocument; ids: string[]; pivot: Point; from: number }
    | { kind: "stretch"; base: MapDocument; ids: string[]; axis: "x" | "y"; fixed: number; from: number }
    | { kind: "marker"; base: MapDocument; id: string; grab: Point }
    | { kind: "shape"; base: MapDocument; start: Point; shape: Shape }
    | { kind: "pen"; offset: Point };

  let {
    sidebarOpen,
    onToggleSidebar,
    cursorMode,
    cursorFill,
    cursorColor,
    onLayerColor,
    gridSize,
    onGridSizeChange,
    entries,
    onOpenEntry,
    onCreateEntry,
    onDeleteEntry,
    mapName,
    onOpenMap,
    connectionSource = $bindable(null),
    onGenerateInterior,
    barStart,
    layersPane,
    hostDialogOpen = false,
    interior = false,
  }: {
    sidebarOpen: boolean;
    onToggleSidebar: () => void;
    cursorMode: CursorMode;
    cursorFill: CursorFill;
    cursorColor: string;
    onLayerColor: (color: string) => void;
    gridSize: GridSize;
    onGridSizeChange: (size: GridSize) => void;
    entries: EntrySummary[];
    onOpenEntry: (name: string) => void;
    onCreateEntry: (name: string, type: EntryType) => Promise<string | null>;
    onDeleteEntry: (name: string) => Promise<void>;
    mapName: string | null;
    onOpenMap: (name: string | null) => void;
    connectionSource?: string | null;
    onGenerateInterior?: (origin: Point) => void;
    barStart?: Snippet<[MapHost]>;
    layersPane?: Snippet<[MapHost]>;
    hostDialogOpen?: boolean;
    interior?: boolean;
  } = $props();

  const DEFAULT_NAME = "Map";
  // Fixed at mount: the parent remounts per map, and a flush on destroy must still hit this map's file.
  const mapFile = untrack(() => mapName) ?? undefined;
  const SAVE_DELAY_MS = 1000;
  const WHEEL_SENSITIVITY = 0.0015;
  const PICK_PIXELS = 6;
  const MARKER_PIXELS = 14;
  const TOOL_KEYS: Record<string, Tool> = {
    v: "select",
    a: "direct",
    p: "pen",
    b: "paint",
    r: "rotate",
    s: "scale",
    h: "hand",
  };
  const DEFAULT_TOOL: Tool = "hand";
  const RECENTER_ZOOM = 1.25;
  const FLY_MS = 600;
  const FLY_ZOOM = 1.5;
  const SNAP_RADIANS = Math.PI / 12;
  const MIN_SCALE = 0.01;

  let sceneCanvas: HTMLCanvasElement;
  let overlayCanvas: HTMLCanvasElement;
  let stage: HTMLDivElement;
  const initial = emptyDocument();
  let doc = $state.raw<MapDocument>(initial);
  let tool = $state<Tool>("select");
  let selectedIds = $state.raw<string[]>([]);
  let selectedAnchors = $state.raw<AnchorSelection>({});
  let selectedMarkerId = $state<string | null>(null);
  let shiftHeld = $state(false);
  let pathKind = $state<LineKind>(LINE_KINDS[0]);
  let markerType = $state<MarkerType>(DEFAULT_MARKER_TYPE);
  let furnitureType = $state<FurnitureType>(FURNITURE_TYPES[0]);
  let editingMarkerId = $state<string | null>(null);
  let deletingMarkerId = $state<string | null>(null);
  let primitiveKind = $state<PrimitiveKind>(PRIMITIVE_KINDS[0]);
  const drawingStroke = $derived(tool === "pen" || tool === "path");
  let pen = $state.raw<PenState>(null);
  let activeLayerId = $state(initial.layers[0]!.id);
  let style = $state({ fill: "#6a9a55", stroke: "#2d4a28", strokeWidth: 2 });
  let generating = $state<Point | null>(null);
  let mergeChoice = $state(false);
  let choosingInterior = $state(false);
  let choosingLevels = $state(false);
  let layersOpen = $state(true);
  let renamingShapeId = $state<string | null>(null);
  let showLayerColors = $state(false);
  let dimOthers = $state(false);
  let showMarkers = $state(true);
  let showGrid = $state(readShowGrid(localStorage));
  let showMarkerLabels = $state(true);
  let showLocked = $state(false);
  let menu = $state<(Point & { groups: MenuGroup[] }) | null>(null);
  let actionError = $state<string | null>(null);
  let loading = $state(true);
  let scene3d = $state.raw<ReturnType<typeof Scene3D>>();
  let view3d = $state(false);
  const canShow3d = $derived(doc.layers.some((layer) => layer.shapes.some((shape) => shape.anchors.length >= 2)));
  let browsingMaterials = $state(false);
  let saveError = $state<string | null>(null);

  let camera: Camera = { x: 0, y: 0, zoom: 1 };
  let viewport: Viewport = { width: 1, height: 1 };
  let cursor: Point | null = null;
  let menuWorld: Point = { x: 0, y: 0 };
  let history = createHistory(initial);
  let drag: Drag | null = null;
  let spaceHeld = false;
  let snapRotation = $state(false);
  let panning = $state(false);
  let spacePanned = false;
  let frame = 0;
  let flight = 0;
  let flightZooms: { from: number; to: number } | null = null;
  let sceneDirty = false;
  let overlayDirty = false;

  const renderer = createSceneRenderer(() => invalidate(true));

  const saver = createDebouncedSaver(async () => {
    try {
      await api.writeMapSvg({ svg: serializeSvg(doc), name: mapFile });
      saveError = null;
    } catch (error) {
      saveError = error instanceof Error ? error.message : String(error);
    }
  }, SAVE_DELAY_MS);

  export const flush = () => saver.flush();

  function layerOutlines() {
    if (!showLayerColors) return [];
    const inView = new Set(renderer.query(viewBounds(camera, viewport)));
    return doc.layers.flatMap((layer, index) =>
      layer.visible
        ? [
            {
              color: layerColor(layer, index),
              active: layer.id === activeLayerId,
              shapes: layer.shapes.filter((shape) => inView.has(shape.id)),
            },
          ]
        : [],
    );
  }

  function lockedInView() {
    if (!showLocked) return [];
    const inView = new Set(renderer.query(viewBounds(camera, viewport)));
    return doc.layers
      .filter((layer) => layer.visible)
      .flatMap((layer) => layer.shapes.filter((shape) => shape.locked && inView.has(shape.id)));
  }

  function visibleMarkers() {
    if (!showMarkers) return [];
    return doc.layers.flatMap((layer) =>
      layer.visible ? (layer.markers ?? []).map((marker) => ({ marker, selected: marker.id === selectedMarkerId })) : [],
    );
  }

  const connections = $derived(interior ? connectionLines(doc) : []);

  function paint() {
    if (view3d) return;
    const ratio = window.devicePixelRatio || 1;
    if (sceneDirty) {
      const background = getComputedStyle(stage).getPropertyValue("--color-paper-2").trim() || "#222";
      const focus = dimOthers ? doc.layers.findIndex((layer) => layer.id === activeLayerId) : -1;
      renderer.draw(
        sceneCanvas.getContext("2d")!,
        camera,
        viewport,
        ratio,
        background,
        focus >= 0 ? focus : null,
        materialPreview,
        brush,
      );
    }
    if (overlayDirty) {
      drawOverlay(overlayCanvas.getContext("2d")!, {
        camera,
        viewport,
        ratio,
        gridSpacing: showGrid && gridSize !== "off" ? Number(gridSize) : null,
        connections,
        layerOutlines: layerOutlines(),
        lockedShapes: lockedInView(),
        markers: visibleMarkers(),
        showMarkerLabels,
        selected: selectedIds.flatMap((id) => findShape(doc, id)?.shape ?? []),
        showSelectionOutline: !showLayerColors,
        emphasizeSelection: tool === "select",
        pivot: tool === "rotate" || tool === "scale" ? selectionCenter(doc, selectedIds) : null,
        showAnchors: tool === "direct",
        selectedAnchors,
        pen,
        penCanClose: tool === "pen",
        cursor: pen && cursor && drawingStroke ? strokePoint(cursor) : null,
        marquee: drag?.kind === "marquee" || drag?.kind === "anchorMarquee" ? drag : null,
      });
    }
    sceneDirty = overlayDirty = false;
  }

  function invalidate(scene: boolean) {
    sceneDirty ||= scene;
    overlayDirty = true;
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      paint();
    });
  }

  function apply(next: MapDocument) {
    doc = next;
    renderer.setDocument(next);
    selectedIds = selectedIds.filter((id) => findShape(next, id));
    if (selectedMarkerId && !findMarker(next, selectedMarkerId)) selectedMarkerId = null;
    if (Object.keys(selectedAnchors).some((id) => !findShape(next, id))) selectedAnchors = pruneAnchors(selectedAnchors, next);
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
    commit(selectedIds.reduce((next, id) => updateShape(next, id, (shape) => ({
      ...shape,
      ...patch,
      ...("fill" in patch && { material: undefined }),
      ...(shape.line && { fill: null }),
    })), doc));
  }

  function restyleLineKind(kind: LineKind | undefined) {
    const next = selectedIds.reduce((document, id) => setShapeLineKind(document, id, kind), doc);
    if (next !== doc) commit(next);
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

  function addSea(around?: Shape[]) {
    const layer = activeLayer();
    if (!layer || layer.locked) {
      actionError = "Select an unlocked layer first.";
      return;
    }
    actionError = null;
    const sea = createSea(doc, viewBounds(camera, viewport), around);
    commit(addShape(doc, layer.id, sea));
    selectedIds = [sea.id];
  }

  async function generate(params: Omit<GenerateParams, "origin">) {
    const layer = activeLayer();
    if (!layer || layer.locked) throw new Error("Select an unlocked layer first.");
    const origin = generating ?? screenToWorld(camera, viewport.width / 2, viewport.height / 2);
    const shapes = await generateInWorker({ ...params, origin });
    commit(shapes.reduce((next, shape) => addShape(next, layer.id, shape), doc));
    selectedIds = shapes.map((shape) => shape.id);
  }

  const host = $derived<MapHost>({
    doc,
    activeLayerId,
    view3d,
    commit,
    setActiveLayer: (id) => (activeLayerId = id),
    select: (ids) => (selectedIds = ids),
    selectedIds,
    jump: (id) => {
      const target = selectionCenter(doc, [id]);
      if (!target) return;
      cancelAnimationFrame(flight);
      camera = centerOn(camera, viewport, target);
      host.pick(id);
      invalidate(true);
    },
    pick: (id) => {
      activeLayerId = findShape(doc, id)?.layer.id ?? activeLayerId;
      selectedIds = shapeSelectionIds(doc, [id]);
      selectedAnchors = {};
      invalidate(false);
    },
    center: () => screenToWorld(camera, viewport.width / 2, viewport.height / 2),
    renamingShapeId,
    renameHandled: () => (renamingShapeId = null),
  });

  const selectedShapes = $derived(selectedIds.flatMap((id) => findShape(doc, id)?.shape ?? []));
  const lands = $derived(selectedShapes.filter((shape) => shape.closed && !shape.role));
  const lakes = $derived(selectedShapes.filter((shape) => shape.closed && shape.role === "lake"));
  const hasLocked = $derived(selectedShapes.some((shape) => shape.locked));
  const allLocked = $derived(selectedShapes.length > 0 && selectedShapes.every((shape) => shape.locked));
  const seas = $derived(selectedShapes.filter((shape) => shape.role === "sea"));
  const mergeSources = $derived(mergeableShapes(selectedShapes));
  const canMerge = $derived(mergeSources.length >= 2 && !mergeSources.some((shape) => shape.locked));
  const canRegenerate = $derived(
    selectedShapes.length > 0 && !hasLocked && selectedShapes.every((shape) => shape.terrain && shape.group),
  );

  function toggleLock() {
    if (selectedIds.length === 0) return;
    commit(setShapesLocked(doc, selectedIds, !allLocked));
  }

  const canAddTopography = $derived(
    lands.length > 0 && !lands.some((shape) => shape.locked),
  );

  function addTopographyToSelection(levels: number) {
    if (!canAddTopography) return;
    const next = addTopography(doc, lands.map((shape) => shape.id), levels);
    commit(next);
    selectedIds = shapeSelectionIds(next, selectedIds);
  }

  async function regenerateSelection() {
    if (!canRegenerate) return;
    const groups = new Set(selectedShapes.map((shape) => shape.group!));
    const created: string[] = [];
    actionError = null;
    try {
      for (const group of groups) {
        const members = doc.layers.flatMap((layer) =>
          layer.shapes.filter((shape) => shape.group === group).map((shape) => ({ layer, shape })),
        );
        const fresh = await generateInWorker({
          ...members[0]!.shape.terrain!,
          material: members.find(({ shape }) => !shape.role)?.shape.material,
          seed: rollSeed(),
        });
        const withoutOld = members.reduce((next, { shape }) => removeShape(next, shape.id), doc);
        commit(fresh.reduce((next, shape) => addShape(next, members[0]!.layer.id, shape), withoutOld));
        created.push(...fresh.map((shape) => shape.id));
      }
      selectedIds = created;
    } catch (error) {
      actionError = error instanceof Error ? error.message : String(error);
    }
  }

  function onDoubleClick(event: MouseEvent) {
    if (drawingStroke) {
      finishPen();
      return;
    }
    if (tool !== "select") return;
    const id = markerAt(worldPoint(event));
    const marker = id ? findMarker(doc, id)?.marker : null;
    if (!id || !marker) return;
    if (marker.entry && entries.some((entry) => entry.name === marker.entry)) onOpenEntry(marker.entry);
    else editingMarkerId = id;
  }

  function linkedEntry(entry: string | undefined): string | null {
    return entry && entries.some((known) => known.name === entry) ? entry : null;
  }

  function interiorEntry(markerId: string): string | null {
    const entry = findMarker(doc, markerId)?.marker.entry;
    return !mapFile && entry && entries.some((known) => known.name === entry && canHaveInterior(known.type)) ? entry : null;
  }

  function openMenu(event: MouseEvent) {
    event.preventDefault();
    if (pen) {
      menu = null;
      return;
    }
    const markerId = markerAt(worldPoint(event));
    if (markerId) {
      selectedMarkerId = markerId;
      selectedIds = [];
      invalidate(false);
      menu = {
        x: event.clientX,
        y: event.clientY,
        groups: [[
          { label: "Edit marker", icon: MapPin, run: () => (editingMarkerId = markerId) },
          ...(interiorEntry(markerId) ? [{ label: "Open interior map", icon: DoorOpen, run: () => onOpenMap(interiorEntry(markerId)!) }] : []),
          { label: "Delete", icon: Trash2, hint: DELETE_HINT, danger: true, run: deleteSelection },
        ]],
      };
      return;
    }
    const id = pickAt(worldPoint(event));
    if (id && !selectedIds.includes(id)) {
      selectedIds = shapeSelectionIds(doc, [id]);
      selectedAnchors = {};
      invalidate(false);
    }
    menuWorld = worldPoint(event);
    menu = { x: event.clientX, y: event.clientY, groups: menuGroups(id) };
  }

  const GRIP_FRAMES = 6;
  const grip = new Tween(0, { easing: cubicInOut });
  $effect(() => {
    void grip.set(panning ? 1 : 0, { duration: prefersReducedMotion.current ? 0 : 140 });
  });
  const gripFrame = $derived(Math.round(grip.current * GRIP_FRAMES) / GRIP_FRAMES);
  const hand = $derived(handCursor(gripFrame, cursorColor, cursorFill === "filled"));

  const overlayCursor = $derived.by(() => {
    if (cursorMode !== "custom") return panning ? "grabbing" : tool === "paint" ? "crosshair" : undefined;
    if (tool === "hand" || panning || gripFrame > 0) return hand;
    if (tool === "paint") return cursorStyle("paint", cursorColor, cursorFill === "filled");
    return cursorStyle(tool === "scale" && (shiftHeld || drag?.kind === "stretch") ? "stretch" : tool, cursorColor, cursorFill === "filled", markerType, furnitureType);
  });

  const singleObjectSelected = $derived(
    selectedShapes.length > 0 &&
      (selectedShapes.length === 1 ||
        selectedShapes.every((shape) => shape.group && shape.group === selectedShapes[0]!.group)),
  );

  const hasGroup = $derived(selectedShapes.some((shape) => shape.group));

  function ungroupSelection() {
    commit(ungroupShapes(doc, selectedIds));
  }

  function renameSelection() {
    layersOpen = true;
    renamingShapeId = selectedIds[0] ?? null;
  }

  const moveTargets = $derived(
    doc.layers
      .map((layer, index) => ({ layer, index }))
      .filter(({ layer }) => !selectedShapes.every((shape) => layer.shapes.includes(shape))),
  );

  function moveSelectionToLayer(layerId: string) {
    commit(moveShapesToLayer(doc, selectedIds, layerId));
  }

  const DELETE_HINT = IS_MAC ? shortcut(["Mod", "⌫"]) : "Del";

  function menuGroups(shapeId: string | null): MenuGroup[] {
    const generateHere: MenuItem = {
      ...generationAction(menuWorld, point => (generating = point), onGenerateInterior),
      icon: onGenerateInterior ? DoorOpen : Mountain,
    };
    const edit: MenuGroup = [
      { label: "Undo", icon: Undo2, hint: shortcut(["Mod", "Z"]), disabled: !history.canUndo && !pen, run: undo },
      { label: "Redo", icon: Redo2, hint: shortcut(["Mod", "Shift", "Z"]), disabled: !history.canRedo || !!pen, run: redo },
    ];
    if (!shapeId) return [edit, [generateHere, { label: "Generate sea", icon: Waves, disabled: interior, run: () => addSea() }]];
    const endpoint = interior && interiorEndpoint(doc, [shapeId]);
    const disconnect = endpoint && disconnectAction(doc, endpoint, commit);
    return [
      edit,
      [
        ...(endpoint ? [{
          icon: Link2,
          ...connectionAction(doc, connectionSource, endpoint, (id) => (connectionSource = id), commit),
        }] : []),
        ...(disconnect ? [{ icon: Unlink, ...disconnect }] : []),
        ...(interior ? [{
          label: "Bake selection",
          icon: Box,
          disabled: singleObjectSelected || hasLocked || selectedIds.some(id => findShape(doc, id)?.layer.locked),
          run: () => commit(bakeInterior(doc, selectedIds)),
        }] : []),
        generateHere,
        { label: "Generate sea around selection", icon: Waves, disabled: interior, run: () => addSea(selectedShapes) },
        { label: "Regenerate terrain", icon: Dices, disabled: interior || !canRegenerate, run: regenerateSelection },
        { label: "Add topography", icon: Layers, disabled: interior || !canAddTopography, run: () => (choosingLevels = true) },
        { label: "Merge", icon: Merge, hint: shortcut(["Mod", "J"]), disabled: !canMerge, run: mergeSelection },
        { label: allLocked ? "Unlock" : "Lock", icon: allLocked ? LockOpen : Lock, hint: shortcut(["Mod", "L"]), run: toggleLock },
        { label: "Rename", icon: Pencil, disabled: !singleObjectSelected, run: renameSelection },
        { label: "Ungroup", icon: Ungroup, disabled: !hasGroup || hasLocked, run: ungroupSelection },
      ],
      ...(moveTargets.length > 0
        ? [
            [{
              label: "Move to Layer",
              icon: Layers,
              disabled: hasLocked || moveTargets.every(({ layer }) => layer.locked),
              children: moveTargets.map(({ layer, index }) => ({
                label: layer.name,
                color: layerColor(layer, index),
                disabled: layer.locked,
                run: () => moveSelectionToLayer(layer.id),
              })),
            }],
          ]
        : []),
      [{ label: "Delete", icon: Trash2, hint: DELETE_HINT, danger: true, run: deleteSelection }],
    ];
  }

  const mergeSourceLayers = $derived(
    doc.layers.filter((layer) => layer.shapes.some((shape) => mergeSources.includes(shape))),
  );

  function mergeSelection() {
    if (!canMerge) return;
    if (mergeSourceLayers.length > 1) mergeChoice = true;
    else mergeInto(null);
  }

  function mergeInto(target: string | null) {
    let merged: Shape[];
    if (seas.length > 0) merged = unionShapes(seas);
    else if (lands.length > 0) merged = unionShapes(lands, lakes);
    else merged = unionShapes(lakes);
    const removeIds = [...mergeSources.map((shape) => shape.id), ...bandIdsOf(doc, mergeSources)];
    if (target === null) {
      commit(replaceShapes(doc, removeIds, merged));
    } else {
      const base = target === NEW_LAYER ? addLayer(doc, `Layer ${doc.layers.length + 1}`) : doc;
      const layerId = target === NEW_LAYER ? base.layers.at(-1)!.id : target;
      const without = removeIds.reduce(removeShape, base);
      commit(merged.reduce((next, shape) => addShape(next, layerId, shape), without));
    }
    selectedIds = merged.map((shape) => shape.id);
  }

  function undo() {
    if (!view3d && pen) {
      pen = penUndo(pen);
      invalidate(false);
      return;
    }
    const previous = history.undo();
    if (previous) apply(previous);
  }

  function redo() {
    if (!view3d && pen) return;
    const next = history.redo();
    if (next) apply(next);
  }

  $effect(() => {
    void [showLayerColors, showLocked, showMarkers, showMarkerLabels, showGrid, gridSize];
    invalidate(false);
  });

  $effect(() => {
    void [dimOthers, activeLayerId];
    invalidate(true);
  });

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
    sceneDirty = true;
    overlayDirty = true;
    paint();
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

  const defaultTileSize = $derived(interior ? 32 : 96);
  const textured = $derived(selectedShapes.filter(shape => shape.material && !shape.locked && !findShape(doc, shape.id)?.layer.locked));
  const tileSize = $derived(textured[0]?.material?.size);
  let diameter = $state(48);
  const sizeLabel = $derived(Math.round(diameter) + " px");
  let sizeTimer = $state<number>();

  function hideSize() {
    window.clearTimeout(sizeTimer);
    sizeTimer = undefined;
  }
  let opacity = $state(100);
  const opacityPercent = $derived(Math.round(opacity));
  let color = $state("#568053");
  let pigment = $state.raw<{ tile: string; title: string } | null>(null);
  let brushCenter = $state.raw<Point | null>(null);
  let brush: Brush | undefined;
  const paintIds = $derived(tool === "paint" ? materialTargets(doc, selectedIds, selectedIds[0] ?? null) : []);

  let materialDrag: { material: Material; image: HTMLImageElement } | undefined;
  let materialPreview = $state.raw<{ ids: Set<string>; material: Material; image: HTMLImageElement }>();

  function startMaterial(image: HTMLImageElement) {
    materialDrag = { image, material: {tile: image.src, size: defaultTileSize} };
  }

  function materialIds(event: PointerEvent) {
    if (view3d) {
      const hit = scene3d?.pick(event, (x, y) => pickShape(doc, renderer.query({
        minX: x, minY: y, maxX: x, maxY: y,
      }), x, y, 0));
      return materialTargets(doc, selectedIds, hit ?? null, interior);
    }
    if (document.elementFromPoint(event.clientX, event.clientY) !== overlayCanvas) return [];
    return materialTargets(doc, selectedIds, pickAt(worldPoint(event)));
  }

  function previewMaterial(event: PointerEvent) {
    if (!materialDrag) return;
    const ids = materialIds(event);
    if (ids.length === (materialPreview?.ids.size ?? 0) && ids.every(id => materialPreview?.ids.has(id))) return;
    materialPreview = ids.length ? { ...materialDrag, ids: new Set(ids) } : undefined;
    sceneDirty = true;
    paint();
  }

  function finishMaterial(event?: PointerEvent) {
    const material = materialDrag?.material;
    materialDrag = undefined;
    materialPreview = undefined;
    invalidate(true);
    if (!material || !event) return;
    const ids = materialIds(event);
    if (!ids.length) return;
    commit(editMaterials(doc, ids, material));
    if (!selectedIds.includes(ids[0]!)) {
      selectedIds = ids;
      selectedAnchors = {};
      selectedMarkerId = null;
    }
  }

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

  $effect(() => {
    const index = Math.max(
      0,
      doc.layers.findIndex((layer) => layer.id === activeLayerId),
    );
    onLayerColor(layerColor(doc.layers[index]!, index));
  });

  const activeLayer = () => doc.layers.find((layer) => layer.id === activeLayerId);

  function addDrawnShape(anchors: Anchor[], closed: boolean, line?: LineKind) {
    const { stroke, strokeWidth } = line ? LINE_PRESETS[line] : style;
    const fill = closed ? style.fill : null;
    const shape: Shape = {
      id: newId(),
      anchors,
      closed,
      fill,
      stroke,
      strokeWidth,
      ...(line && { line }),
      ...(interior && { part: drawnPart({ fill }) }),
    };
    commit(addShape(doc, activeLayerId, shape));
    selectedMarkerId = null;
    selectedAnchors = {};
    selectedIds = [shape.id];
  }

  function finishPen() {
    const anchors = penFinish(pen);
    pen = null;
    const layer = activeLayer();
    if (anchors && layer?.visible && !layer.locked) {
      addDrawnShape(anchors, false, tool === "path" ? pathKind : undefined);
    } else invalidate(false);
  }

  function partPosition(anchor: Anchor, part: AnchorPart): Point {
    if (part === "in") return { x: anchor.x + anchor.inX, y: anchor.y + anchor.inY };
    if (part === "out") return { x: anchor.x + anchor.outX, y: anchor.y + anchor.outY };
    return { x: anchor.x, y: anchor.y };
  }

  function pressMarkerTool(point: Point) {
    const layer = doc.layers.find((candidate) => candidate.id === activeLayerId);
    if (!layer || layer.locked || !layer.visible) return;
    const added = addMarker(doc, layer.id, point.x, point.y, markerType);
    selectedMarkerId = added.id;
    selectedIds = [];
    commit(added.doc);
    editingMarkerId = added.id;
  }

  function pressFurnitureTool(point: Point) {
    const layer = interiorLayerAt(doc, point) ?? activeLayer();
    const placed = placeFurniture(doc, layer, furnitureType, point);
    if (!placed) return;
    commit(placed.doc);
    selectFurniture(placed.ids);
  }

  function selectFurniture(ids: string[]) {
    selectedIds = ids;
    selectedMarkerId = null;
    selectedAnchors = {};
  }

  function markerAt(point: Point): string | null {
    if (!showMarkers) return null;
    return pickMarker(doc, point.x, point.y, MARKER_PIXELS / camera.zoom);
  }

  function pressSelect(point: Point, additive: boolean) {
    const markerId = markerAt(point);
    if (markerId) {
      const { marker } = findMarker(doc, markerId)!;
      selectedMarkerId = markerId;
      selectedIds = [];
      selectedAnchors = {};
      drag = { kind: "marker", base: doc, id: markerId, grab: { x: marker.x - point.x, y: marker.y - point.y } };
      invalidate(false);
      return;
    }
    selectedMarkerId = null;
    const id = pickAt(point);
    if (!id) {
      if (!additive) selectedIds = [];
      selectedAnchors = {};
      drag = { kind: "marquee", start: point, end: point, additive, base: selectedIds };
      invalidate(false);
      return;
    }
    const group = shapeSelectionIds(doc, [id]);
    if (additive) {
      selectedIds = selectedIds.includes(id)
        ? selectedIds.filter((s) => !group.includes(s))
        : [...new Set([...selectedIds, ...group])];
    } else if (!selectedIds.includes(id)) {
      selectedIds = group;
    }
    selectedAnchors = {};
    const narrowTo =
      !additive && selectedIds.length > 1 && findShape(doc, id)?.shape.role === "contour" ? id : undefined;
    drag = {
      kind: "move",
      start: point,
      base: doc,
      ids: selectedIds,
      markerIds: markersInShapes(doc, selectedIds),
      narrowTo,
    };
    invalidate(false);
  }

  const withIndices = (selection: AnchorSelection, shapeId: string, indices: number[]): AnchorSelection => {
    const { [shapeId]: _, ...rest } = selection;
    return indices.length > 0 ? { ...rest, [shapeId]: indices } : rest;
  };

  const pruneAnchors = (selection: AnchorSelection, document: MapDocument): AnchorSelection =>
    Object.fromEntries(Object.entries(selection).filter(([id]) => findShape(document, id)));

  function pressDirect(point: Point, additive: boolean) {
    for (const shapeId of selectedIds) {
      const shape = findShape(doc, shapeId)?.shape;
      const hit = shape && pickAnchorPart(shape, point.x, point.y, tolerance());
      if (!shape || !hit) continue;
      const current = selectedAnchors[shapeId] ?? [];
      const selected = current.includes(hit.index);
      if (additive && selected && hit.part === "anchor") {
        selectedAnchors = withIndices(selectedAnchors, shapeId, current.filter((index) => index !== hit.index));
        invalidate(false);
        return;
      }
      selectedAnchors = additive
        ? withIndices(selectedAnchors, shapeId, [...new Set([...current, hit.index])])
        : selected
          ? selectedAnchors
          : { [shapeId]: [hit.index] };
      startAnchorDrag(doc, hit.part === "anchor" ? null : { shapeId, index: hit.index, part: hit.part }, shape.anchors[hit.index]!, point);
      return;
    }
    for (const shapeId of selectedIds) {
      const shape = findShape(doc, shapeId)?.shape;
      const inserted = shape && !shape.locked && insertAnchor(shape, point, tolerance());
      if (!inserted) continue;
      const next = updateShape(doc, shapeId, () => inserted.shape);
      commit(next);
      selectedAnchors = { [shapeId]: [inserted.index] };
      startAnchorDrag(next, null, inserted.shape.anchors[inserted.index]!, point);
      return;
    }
    const id = pickAt(point);
    if (id) {
      selectedIds = [id];
      selectedAnchors = {};
      invalidate(false);
      return;
    }
    if (!additive) selectedAnchors = {};
    drag = { kind: "anchorMarquee", start: point, end: point, additive, base: selectedAnchors };
    invalidate(false);
  }

  function startAnchorDrag(base: MapDocument, handle: AnchorHandle | null, anchor: Anchor, start: Point) {
    const position = partPosition(anchor, handle?.part ?? "anchor");
    drag = {
      kind: "anchor",
      base,
      selection: selectedAnchors,
      handle,
      start,
      grab: { x: position.x - start.x, y: position.y - start.y },
    };
    invalidate(false);
  }

  function anchorMarqueeSelection({ start, end, additive, base }: { start: Point; end: Point; additive: boolean; base: AnchorSelection }) {
    const rect = {
      minX: Math.min(start.x, end.x),
      minY: Math.min(start.y, end.y),
      maxX: Math.max(start.x, end.x),
      maxY: Math.max(start.y, end.y),
    };
    return selectedIds.reduce((selection, shapeId) => {
      const shape = findShape(doc, shapeId)?.shape;
      if (!shape) return selection;
      const inside = anchorsInRect(shape, rect);
      return withIndices(selection, shapeId, additive ? [...new Set([...(base[shapeId] ?? []), ...inside])] : inside);
    }, additive ? base : {});
  }

  function strokePoint(point: Point): Point {
    return tool === "path" ? snapToPaths(doc, point, tolerance()) : point;
  }

  function pressPen(point: Point) {
    const layer = activeLayer();
    if (!layer || layer.locked || !layer.visible) return;
    const anchor = strokePoint(point);
    const result = penPress(pen, anchor, tool === "path" ? null : PEN_CLOSE_PIXELS / camera.zoom);
    if (result.closed) {
      pen = null;
      addDrawnShape(result.closed, true);
      return;
    }
    pen = result.state;
    drag = { kind: "pen", offset: { x: anchor.x - point.x, y: anchor.y - point.y } };
    invalidate(false);
  }

  function pressShape(point: Point) {
    const layer = activeLayer();
    if (!layer || layer.locked || !layer.visible) return;
    const shape: Shape = {
      id: newId(),
      anchors: [],
      closed: true,
      fill: style.fill,
      stroke: style.stroke,
      strokeWidth: style.strokeWidth,
      ...(interior && { part: drawnPart(style) }),
    };
    drag = { kind: "shape", base: doc, start: point, shape };
  }

  function pressStretch(point: Point): boolean {
    const box = selectionBounds(doc, selectedIds);
    if (!box) return false;
    const halfWidth = (box.maxX - box.minX) / 2;
    const halfHeight = (box.maxY - box.minY) / 2;
    const offsetX = halfWidth > 0 ? (point.x - (box.minX + halfWidth)) / halfWidth : 0;
    const offsetY = halfHeight > 0 ? (point.y - (box.minY + halfHeight)) / halfHeight : 0;
    const axis = Math.abs(offsetX) >= Math.abs(offsetY) ? "x" : "y";
    const towardMax = (axis === "x" ? offsetX : offsetY) >= 0;
    const fixed = axis === "x" ? (towardMax ? box.minX : box.maxX) : towardMax ? box.minY : box.maxY;
    const from = point[axis] - fixed;
    if (from === 0) return false;
    drag = { kind: "stretch", base: doc, ids: selectedIds, axis, fixed, from };
    invalidate(false);
    return true;
  }

  function pressTransform(point: Point, kind: "rotate" | "scale", stretch: boolean) {
    const id = pickAt(point);
    if (id && !selectedIds.includes(id)) selectedIds = (kind === "scale" && doorFrame(doc, id)) || shapeSelectionIds(doc, [id]);
    if (kind === "scale" && stretch && pressStretch(point)) return;
    const pivot = selectionCenter(doc, selectedIds);
    if (!pivot) return;
    const dx = point.x - pivot.x;
    const dy = point.y - pivot.y;
    const base = { base: doc, ids: selectedIds, pivot };
    drag = kind === "rotate" ? { kind, ...base, from: Math.atan2(dy, dx) } : { kind, ...base, from: Math.hypot(dx, dy) };
    invalidate(false);
  }

  function dragTransform(current: Drag & { kind: "rotate" | "scale" }, point: Point, snap: boolean) {
    const { base, ids, pivot, from } = current;
    const dx = point.x - pivot.x;
    const dy = point.y - pivot.y;
    if (current.kind === "scale") {
      const factor = from > 0 ? Math.hypot(dx, dy) / from : 1;
      apply(transformShapes(base, ids, { scale: Math.max(MIN_SCALE, factor) }));
      return;
    }
    const angle = Math.atan2(dy, dx) - from;
    apply(transformShapes(base, ids, { angle: snap ? Math.round(angle / SNAP_RADIANS) * SNAP_RADIANS : angle }));
  }

  function flyTo(target: Point) {
    cancelAnimationFrame(flight);
    const from = screenToWorld(camera, viewport.width / 2, viewport.height / 2);
    const zoomFrom = camera.zoom;
    const continuing = flightZooms && zoomFrom >= flightZooms.from - 1e-6 && zoomFrom <= flightZooms.to + 1e-6;
    const zoomTo = continuing ? flightZooms!.to : Math.min(MAX_ZOOM, zoomFrom * FLY_ZOOM);
    if (!continuing) flightZooms = { from: zoomFrom, to: zoomTo };
    const startedAt = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - startedAt) / FLY_MS);
      const eased = cubicInOut(t);
      camera = centerOn({ ...camera, zoom: zoomFrom * (zoomTo / zoomFrom) ** eased }, viewport, {
        x: from.x + (target.x - from.x) * eased,
        y: from.y + (target.y - from.y) * eased,
      });
      invalidate(true);
      flight = t < 1 ? requestAnimationFrame(step) : 0;
    };
    flight = requestAnimationFrame(step);
  }

  function goToMarker(id: string) {
    const found = findMarker(doc, id);
    if (!found) return;
    selectedMarkerId = id;
    selectedIds = [];
    selectedAnchors = {};
    flyTo(found.marker);
  }

  function onPointerDown(event: PointerEvent) {
    cancelAnimationFrame(flight);
    if (event.button === 2 || brush) return;
    overlayCanvas.setPointerCapture(event.pointerId);
    if (tool === "hand" || spaceHeld || event.button === 1) {
      spacePanned = spaceHeld;
      drag = { kind: "pan", x: event.clientX, y: event.clientY };
      panning = true;
      return;
    }
    const point = worldPoint(event);
    if (tool === "paint") {
      brushCenter = screenPoint(event);
      brush = startBrush(paintIds, event.pointerId, {
        source: pigment ? { tile: pigment.tile, size: defaultTileSize } : color,
        width: diameter / camera.zoom,
        opacity: opacityPercent / 100,
      }, point);
      if (brush) invalidate(true);
    }
    else if (tool === "marker") pressMarkerTool(point);
    else if (tool === "furniture") pressFurnitureTool(point);
    else if (tool === "select") pressSelect(point, event.shiftKey);
    else if (tool === "direct") pressDirect(point, event.shiftKey);
    else if (tool === "rotate" || tool === "scale") pressTransform(point, tool, event.shiftKey);
    else if (tool === "shape") pressShape(point);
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
    const found = shapeSelectionIds(doc, hits);
    return additive ? [...new Set([...base, ...found])] : found;
  }

  function onPointerMove(event: PointerEvent) {
    shiftHeld = event.shiftKey;
    const point = worldPoint(event);
    cursor = point;
    if (tool === "paint") brushCenter = screenPoint(event);
    if (brush?.pointer === event.pointerId) {
      extendBrush(brush, point);
      invalidate(true);
      return;
    }
    if (!drag) {
      if (drawingStroke && pen) invalidate(false);
      return;
    }
    if (drag.kind === "pan") {
      camera = panBy(camera, event.clientX - drag.x, event.clientY - drag.y);
      drag = { kind: "pan", x: event.clientX, y: event.clientY };
      invalidate(true);
    } else if (drag.kind === "move") {
      const { start, base, ids, markerIds, narrowTo } = drag;
      const dx = point.x - start.x;
      const dy = point.y - start.y;
      if (narrowTo && doc === base && Math.hypot(dx, dy) < tolerance()) return;
      const moved = ids.reduce((next, id) => updateShape(next, id, (shape) => moveShape(shape, dx, dy)), base);
      apply(shiftMarkers(moved, markerIds, dx, dy));
    } else if (drag.kind === "marker") {
      apply(moveMarker(drag.base, drag.id, point.x + drag.grab.x, point.y + drag.grab.y));
    } else if (drag.kind === "stretch") {
      const { base, ids, axis, fixed, from } = drag;
      apply(stretchShapes(base, ids, axis, fixed, Math.max(MIN_SCALE, (point[axis] - fixed) / from)));
    } else if (drag.kind === "rotate" || drag.kind === "scale") {
      dragTransform(drag, point, event.shiftKey || snapRotation);
    } else if (drag.kind === "shape") {
      const { base, start, shape } = drag;
      apply(addShape(base, activeLayerId, { ...shape, anchors: primitiveAnchors(primitiveKind, start, point) }));
      selectedIds = [shape.id];
    } else if (drag.kind === "marquee") {
      drag = { ...drag, end: point };
      selectedIds = marqueeSelection(drag);
      invalidate(false);
    } else if (drag.kind === "anchorMarquee") {
      drag = { ...drag, end: point };
      selectedAnchors = anchorMarqueeSelection(drag);
      invalidate(false);
    } else if (drag.kind === "anchor") {
      const { base, selection, handle, start, grab } = drag;
      const dx = point.x - start.x;
      const dy = point.y - start.y;
      apply(
        handle
          ? updateShape(base, handle.shapeId, (shape) =>
              moveAnchorPart(shape, handle.index, handle.part, point.x + grab.x, point.y + grab.y),
            )
          : Object.entries(selection).reduce(
              (next, [shapeId, indices]) => updateShape(next, shapeId, (shape) => moveAnchors(shape, indices, dx, dy)),
              base,
            ),
      );
    } else {
      pen = penDrag(pen, { x: point.x + drag.offset.x, y: point.y + drag.offset.y });
      invalidate(false);
    }
  }

  function onPointerUp(event: PointerEvent) {
    if (brush?.pointer === event.pointerId) {
      const next = finishBrush(doc, brush, event.type === "pointerup" ? worldPoint(event) : null);
      if (next !== doc) commit(next);
      brush = undefined;
      invalidate(true);
      return;
    }
    if (event.type === "pointerup" && drag?.kind === "move" && drag.narrowTo && doc === drag.base) {
      selectedIds = [drag.narrowTo];
      invalidate(false);
    }
    const transforming = drag?.kind === "move" || drag?.kind === "marker" || drag?.kind === "anchor" || drag?.kind === "rotate" || drag?.kind === "scale" || drag?.kind === "stretch" || drag?.kind === "shape";
    if (drag && transforming && doc !== (drag as { base: MapDocument }).base) {
      history.commit(doc);
      if (drag.kind === "shape") setTool("select");
    }
    if (drag?.kind === "anchorMarquee" && !drag.additive && Math.hypot(drag.end.x - drag.start.x, drag.end.y - drag.start.y) < tolerance()) {
      selectedIds = [];
    }
    const wasMarquee = drag?.kind === "marquee" || drag?.kind === "anchorMarquee";
    drag = null;
    panning = false;
    if (wasMarquee) invalidate(false);
  }

  function onWheel(event: WheelEvent) {
    event.preventDefault();
    cancelAnimationFrame(flight);
    const screen = screenPoint(event);
    if (tool === "paint") {
      brushCenter = screen;
      shiftHeld = event.shiftKey;
      if (brush) return;
      ({ diameter, opacity } = adjustBrush(diameter, opacity, event, viewport.height));
      hideSize();
      if (!shiftHeld && event.deltaY) sizeTimer = window.setTimeout(hideSize, 800);
      return;
    }
    camera = zoomAt(camera, screen.x, screen.y, Math.exp(-event.deltaY * WHEEL_SENSITIVITY));
    invalidate(true);
  }

  function deleteSelection() {
    const pointEdits = Object.entries(selectedAnchors);
    if (pointEdits.length > 0 && tool === "direct") {
      selectedAnchors = {};
      commit(
        pointEdits.reduce((next, [shapeId, indices]) => {
          const shape = findShape(next, shapeId)?.shape;
          if (!shape) return next;
          const trimmed = deleteAnchors(shape, indices);
          return trimmed ? updateShape(next, shapeId, () => trimmed) : removeShape(next, shapeId);
        }, doc),
      );
      return;
    }
    if (selectedMarkerId) {
      deletingMarkerId = selectedMarkerId;
      return;
    }
    if (selectedIds.length === 0) return;
    commit(selectedIds.reduce((next, id) => removeShape(next, id), doc));
  }

  function copySelection(): boolean {
    const markerIds = selectedMarkerId ? [selectedMarkerId] : markersInShapes(doc, selectedIds);
    const clip = copyClip(doc, selectedIds, markerIds);
    if (clip) setClip(clip);
    return clip !== null;
  }

  function cutSelection() {
    if (!copySelection()) return;
    const withoutShapes = selectedIds.reduce((next, id) => removeShape(next, id), doc);
    commit(selectedMarkerId ? removeMarker(withoutShapes, selectedMarkerId) : withoutShapes);
  }

  function pasteSelection() {
    const clip = getClip();
    const layer = activeLayer();
    if (!clip || !layer || layer.locked || !layer.visible) return;
    const pasted = pasteClip(doc, layer.id, clip, screenToWorld(camera, viewport.width / 2, viewport.height / 2));
    commit(pasted.doc);
    selectedIds = pasted.shapeIds;
    selectedMarkerId = pasted.shapeIds.length === 0 ? (pasted.markerIds[0] ?? null) : null;
  }

  function onKeyDown(event: KeyboardEvent) {
    shiftHeld = event.shiftKey;
    if (ignoresGlobalShortcuts(event.target as Element | null, event.key)) return;
    const modifier = event.metaKey || event.ctrlKey;
    const key = event.key.toLowerCase();
    if (modifier && (key === "z" || key === "y") && !dialogOpen) {
      event.preventDefault();
      if (key === "y" || event.shiftKey) redo();
      else undo();
      return;
    }
    if (view3d) {
      if (key === "escape" && !dialogOpen && !scene3d?.cancelEdit()) setView3d(false);
      return;
    }
    const deleteKey = key === "delete" || key === "backspace";
    if (deleteKey && ((pen && !modifier) || (IS_MAC ? event.metaKey : !modifier))) {
      event.preventDefault();
      if (pen) undo();
      else deleteSelection();
    } else if (modifier && (key === "c" || key === "x" || key === "v")) {
      event.preventDefault();
      if (key === "c") copySelection();
      else if (key === "x") cutSelection();
      else pasteSelection();
    } else if (modifier && key === "l") {
      event.preventDefault();
      toggleLock();
    } else if (modifier && key === "j") {
      event.preventDefault();
      mergeSelection();
    } else if (modifier) {
      return;
    } else if (key === " ") {
      event.preventDefault();
      if (!event.repeat) spacePanned = false;
      spaceHeld = true;
    } else if (key === "escape") {
      if (dialogOpen) return;
      pen = null;
      selectedMarkerId = null;
      selectedIds = [];
      selectedAnchors = {};
      setTool("select");
    } else if (key === "enter" && pen) {
      event.preventDefault();
      finishPen();
    } else if (key === "k") {
      layersOpen = !layersOpen;
    } else if (key === "l" && !interior) {
      if (tool === "path") pathKind = nextLineKind(pathKind, event.shiftKey ? -1 : 1);
      else setTool("path");
    } else if (key === "m") {
      if (tool === "marker") markerType = nextMarkerType(markerType, event.shiftKey ? -1 : 1);
      else setTool("marker");
    } else if (key === "f" && interior) {
      if (tool === "furniture") furnitureType = nextFurnitureType(furnitureType, event.shiftKey ? -1 : 1);
      else setTool("furniture");
    } else if (key === "u") {
      if (tool === "shape") primitiveKind = nextPrimitiveKind(primitiveKind, event.shiftKey ? -1 : 1);
      else setTool("shape");
    } else if (TOOL_KEYS[key]) {
      setTool(TOOL_KEYS[key] === tool ? DEFAULT_TOOL : TOOL_KEYS[key]);
    }
  }

  function onKeyUp(event: KeyboardEvent) {
    shiftHeld = event.shiftKey;
    if (event.key !== " " || ignoresGlobalShortcuts(event.target as Element | null, event.key)) return;
    spaceHeld = false;
    if (!view3d && !spacePanned) recenter();
  }

  function recenter() {
    cancelAnimationFrame(flight);
    const target = nearestShapeCenter(doc, screenToWorld(camera, viewport.width / 2, viewport.height / 2));
    const zoom = Math.min(MAX_ZOOM, camera.zoom * RECENTER_ZOOM);
    camera = centerOn({ ...camera, zoom }, viewport, target ?? { x: 0, y: 0 });
    invalidate(true);
  }

  const dialogOpen = $derived(generating !== null || browsingMaterials || hostDialogOpen || choosingInterior || mergeChoice || choosingLevels || editingMarkerId !== null || deletingMarkerId !== null);

  function setView3d(next: boolean) {
    if (next && (dialogOpen || !canShow3d || drag)) return;
    view3d = next;
    panning = false;
    if (next) {
      menu = null;
      spaceHeld = false;
      spacePanned = false;
      cancelAnimationFrame(flight);
    } else invalidate(true);
  }

  function setTool(next: Tool) {
    if (next === "path" && interior) return;
    if (drawingStroke && next !== tool && pen) finishPen();
    if (brush) {
      brush = undefined;
      invalidate(true);
    }
    hideSize();
    brushCenter = null;
    tool = next;
    invalidate(false);
  }

  onMount(() => {
    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    resize();
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    const themeObserver = new MutationObserver(() => invalidate(true));
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    void api
      .readMapSvg({ name: mapFile })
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
      hideSize();
      void saver.flush();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      observer.disconnect();
      renderer.dispose();
      themeObserver.disconnect();
      cancelAnimationFrame(frame);
      cancelAnimationFrame(flight);
    };
  });
</script>

<div class="entry-bar map-bar">
  <div class="bar-side">
    <SidebarToggle open={sidebarOpen} onToggle={onToggleSidebar} />
    {#if barStart}
      {@render barStart(host)}
    {:else if !view3d}
      <button onclick={() => (generating = screenToWorld(camera, viewport.width / 2, viewport.height / 2))}>
        <Mountain class="button-icon" size={16} aria-hidden="true" />Generate terrain
      </button>
      <button disabled={!entries.some(({ type }) => canHaveInterior(type))} title={!entries.some(({ type }) => canHaveInterior(type)) ? "Create a place, city, building or similar entry first" : "Open an entry's interior map"} onclick={() => (choosingInterior = true)}>
        <DoorOpen class="button-icon" size={16} aria-hidden="true" />Interior maps
      </button>
    {/if}
    {#if !view3d}
      <button type="button" aria-haspopup="dialog" title="Open Material Browser" onclick={() => (browsingMaterials = true)}><Layers class="button-icon" size={16} aria-hidden="true" />Materials</button>
    {/if}
  </div>
  <input
    class="map-title"
    aria-label="Map name"
    title="Rename the map"
    readonly={view3d}
    value={doc.name ?? mapFile ?? DEFAULT_NAME}
    onchange={(event) => commit(renameMap(doc, event.currentTarget.value.trim() || DEFAULT_NAME))}
    onkeydown={(event) => event.key === "Enter" && event.currentTarget.blur()}
  />
  <div class="bar-side end">
    {#if actionError}<span class="error" role="alert">{actionError}</span>{/if}
    {#if saveError}<span class="error" role="alert">Could not save the map: {saveError}</span>{/if}
    <button
      type="button"
      onclick={() => setView3d(!view3d)}
      disabled={!view3d && (loading || dialogOpen || !canShow3d)}
    >{#if view3d}<MapIcon class="button-icon" size={16} aria-hidden="true" />{:else}<Box class="button-icon" size={16} aria-hidden="true" />{/if}{view3d ? "2D view" : "3D view"}</button>
    {#if !view3d}
      <GridMenu
        size={gridSize}
        shown={showGrid}
        onToggle={() => saveShowGrid(localStorage, (showGrid = !showGrid))}
        onSelect={(size) => {
          onGridSizeChange(size);
          if (size !== "off") saveShowGrid(localStorage, (showGrid = true));
        }}
      />
    {/if}
  </div>
</div>
<div class="map-stage" style:--cursor-hand={hand} bind:this={stage}>
  <canvas class="scene" class:hidden={view3d} bind:this={sceneCanvas}></canvas>
  <canvas
    class="overlay tool-{tool}"
    class:hidden={view3d}
    style:cursor={overlayCursor}
    style:--cursor={overlayCursor}
    bind:this={overlayCanvas}
    onwheel={onWheel}
    oncontextmenu={openMenu}
    onpointerleave={() => (brushCenter = null)}
    onpointerdown={onPointerDown}
    onpointermove={onPointerMove}
    onpointerup={onPointerUp}
    onpointercancel={onPointerUp}
    ondblclick={onDoubleClick}
  ></canvas>
  {#if view3d}
    <Scene3D bind:this={scene3d} bind:gripping={panning} onCommit={commit} onSelect={selectFurniture}
      doc={materialPreview ? editMaterials(doc, [...materialPreview.ids], materialPreview.material) : doc} {interior} onExit={() => setView3d(false)} />
  {:else}
    <Toolbar {tool} onChange={setTool} {markerType} {pathKind} {primitiveKind} {furnitureType} {interior} />
    {#if tool === "marker"}<MarkerBar type={markerType} onChange={(type) => (markerType = type)} />{/if}
    {#if tool === "furniture"}<FurnitureBar type={furnitureType} onChange={(type) => (furnitureType = type)} />{/if}
    {#if tool === "path" && !interior}<PathBar kind={pathKind} onChange={(kind) => (pathKind = kind)} />{/if}
    {#if tool === "shape"}<ShapeBar kind={primitiveKind} onChange={(kind) => (primitiveKind = kind)} />{/if}
    {#if tool === "paint"}
      {#if brushCenter && !panning}
        <div class="brush-ring" style:left={brushCenter.x+"px"} style:top={brushCenter.y+"px"} style:width={diameter+"px"}></div>
        {#if shiftHeld || sizeTimer !== undefined}
          <span class="brush-readout"
            style:left={brushCenter.x+"px"} style:top={brushCenter.y+"px"}
            class:flip-x={brushCenter.x > viewport.width - 80}
            class:flip-y={brushCenter.y > viewport.height - 48}>{shiftHeld ? opacityPercent + "%" : sizeLabel}</span>
        {/if}
      {/if}
      <div class="paint-bar">
        {#if paintIds.length}
          <button class:solid={!pigment} aria-pressed={!pigment} onclick={() => (pigment = null)}>Solid</button>
          <input type="color" aria-label="Brush color" bind:value={color} oninput={() => (pigment = null)} />
          {#if pigment}<strong title={pigment.title}>{pigment.title}</strong>{/if}
          <span class="brush-size" title="Scroll over the map to resize">{sizeLabel}</span>
          <label title="Hold Shift and scroll over the map to adjust opacity">
            Opacity
            <input type="range" aria-label="Brush opacity" min="1" max="100" value={opacityPercent}
              style:--progress={(opacityPercent - 1) / 99 * 100 + "%"}
              oninput={(event) => (opacity = event.currentTarget.valueAsNumber)} />
            <span>{opacityPercent}%</span>
          </label>
        {:else}
          Select an unlocked filled shape with V, then press B.
        {/if}
      </div>
    {:else if firstSelected}
      <PropertiesBar
        shape={firstSelected}
        materialScale={tileSize ? Math.round(tileSize / defaultTileSize * 100) : undefined}
        mixedScale={textured.some(shape => shape.material?.size !== tileSize)}
        onMaterialChange={(percent) => commit(editMaterials(doc, textured.map(shape => shape.id), percent === null ? null : defaultTileSize * percent / 100))}
        onChange={restyle}
        onLineChange={!interior && !firstSelected.closed && !firstSelected.role ? restyleLineKind : undefined}
        lineChangeDisabled={firstSelected.locked || findShape(doc, firstSelected.id)?.layer.locked}
      />
    {/if}
    {#if tool === "rotate" || tool === "scale"}
      <TransformBar
        mode={tool}
        bind:snap={snapRotation}
        onRotate={(degrees) => commit(transformShapes(doc, selectedIds, { angle: (degrees * Math.PI) / 180 }))}
        onScale={(factor) => commit(transformShapes(doc, selectedIds, { scale: factor }))}
      />
    {/if}
  {/if}
  <div class="side-stack">
    {#if layersPane}
      {@render layersPane(host)}
    {:else}
    <LayersPanel
      open={layersOpen}
      onToggleOpen={() => (layersOpen = !layersOpen)}
      showColors={showLayerColors}
      onToggleColors={() => (showLayerColors = !showLayerColors)}
      {dimOthers}
      onToggleDim={() => (dimOthers = !dimOthers)}
      {showLocked}
      onToggleLocked={() => (showLocked = !showLocked)}
      onColor={(id, color) => commit(setLayerColor(doc, id, color))}
      {doc}
      {activeLayerId}
      onSelect={(id) => (activeLayerId = id)}
      onAdd={() => commit(addLayer(doc, `Layer ${doc.layers.length + 1}`))}
      onRename={(id, name) => commit(renameLayer(doc, id, name))}
      onToggle={(id, flag, value) => commit(setLayerFlag(doc, id, flag, value))}
      onMove={moveLayer}
      onReorder={(id, toIndex) => commit(reorderLayer(doc, id, toIndex))}
      onRemove={removeLayerAndActivateNeighbour}
      onPickShape={(id) => {
        activeLayerId = findShape(doc, id)?.layer.id ?? activeLayerId;
        selectedIds = shapeSelectionIds(doc, [id]);
        selectedAnchors = {};
        invalidate(false);
      }}
      {selectedIds}
      bind:renamingShapeId
      onRenameShapes={(ids, name) => commit(renameShapes(doc, ids, name))}
    />
    {/if}
    {#if !view3d}
    <MarkersPanel
      {doc}
      selectedId={selectedMarkerId}
      {showMarkers}
      onToggleMarkers={() => (showMarkers = !showMarkers)}
      {showMarkerLabels}
      onToggleLabels={() => (showMarkerLabels = !showMarkerLabels)}
      onGoTo={goToMarker}
      onEdit={(id) => (editingMarkerId = id)}
      onColor={(id, color) => commit(updateMarker(doc, id, { color }))}
      onRemove={(id) => (deletingMarkerId = id)}
    />
    {/if}
    {#if !browsingMaterials}
      <MaterialsPanel cursor={overlayCursor} onPick={!view3d && tool === "paint" ? (image,title) => (pigment = {tile:image.src,title}) : undefined}
        onStart={startMaterial} onMove={previewMaterial} onEnd={finishMaterial} />
    {/if}
  </div>
  {#if loading}<p class="hint map-loading">Loading map</p>{/if}
</div>
{#if menu}
  <ContextMenu
    x={menu.x}
    y={menu.y}
    groups={menu.groups}
    onClose={() => (menu = null)}
  />
{/if}
{#if deletingMarkerId}
  {@const deleting = findMarker(doc, deletingMarkerId)?.marker}
  {#if deleting}
    <DeleteMarkerDialog
      name={deleting.label ?? deleting.entry ?? deleting.type ?? DEFAULT_MARKER_TYPE}
      entry={linkedEntry(deleting.entry)}
      onCancel={() => (deletingMarkerId = null)}
      onConfirm={(deleteEntry) => {
        commit(removeMarker(doc, deleting.id));
        deletingMarkerId = null;
        if (deleteEntry && deleting.entry) void onDeleteEntry(deleting.entry);
      }}
    />
  {/if}
{/if}
{#if editingMarkerId}
  {@const editing = findMarker(doc, editingMarkerId)?.marker}
  {#if editing}
    <MarkerDialog
      {entries}
      entry={editing.entry}
      label={editing.label ?? ""}
      type={editing.type}
      {onCreateEntry}
      onCancel={() => (editingMarkerId = null)}
      onSave={(patch) => {
        commit(updateMarker(doc, editing.id, patch));
        editingMarkerId = null;
      }}
    />
  {/if}
{/if}
{#if browsingMaterials}<MaterialBrowser onClose={() => (browsingMaterials = false)} />{/if}
{#if generating}<GenerateDialog onGenerate={generate} onClose={() => (generating = null)} />{/if}
{#if choosingInterior}
  <OpenInteriorDialog {entries} onChoose={onOpenMap} onClose={() => (choosingInterior = false)} />
{/if}
{#if choosingLevels}
  <TopographyDialog onChoose={addTopographyToSelection} onClose={() => (choosingLevels = false)} />
{/if}
{#if mergeChoice}
  <MergeLayerDialog
    layers={doc.layers}
    initial={mergeSourceLayers.at(-1)?.id ?? doc.layers[0]!.id}
    onChoose={mergeInto}
    onClose={() => (mergeChoice = false)}
  />
{/if}

<style>
  .map-bar {
    display: grid;
    flex: none;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    padding-left: calc(var(--space-sm) + var(--rule-hair) + 4px);
  }

  .bar-side {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-sm);
    min-width: 0;
  }

  .bar-side.end {
    justify-content: flex-end;
  }

  .bar-side .error {
    overflow-wrap: anywhere;
  }

  @container (max-width: 72rem) {
    .map-bar {
      grid-template-columns: minmax(0, 1fr) clamp(7ch, 18%, 22ch);
    }

    .bar-side.end {
      grid-column: 1 / -1;
    }
  }

  .map-title {
    width: 22ch;
    max-width: 100%;
    margin: 0;
    border-color: transparent;
    background: transparent;
    font-size: var(--text-md);
    font-weight: 600;
    text-align: center;
  }

  .map-title:hover,
  .map-title:focus {
    border-color: var(--color-rule);
  }

  .map-stage {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: hidden;
  }

  .brush-ring {
    position: absolute;
    pointer-events: none;
    aspect-ratio: 1;
    transform: translate(-50%, -50%);
    border: 1px solid white;
    box-shadow: 0 0 0 1px #0009;
    border-radius: 50%;
  }

  .paint-bar {
    position: absolute;
    top: var(--space-sm);
    left: 0;
    right: 0;
    width: fit-content;
    max-width: calc(100% - 2 * var(--space-sm));
    margin-inline: auto;
    z-index: 1;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-items: center;
    gap: var(--space-sm);
    padding: var(--space-2xs) var(--space-md);
    border: var(--rule-hair) solid var(--color-rule);
    border-radius: 999px;
    background: var(--color-paper);
    font-size: var(--text-sm);
    color: var(--color-muted);
    font-variant-numeric: tabular-nums;
  }

  .brush-readout {
    position: absolute;
    pointer-events: none;
    transform: translate(var(--offset-x, 16px), var(--offset-y, 16px));
    padding: 4px 8px;
    border-radius: var(--radius-pill);
    background: var(--color-ink);
    color: var(--color-paper);
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
    box-shadow: 0 1px 4px #0003;
  }

  .flip-x { --offset-x: calc(-100% - 16px); }
  .flip-y { --offset-y: calc(-100% - 16px); }

  .paint-bar label {
    display: flex;
    align-items: center;
    gap: var(--space-xs);
  }

  .paint-bar label span, .brush-size {
    min-width: 5ch;
    text-align: right;
    color: var(--color-ink);
  }

  .brush-size {
    padding-right: var(--space-sm);
    border-right: var(--rule-hair) solid var(--color-rule);
  }

  .paint-bar strong { max-width: 100px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .paint-bar input[type="color"] {
    width: 28px;
    height: 28px;
    min-height: 0;
    padding: 3px;
    border-radius: 50%;
    border-color: var(--color-rule);
    cursor: pointer;
  }

  .paint-bar input::-webkit-color-swatch-wrapper { padding: 0; }
  .paint-bar input::-webkit-color-swatch { border: none; border-radius: 50%; }

  .paint-bar input[type="range"] {
    appearance: none;
    width: 112px;
    min-height: 28px;
    margin: 0;
    padding: 0;
    border: none;
    cursor: pointer;
    background: transparent;
  }

  .paint-bar input::-webkit-slider-runnable-track {
    height: 6px;
    border-radius: var(--radius-pill);
    background: linear-gradient(to right, var(--color-accent) var(--progress), var(--color-rule) var(--progress));
  }

  .paint-bar input::-webkit-slider-thumb {
    appearance: none;
    width: 16px;
    height: 16px;
    margin-top: -5px;
    background: var(--color-accent);
    border: 2px solid var(--color-paper);
    border-radius: 50%;
    box-shadow: 0 0 0 1px var(--color-rule), 0 1px 3px #0003;
  }

  .solid { background: var(--color-accent-soft); }

  .side-stack {
    position: absolute;
    top: var(--space-sm);
    right: var(--space-sm);
    bottom: var(--space-sm);
    width: 264px;
    display: flex;
    flex-direction: column;
    gap: var(--space-sm);
    pointer-events: none;
  }

  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    touch-action: none;
  }

  canvas.hidden {
    visibility: hidden;
    pointer-events: none;
  }

  .scene {
    pointer-events: none;
  }

  .tool-select,
  .tool-direct {
    cursor: default;
  }

  .tool-pen,
  .tool-path,
  .tool-shape,
  .tool-marker,
  .tool-rotate,
  .tool-scale {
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
