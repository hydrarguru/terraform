# Vector Map Canvas Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the heightmap map view with an Illustrator-style vector canvas (pen, anchor editing, fill and stroke, layers, "generate island") that stays fast at any map size.

**Architecture:** Immutable document model and all geometry in `src/core` (pure, tested). A two-canvas Svelte view draws only shapes found through a spatial grid, using cached level-of-detail polylines. The map is stored as one SVG file via the existing `World` and RPC pattern. The noise generator becomes a shape factory: marching squares then Bézier fitting.

**Tech Stack:** TypeScript, Bun test, Svelte 5, canvas 2D, Web Worker, Electrobun RPC. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-13-vector-map-canvas-design.md`

## Global Constraints

- Branch from `feat/world-map-generator` (needs `src/core/terrain.ts`).
- Document: `Anchor = { x, y, inX, inY, outX, outY }` (handle values are offsets from the anchor; zero offsets mean a corner); `Shape = { id, anchors, closed, fill: string | null, stroke: string | null, strokeWidth }`; `Layer = { id, name, visible, locked, shapes }`; `MapDocument = { layers }`, first layer is bottom. Documents are immutable: every edit returns new objects and unchanged shapes keep their identity.
- File: `maps/map.svg`, one `<g data-layer-id data-name data-visible data-locked>` per layer, one `<path data-id d fill stroke stroke-width>` per shape, absolute `M`, `L`, `C`, `Z` only; written atomically and debounced 1 s after the last edit and on leaving the view. Only files this app wrote are read; anything else is skipped.
- Performance budget: 60 fps pan and zoom on a generated map of 10,000 shapes and 1,000,000 anchors in total; startup parse under 2 s with a loading state; moving one anchor never re-simplifies other shapes.
- Rendering: two stacked canvases (scene, overlay); redraw only on change (dirty flag plus `requestAnimationFrame`); skip shapes under 0.5 px on screen; undo and redo limit 100.
- No new dependencies. Core is pure (no I/O, no DOM).
- After code changes run `npx oxlint --fix`, then `npx oxfmt <only the files you changed>` (never the whole repo; it reformats unrelated files). Before finishing `npx oxlint --deny-warnings --format=agent`. Commit steps run only when the user asks.
- Comments only for non-obvious why; no inline TODOs (use `TODO.md`).

## Review Focus

1. Degenerate shapes: zero or one anchor, repeated identical anchors, NaN or Infinity coordinates in a file.
2. Malformed or hostile `map.svg`: empty file, missing attributes, unknown commands, truncated path, huge numbers; the app opens an empty or partial map and never crashes.
3. Extreme zoom and far coordinates (about 1e7): culling and level of detail stay finite and the visible set stays bounded.
4. Pen edge cases: closing with fewer than 3 anchors, Escape mid-path, undo while drawing.
5. Locked or hidden layers are not pickable; the last layer cannot be deleted; deleting the active layer selects another.

---

### Task 1: Document model and SVG round trip

**Files:**

- Create: `src/core/vector.ts`, `src/core/svg.ts`
- Test: `src/core/svg.test.ts`

**Interfaces:**

- Produces (`vector.ts`): types `Anchor`, `Shape`, `Layer`, `MapDocument` (see Global Constraints); `export const corner = (x: number, y: number): Anchor`; `export const newId = (): string`; `export const emptyDocument = (): MapDocument` (one visible, unlocked layer named "Layer 1").
- Produces (`svg.ts`): `export function serializeSvg(doc: MapDocument): string`; `export function parseSvg(text: string): MapDocument` (never throws; returns `emptyDocument()` when nothing valid is found).

- [ ] **Step 1: Write failing tests**
  - `round-trips layers, flags, shapes and styling` for a document with two layers (one hidden, one locked), a closed smooth shape and an open corner shape.
  - `round-trips handle offsets exactly to 3 decimals`.
  - `closed shape writes the closing curve before Z and reads back with the same anchor count`.
  - `parseSvg returns an empty document for "", "garbage" and an svg without groups`.
  - `parseSvg skips a path with an unknown command or fewer than 2 points and keeps the others`.
  - `parseSvg skips coordinates that are NaN or Infinity`.
  - `parseSvg accepts a path using L as corner segments`.
  - `serializeSvg escapes quotes and angle brackets in layer names`.
- [ ] **Step 2: Run `bun test src/core/svg.test.ts`; expect FAIL on missing modules**
- [ ] **Step 3: Implement** both files. Path writing: `M` first anchor, then one `C` per segment with control points `P_i + out_i` and `P_j + in_j`; closed shapes add the closing `C` back to the first anchor then `Z`. Parsing is a small tokenizer over `M L C Z` (absolute, whitespace or comma separated, numbers via `Number`, reject non-finite); `C` sets the previous anchor's out handle and the new anchor's in handle; for closed paths a final `C` landing on the first point sets the first anchor's in handle and adds no duplicate anchor. Round coordinates to 3 decimals when writing. Parse with a regex or minimal tag scanner (the DOM is not available in `bun test`).
- [ ] **Step 4: Run tests; expect PASS**

### Task 2: Bézier geometry and hit testing

**Files:**

- Create: `src/core/bezier.ts`
- Test: `src/core/bezier.test.ts`

**Interfaces:**

- Consumes: `Shape`, `Anchor` (Task 1).
- Produces:
  - `export type Bounds = { minX: number; minY: number; maxX: number; maxY: number }`
  - `export function shapeBounds(shape: Shape): Bounds` (conservative: anchors and control points)
  - `export function flatten(shape: Shape, tolerance: number): Float64Array` (`[x0, y0, x1, y1, ...]`, adaptive subdivision, includes the closing segment for closed shapes; world units)
  - `export function hitShape(shape: Shape, x: number, y: number, tolerance: number): boolean` (closed and filled: point in polygon of the flattened path; stroked or open: within `tolerance + strokeWidth / 2` of the polyline)

- [ ] **Step 1: Write failing tests**
  - `shapeBounds covers anchors and handles`.
  - `flatten of a straight corner shape returns exactly its anchors`.
  - `flatten of a smooth shape stays within tolerance of the true curve` (compare against a dense 1,000-sample evaluation).
  - `hitShape: point inside a filled closed square is a hit, outside is a miss`.
  - `hitShape: a point near an open stroke hits within tolerance and misses beyond`.
  - `hitShape ignores fill when fill is null (hit only near the stroke)`.
  - `shapes with 0 or 1 anchors have empty or point bounds and are never hit`.
- [ ] **Step 2: Run `bun test src/core/bezier.test.ts`; expect FAIL**
- [ ] **Step 3: Implement** with recursive midpoint subdivision on the flatness of control points; even-odd point-in-polygon; point-to-segment distance.
- [ ] **Step 4: Run tests; expect PASS**

### Task 3: Simplification, spatial grid and view camera

**Files:**

- Create: `src/core/simplify.ts`, `src/core/spatial.ts`, `src/core/viewCamera.ts`
- Test: `src/core/simplify.test.ts`, `src/core/spatial.test.ts`, `src/core/viewCamera.test.ts`

**Interfaces:**

- Consumes: `Bounds`, `flatten` (Task 2).
- Produces:
  - `simplify.ts`: `export function simplifyPolyline(points: Float64Array, tolerance: number): Float64Array` (Douglas-Peucker, keeps first and last point); `export function lodLevel(zoom: number): number | null` (`null` when `zoom >= 1`, meaning draw exact curves; otherwise `ceil(log2(1 / zoom))` clamped to 0..24); `export function lodTolerance(level: number): number` (`0.5 * 2 ** level` world units); `export function lodPolyline(shape: Shape, level: number): Float64Array` (flatten at `lodTolerance(level) / 2` then simplify at `lodTolerance(level)`).
  - `spatial.ts`: `export function createGridIndex(cellSize: number): { insert(id: string, bounds: Bounds): void; remove(id: string): void; query(bounds: Bounds): string[]; clear(): void }`. A shape covering more than 64 cells goes to an always-returned "large" list; a query covering more than 100,000 cells scans occupied cells instead. Results have no duplicates.
  - `viewCamera.ts`: `export type Camera = { x: number; y: number; zoom: number }` (`x`, `y` = world point at the viewport's top-left; `zoom` = pixels per world unit); `export type Viewport = { width: number; height: number }`; `MIN_ZOOM = 1 / 4096`, `MAX_ZOOM = 256`; `screenToWorld(camera, sx, sy): { x: number; y: number }`; `worldToScreen(camera, wx, wy)`; `zoomAt(camera, sx, sy, factor): Camera` (keeps the world point under the cursor fixed, clamps zoom); `viewBounds(camera, viewport): Bounds`; `panBy(camera, dxPx, dyPx): Camera`.

- [ ] **Step 1: Write failing tests**
  - simplify: `keeps endpoints and drops collinear points`; `keeps a point farther than tolerance from the line`; `lodLevel is null at zoom 1 and above, 0 just below 1, 4 at 1/16`; `lodPolyline of a circle has fewer points at higher levels but stays within tolerance of the full path`.
  - spatial: `query returns only shapes whose cells overlap`; `remove makes a shape disappear`; `a shape spanning 1,000 cells is still found from a small query (large list)`; `a query over a huge area returns every shape without iterating every cell` (assert result and that it finishes under 50 ms with 10,000 shapes); `results have no duplicates`; `insert of an existing id replaces its old bounds`.
  - viewCamera: `screenToWorld and worldToScreen are inverses`; `zoomAt keeps the world point under the cursor fixed`; `zoomAt clamps to MIN_ZOOM and MAX_ZOOM`; `viewBounds at camera x 1e7 is finite and has the expected width`; `panBy moves by pixels divided by zoom`.
- [ ] **Step 2: Run `bun test src/core/simplify.test.ts src/core/spatial.test.ts src/core/viewCamera.test.ts`; expect FAIL**
- [ ] **Step 3: Implement** the three modules (cell size is a constructor argument; the renderer passes 256 world units).
- [ ] **Step 4: Run tests; expect PASS**

### Task 4: Editing operations, history, pen and picking

**Files:**

- Create: `src/core/ops.ts`, `src/core/history.ts`, `src/core/pen.ts`, `src/core/pick.ts`
- Test: `src/core/ops.test.ts`, `src/core/history.test.ts`, `src/core/pen.test.ts`, `src/core/pick.test.ts`

**Interfaces:**

- Consumes: Task 1 types, `hitShape` (Task 2).
- Produces (`ops.ts`, all pure, return a new `MapDocument` or `Shape`):
  - `addShape(doc, layerId: string, shape: Shape): MapDocument`; `removeShape(doc, shapeId: string): MapDocument`; `updateShape(doc, shapeId: string, change: (shape: Shape) => Shape): MapDocument`; `findShape(doc, shapeId: string): { layer: Layer; shape: Shape } | null`
  - `moveShape(shape: Shape, dx: number, dy: number): Shape`; `moveAnchorPart(shape: Shape, index: number, part: "anchor" | "in" | "out", x: number, y: number): Shape` (`anchor` translates the anchor with its handles; `in` or `out` sets that handle offset, and if the anchor was symmetric before the move the opposite handle mirrors); `deleteAnchor(shape: Shape, index: number): Shape | null` (`null` when fewer than 2 anchors remain)
  - `addLayer(doc, name: string): MapDocument`; `renameLayer`; `setLayerFlag(doc, layerId, flag: "visible" | "locked", value: boolean)`; `reorderLayer(doc, layerId, toIndex: number)`; `removeLayer(doc, layerId): MapDocument` (no-op when it is the last layer)
- Produces (`history.ts`): `export function createHistory(initial: MapDocument, limit?: number)` returning `{ get current(): MapDocument; commit(doc: MapDocument): void; undo(): MapDocument | null; redo(): MapDocument | null; get canUndo(): boolean; get canRedo(): boolean }` (snapshots; limit defaults to 100; `commit` clears redo).
- Produces (`pen.ts`): `type PenState = { anchors: Anchor[] } | null`; `penPress(state: PenState, point: {x:number;y:number}, closeRadius: number): { state: PenState; closed?: Anchor[] }` (adds a corner anchor; if 3 or more anchors exist and the point is within `closeRadius` of the first, returns `closed` and `state: null`); `penDrag(state: PenState, point): PenState` (sets the last anchor's out handle to point minus anchor and in handle to its mirror); `penFinish(state: PenState): Anchor[] | null` (`null` with fewer than 2 anchors).
- Produces (`pick.ts`): `pickShape(doc, candidateIds: string[], x, y, tolerance): string | null` (topmost visible, unlocked layer shape hit; candidates come from the grid); `pickAnchorPart(shape: Shape, x, y, radius): { index: number; part: "anchor" | "in" | "out" } | null` (handles only counted when non-zero; prefers anchor over handle).

- [ ] **Step 1: Write failing tests**
  - ops: `addShape then removeShape restores an equal document`; `updateShape keeps identity of all other shapes` (`toBe`); `moveShape translates every anchor, handles unchanged`; `moveAnchorPart mirrors the opposite handle only when it was symmetric`; `deleteAnchor returns null at 2 anchors`; `removeLayer on the last layer is a no-op`; `reorderLayer clamps toIndex`.
  - history: `undo and redo walk back and forth`; `commit after undo clears redo`; `limit drops the oldest snapshot`; `undo at the start returns null`.
  - pen: `press adds corner anchors`; `drag sets symmetric handles`; `pressing near the first anchor with 3 anchors closes`; `pressing near the first anchor with 2 anchors does not close`; `penFinish returns null with one anchor`.
  - pick: `topmost shape wins`; `hidden and locked layers are skipped`; `returns null when nothing is within tolerance`; `pickAnchorPart prefers the anchor over an overlapping handle`; `zero handles are not pickable`.
- [ ] **Step 2: Run `bun test src/core/ops.test.ts src/core/history.test.ts src/core/pen.test.ts src/core/pick.test.ts`; expect FAIL**
- [ ] **Step 3: Implement** the four modules.
- [ ] **Step 4: Run tests; expect PASS**

### Task 5: Tracing, curve fitting and "generate island"

**Files:**

- Create: `src/core/trace.ts`, `src/core/fit.ts`, `src/core/generate.ts`
- Test: `src/core/trace.test.ts`, `src/core/fit.test.ts`, `src/core/generate.test.ts`

**Interfaces:**

- Consumes: `generateChunk`, `Preset`, `SEA_LEVEL` (existing `terrain.ts`); `Anchor`, `Shape`, `newId` (Task 1); `flatten` (Task 2).
- Produces:
  - `trace.ts`: `export type Point = { x: number; y: number }`; `export function traceContours(heights: Uint8Array, size: number, level: number): Point[][]` (marching squares with linear interpolation; cells outside the grid count as below `level`, so every ring is closed; each ring is returned without a repeated last point; coordinates in cell units).
  - `fit.ts`: `export function fitClosedCurve(points: Point[], maxError: number): Anchor[]` (Schneider cubic fitting; start point gets tangent continuity from its neighbours so the join is smooth).
  - `generate.ts`: `export function generateIsland(params: { preset: Preset; seed: number; size?: number; cellSize?: number; origin: Point }): Shape[]` (defaults `size` 128 cells, `cellSize` 4 world units; samples `generateChunk({ x: 0, y: 0, seed, preset, chunkSize: size })`, traces at `SEA_LEVEL`, fits with `maxError` of 0.75 cells, translates so the grid centre sits at `origin`. Rings with positive area become land shapes (fill `#6a9a55`, stroke `#2d4a28`, width 1); rings with negative area (holes such as lakes) become separate shapes filled `#2c62a8` placed after the land. Rings under 4 cells of area are dropped.)

- [ ] **Step 1: Write failing tests**
  - trace: `a single above-level cell traces one closed ring around it`; `an all-below grid returns no rings`; `an all-above grid returns one ring along the grid border`; `a ring around a hole yields two rings`; `rings have no repeated last point and at least 3 points`.
  - fit: `a circle of 200 points fits with at most 12 anchors within maxError` (flatten the result and check every original point is within `maxError` plus a small slack of the fitted curve); `a square keeps its 4 corners as anchors or fits within error`; `fewer than 3 points returns corner anchors unchanged`.
  - generate: `island preset returns at least one land shape with fill #6a9a55`; `output is deterministic for the same params`; `shape centre is near origin` (bounds centre within 25% of the extent); `lake preset returns a hole shape filled #2c62a8 after the land shape`; `every anchor coordinate is finite`.
- [ ] **Step 2: Run `bun test src/core/trace.test.ts src/core/fit.test.ts src/core/generate.test.ts`; expect FAIL**
- [ ] **Step 3: Implement.** Marching squares on cell corners with a one-cell sea padding; link edge segments into rings by matching endpoints through a map keyed on rounded coordinates. `fitClosedCurve`: rotate so the start is a point of low curvature, compute chord-length parameters, fit with Newton reparameterisation, split at the point of maximum error when error exceeds `maxError`.
- [ ] **Step 4: Run tests; expect PASS**

### Task 6: Map file storage and RPC

**Files:**

- Modify: `src/bun/files.ts`, `src/bun/files.test.ts`, `src/bun/service.ts`, `src/bun/service.test.ts`, `src/shared/api.ts`, `src/bun/index.ts`

**Interfaces:**

- Produces in `World`: `readMapSvg(): Promise<string | null>` (`null` when the file does not exist); `writeMapSvg(text: string): Promise<void>` (creates `maps/` on first write; temp file then rename).
- Produces in `Api`: `readMapSvg(params: {}): Promise<string | null>`; `writeMapSvg(params: { svg: string }): Promise<void>`.

- [ ] **Step 1: Write failing tests**
  - files: `readMapSvg returns null on a fresh world and creates no maps folder`; `writeMapSvg then readMapSvg round-trips`; `writing leaves no temp file behind`; `a second write replaces the first`.
  - service: `readMapSvg returns null for a new world`; `writeMapSvg then readMapSvg returns the same text`.
- [ ] **Step 2: Run `bun test src/bun`; expect FAIL on the new tests**
- [ ] **Step 3: Implement** in `openWorld` (reuse the existing atomic write helper), the service pass-throughs, the `Api` entries and the handlers in `src/bun/index.ts`. Leave the old chunk methods in place until Task 10.
- [ ] **Step 4: Run `bun test`; expect PASS**

### Task 7: Canvas renderer with pan, zoom and autosave

**Files:**

- Create: `src/mainview/sceneRenderer.ts`, `src/mainview/MapCanvas.svelte`, `src/mainview/debounce.ts`, `src/mainview/debounce.test.ts`
- Modify: `src/mainview/App.svelte` (render `MapCanvas` instead of `MapView`)

**Interfaces:**

- Consumes: `parseSvg`, `serializeSvg` (Task 1); `shapeBounds`, `flatten` (Task 2); `lodLevel`, `lodPolyline`, `createGridIndex`, camera functions (Task 3); `createHistory` (Task 4); `api.readMapSvg`, `api.writeMapSvg` (Task 6).
- Produces:
  - `debounce.ts`: `export function createDebouncedSaver(save: () => Promise<void>, delayMs: number): { schedule(): void; flush(): Promise<void> }` (same behaviour as the one in `strokes.ts`, which is deleted in Task 10).
  - `sceneRenderer.ts`: `export function createSceneRenderer(): { setDocument(doc: MapDocument): void; draw(ctx: CanvasRenderingContext2D, camera: Camera, viewport: Viewport, ratio: number): void }`. `setDocument` diffs shapes by identity and updates the grid index only for changed ids; `draw` queries the grid with `viewBounds`, skips shapes whose bounds are under 0.5 px on screen, uses exact Béziers when `lodLevel(zoom)` is `null` and a cached `lodPolyline` (a `WeakMap<Shape, Map<number, Float64Array>>`) otherwise, honours layer visibility and draws layers bottom to top.

- [ ] **Step 1: Write failing tests** for `createDebouncedSaver`: `coalesces many schedule calls into one save`; `flush saves immediately when pending and cancels the timer`; `flush is a no-op when nothing is pending`; `a failing save does not leave a stuck timer`.
- [ ] **Step 2: Run `bun test src/mainview/debounce.test.ts`; expect FAIL**
- [ ] **Step 3: Implement** the saver, the renderer and `MapCanvas.svelte`: load with a visible "Loading map" state, parse, build history and renderer, size the two canvases to the container with the device pixel ratio, wheel zooms with `zoomAt`, drag with the Hand tool or Space pans with `panBy`, redraw on a dirty flag, save through the debounced saver at 1 s, flush on unmount, and show a visible error line when a save fails (retry on the next edit). Swap it into `App.svelte`.
- [ ] **Step 4: Run `bun test` and `npx tsc --noEmit`; expect PASS. Run the app (`hutch run start`), open a world, open Map: an empty canvas that pans and zooms.**

### Task 8: Tools (select, direct select, pen) and shortcuts

**Files:**

- Create: `src/mainview/overlayRenderer.ts`, `src/mainview/Toolbar.svelte`
- Modify: `src/mainview/MapCanvas.svelte`

**Interfaces:**

- Consumes: `pickShape`, `pickAnchorPart`, `moveShape`, `moveAnchorPart`, `deleteAnchor`, `addShape`, `removeShape`, `updateShape` (Task 4); `penPress`, `penDrag`, `penFinish` (Task 4); `createHistory` (Task 4); grid index (Task 3).
- Produces: `overlayRenderer.ts` `export function drawOverlay(ctx: CanvasRenderingContext2D, state: { camera: Camera; viewport: Viewport; ratio: number; selected: Shape[]; showAnchors: boolean; pen: PenState; cursor: Point | null }): void` (selection outline, anchors as squares, handles as lines with circles, the pen path preview including the next segment to the cursor); tool ids `"select" | "direct" | "pen" | "hand"` with shortcuts `V`, `A`, `P`, `H`; `Delete` removes selection or the selected anchor; `Cmd/Ctrl+Z`, `Cmd/Ctrl+Shift+Z` undo and redo; `Escape` cancels the pen path or clears selection; `Enter` finishes an open pen path.

- [ ] **Step 1: Wire the pointer handlers** in `MapCanvas.svelte` to the pure functions: select (pick via grid candidates, shift adds to selection, drag moves with one history commit on release), direct select (pick anchor part on selected shapes, drag with one commit on release), pen (press, drag and release per `penPress`/`penDrag`; closing adds a shape on the active layer with the current fill and stroke and commits; double-click or Enter finishes open), hand and Space pan. Pick tolerance and handle radius are 6 screen pixels divided by zoom.
- [ ] **Step 2: Manual verification in the running app**; expected: draw a closed smooth path with the pen, switch to direct select and drag an anchor and a handle, move the shape with select, Delete removes it, `Cmd+Z` restores it, `Cmd+Shift+Z` removes it again; Escape mid-pen discards the path; locked and hidden layers are not selectable (after Task 9).
- [ ] **Step 3: Run `bun test`, `npx tsc --noEmit`, `npx oxlint --deny-warnings --format=agent`; expect clean**

### Task 9: Properties bar, layers panel and generate dialog

**Files:**

- Create: `src/mainview/PropertiesBar.svelte`, `src/mainview/LayersPanel.svelte`, `src/mainview/GenerateDialog.svelte`, `src/mainview/generate.worker.ts`, `src/mainview/generateWorker.ts`
- Modify: `src/mainview/MapCanvas.svelte`

**Interfaces:**

- Consumes: `generateIsland` (Task 5); layer ops (Task 4).
- Produces: `generateWorker.ts` `export function generateInWorker(params: { preset: Preset; seed: number; size: number; origin: Point }): Promise<Shape[]>` (worker posts the shapes back; same request-id pattern as the existing `terrainWorker.ts`).

- [ ] **Step 1: Implement** the properties bar (fill and stroke colour inputs with a "none" toggle, stroke width) applying `updateShape` to the selection with one history commit per change; the layers panel (add, rename, reorder, visibility and lock toggles, delete, active layer highlight; deleting the active layer activates a neighbour; the last layer cannot be deleted); the generate dialog (preset, seed with re-roll, size) that runs the worker and adds the returned shapes to the active layer centred in the view, as one history commit.
- [ ] **Step 2: Manual verification in the running app**; expected: generate each of the four presets and get editable shapes with smooth coastlines; recolour a shape; hide, lock and reorder layers; a locked layer's shapes cannot be picked; a lake preset shows its water-coloured hole shape; undo removes a whole generated island in one step.
- [ ] **Step 3: Run `bun test`, `npx tsc --noEmit`, `npx oxlint --deny-warnings --format=agent`; expect clean**

### Task 10: Performance check, cleanup of the heightmap view and docs

**Files:**

- Create: `scripts/make-test-map.ts`
- Modify: `package.json` (script `"test-map": "bun scripts/make-test-map.ts"`, version `1.7.0`), `electrobun.config.ts` (version), `README.md`, `TODO.md`, `docs/map-performance.md`
- Delete: `src/mainview/MapView.svelte`, `MapPanel.svelte`, `chunkCache.ts` (+test), `chunkRender.ts` (+test), `chunkTools.ts` (+test), `mapLoader.ts` (+test), `strokes.ts` (+test), `terrain.worker.ts`, `terrainWorker.ts`, `src/core/brush.ts` (+test), `src/core/chunk.ts` (+test), `src/core/camera.ts` (+test), `scripts/make-test-world.ts`; chunk methods and types in `src/bun/files.ts`, `service.ts`, `api.ts`, `index.ts` and their tests. Keep `src/core/terrain.ts`.

- [ ] **Step 1: Write `scripts/make-test-map.ts`**: takes an output world folder and a shape count (default 10,000), generates islands with `generateIsland` at random origins on a large area (seeded random, varied presets) and writes `maps/map.svg` with `serializeSvg`; also prints the total anchor count. Run it with 10,000 shapes; expect a total near 1,000,000 anchors (adjust `size` and the fit error until it is, and record the values).
- [ ] **Step 2: Open that world in the app** and record in `docs/map-performance.md`: load time, frame time while panning and zooming across the whole range (time each animation-frame callback as before), time to move one anchor on a large shape, memory after a long pan. Pass: 60 fps panning, load under 2 s. Report any miss without relaxing the targets.
- [ ] **Step 3: Remove the heightmap view and everything only it used** (the delete list above), keeping `terrain.ts` and `terrain.test.ts`. Run `bun test`, `npx tsc --noEmit`, `npx oxlint --deny-warnings --format=agent`; expect all clean with no references to deleted modules.
- [ ] **Step 4: Update the README map section and `docs/map-performance.md`** for the vector canvas; add follow-ups to `TODO.md` (labels, boolean operations, pinning entries, 3D height source, per-layer files if saves get slow).

---

## Self-review notes

- Spec coverage: document model and SVG (1), Bézier, hit-testing, LOD and spatial index (2, 3), undo and redo, pen, picking, layers (4), generator as shape factory (5), storage and autosave (6, 7), two-canvas renderer with culling and LOD (7, 8), tools and properties (8, 9), performance budget and migration (10).
- Rulings baked in: LOD levels are powers of two of a 0.5 world-unit tolerance instead of the spec's fixed 1 to 16 px tolerances (same effect, simpler cache key); undo stores immutable snapshots with structural sharing instead of patches; holes from the generator become water-coloured shapes because shapes have no sub-paths in version 1; hit testing is pure geometry on flattened paths instead of canvas `isPointInPath`, so it is unit-testable.
- Types used across tasks (`Anchor`, `Shape`, `Layer`, `MapDocument`, `Bounds`, `Camera`, `Viewport`, `PenState`, `Point`) are defined in Tasks 1 to 5 and used consistently.
