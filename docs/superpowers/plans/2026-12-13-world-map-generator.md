# World Map Generator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a Map view where the user generates noise-based landmasses in square chunks, extends the world chunk by chunk, and hand-paints chunks, staying smooth at any world size.

**Architecture:** Pure terrain and camera logic in `src/core` (unit-tested), chunk files and a chunk index in the world folder via `src/bun/files.ts` and RPC, and a canvas Map view in `src/mainview` that draws cached per-chunk bitmaps for visible chunks only. Generation runs in a Web Worker that imports core directly.

**Tech Stack:** TypeScript, Bun test, Svelte 5, Electrobun RPC, canvas and Web Worker (no new dependencies).

**Spec:** `docs/superpowers/specs/2026-12-13-world-map-generator-design.md`

## Global Constraints

- Chunk size 64 by 64 cells; heights are `Uint8Array` values 0 to 255; sea level 128 (both stored in `maps/map.json`).
- Chunk file: `maps/<x>_<y>.json` = `{ preset, seed, painted, heights }`, `heights` is base64 of `chunkSize * chunkSize` bytes. Coordinates are integers and may be negative.
- `maps/map.json` = `{ chunkSize, seaLevel, seed, chunks: [{ x, y, painted }] }`; rebuilt from the folder if missing or out of sync.
- Presets: `island`, `archipelago`, `continent`, `lake`.
- No new dependencies; noise is written in-house.
- Per-frame cost bounded by the viewport; at most about 2,500 chunks visible (minimum zoom clamp); LRU cap 400 chunks; thumbnail 8 by 8.
- Core stays pure (no I/O); follow existing `World` pattern for storage and `Api` for RPC.
- After code changes run `npx oxlint --fix` then `npx oxfmt`; before finishing `npx oxlint --deny-warnings --format=agent`. Commit steps run only when the user asks.
- Comments only for non-obvious why; no inline TODOs (use `TODO.md`).

## Review Focus

1. Negative chunk coordinates (`-3_-7`) round-trip through file names, index and camera math.
2. Corrupt or missing chunk file, or `map.json` missing or out of sync: skipped or rebuilt, never fatal.
3. Regenerating a painted chunk: confirmation required, cancel keeps heights untouched.
4. Brush at a chunk edge or with a radius larger than the chunk: clamps, no out-of-range writes.
5. Camera at extreme zoom or far from origin (coordinates around 1,000,000): visible set stays bounded and finite.

---

### Task 1: Terrain generation

**Files:**

- Create: `src/core/terrain.ts`
- Test: `src/core/terrain.test.ts`

**Interfaces:**

- Produces:
  - `export const CHUNK_SIZE = 64; export const SEA_LEVEL = 128;`
  - `export const PRESETS = ["island", "archipelago", "continent", "lake"] as const; export type Preset = (typeof PRESETS)[number];`
  - `export function generateChunk(params: { x: number; y: number; seed: number; preset: Preset; chunkSize?: number }): Uint8Array`

- [ ] **Step 1: Write failing tests**
  - `same params give identical heights` (two calls, `toEqual`).
  - `different seed changes heights` (some cell differs).
  - `heights length is chunkSize squared` for a custom `chunkSize: 16`.
  - `continent chunks match along a shared border`: right column of chunk (0,0) is within 8 of left column of chunk (1,0) for every row (noise sampled in world coordinates, adjacent cells differ by a small step).
  - `island edge cells are below SEA_LEVEL`, all four edges, for seeds 1 to 5.
  - `island center is above SEA_LEVEL` for seeds 1 to 5.
  - `lake center is below SEA_LEVEL`.
  - `archipelago has both land and sea cells`.
- [ ] **Step 2: Run `bun test src/core/terrain.test.ts`; expect FAIL on missing export**
- [ ] **Step 3: Implement `generateChunk`** in `src/core/terrain.ts`: seeded integer-hash value noise with smooth interpolation, summed over 4 octaves, sampled at world coordinates (`x * chunkSize + cx`) divided by a per-preset scale. Island and archipelago multiply by a radial falloff from the chunk center (archipelago with higher frequency and a weaker mask so several peaks form); continent uses low frequency, no mask; lake inverts the center with a radial term. Output scaled and clamped to 0..255. Tune constants until the Step 1 assertions pass.
- [ ] **Step 4: Run tests; expect PASS**

### Task 2: Brush tools

**Files:**

- Create: `src/core/brush.ts`
- Test: `src/core/brush.test.ts`

**Interfaces:**

- Consumes: `CHUNK_SIZE` from Task 1.
- Produces:
  - `export function paint(heights: Uint8Array, params: { cx: number; cy: number; radius: number; delta: number; chunkSize?: number }): Uint8Array`
  - `export function smooth(heights: Uint8Array, params: { cx: number; cy: number; radius: number; chunkSize?: number }): Uint8Array`
  - Both return a new array and never mutate the input.

- [ ] **Step 1: Write failing tests**
  - `paint raises the center cell by delta`.
  - `paint falls off with distance` (cell at radius edge changes less than center).
  - `paint does not touch cells outside the radius`.
  - `paint clamps to 255 and to 0`.
  - `paint at a corner with radius 100 writes only in range` (no throw, length unchanged).
  - `paint does not mutate its input`.
  - `smooth moves a spike toward its neighbors average`.
  - `smooth leaves a flat area unchanged`.
- [ ] **Step 2: Run `bun test src/core/brush.test.ts`; expect FAIL**
- [ ] **Step 3: Implement both functions**: linear falloff `1 - dist / radius` for `paint`; `smooth` blends each cell in the radius with the mean of its 3 by 3 neighborhood weighted by the same falloff.
- [ ] **Step 4: Run tests; expect PASS**

### Task 3: Camera and visible chunks

**Files:**

- Create: `src/core/camera.ts`
- Test: `src/core/camera.test.ts`

**Interfaces:**

- Produces:
  - `export type Camera = { x: number; y: number; zoom: number }` (`x`, `y` = world-cell coordinate at the viewport's top-left; `zoom` = screen pixels per cell).
  - `export type Viewport = { width: number; height: number }`
  - `export type ChunkCoord = { x: number; y: number }`
  - `export const MAX_VISIBLE_CHUNKS = 2500;`
  - `export function chunkKey(c: ChunkCoord): string` (`"x_y"`) and `export function parseChunkKey(key: string): ChunkCoord | null`.
  - `export function minZoom(viewport: Viewport, chunkSize: number): number` (zoom below which more than `MAX_VISIBLE_CHUNKS` would show).
  - `export function clampZoom(zoom: number, viewport: Viewport, chunkSize: number): number` (between `minZoom` and 32).
  - `export function visibleChunks(camera: Camera, viewport: Viewport, chunkSize: number, margin?: number): ChunkCoord[]`

- [ ] **Step 1: Write failing tests**
  - `chunkKey and parseChunkKey round-trip negative coords` (`-3_-7`).
  - `parseChunkKey rejects malformed keys` (`"a_b"`, `"1"`, `"1_2_3"`, `"1.5_2"`) returning `null`.
  - `visibleChunks returns the chunks covering the viewport`: camera at origin, zoom 1, viewport 128 by 64, chunkSize 64 returns `(0,0)` and `(1,0)` only.
  - `margin adds a ring of chunks`.
  - `negative camera positions include negative chunks`.
  - `visible count stays at or below MAX_VISIBLE_CHUNKS at clampZoom of a tiny zoom` for a 1920 by 1080 viewport.
  - `camera at 1,000,000 cells still returns a finite bounded list`.
- [ ] **Step 2: Run `bun test src/core/camera.test.ts`; expect FAIL**
- [ ] **Step 3: Implement** with floor division on the camera rectangle; `minZoom` derives from `MAX_VISIBLE_CHUNKS`, viewport area and chunk size.
- [ ] **Step 4: Run tests; expect PASS**

### Task 4: Chunk codec, map index and storage

**Files:**

- Create: `src/core/chunk.ts`, `src/core/chunk.test.ts`
- Modify: `src/bun/files.ts`, `src/bun/files.test.ts`

**Interfaces:**

- Consumes: `Preset`, `CHUNK_SIZE`, `SEA_LEVEL` (Task 1); `ChunkCoord`, `chunkKey`, `parseChunkKey` (Task 3).
- Produces (core):
  - `export type Chunk = { preset: Preset; seed: number; painted: boolean; heights: Uint8Array }`
  - `export type MapInfo = { chunkSize: number; seaLevel: number; seed: number; chunks: (ChunkCoord & { painted: boolean })[] }`
  - `export function encodeChunk(chunk: Chunk): string` (JSON text) and `export function decodeChunk(text: string, chunkSize: number): Chunk | null` (`null` for invalid JSON, wrong heights length, or unknown preset).
- Produces (`World` type additions in `src/bun/files.ts`):
  - `readMap(): Promise<MapInfo>`
  - `readChunks(coords: ChunkCoord[]): Promise<(Chunk | null)[]>` (same order; `null` for missing or corrupt)
  - `writeChunk(coord: ChunkCoord, chunk: Chunk): Promise<void>` (atomic temp-then-rename like `writeEntry`; updates the index in `map.json`)
  - `deleteChunk(coord: ChunkCoord): Promise<void>`

- [ ] **Step 1: Write failing core tests**: `encode then decode round-trips heights and flags`; `decode returns null for wrong length`; `decode returns null for unknown preset`; `decode returns null for non-JSON`.
- [ ] **Step 2: Run `bun test src/core/chunk.test.ts`; expect FAIL**
- [ ] **Step 3: Implement codec** (base64 helpers that work in both bun and the webview: chunked `String.fromCharCode` plus `btoa`/`atob`, since core cannot use `Buffer`).
- [ ] **Step 4: Run tests; expect PASS**
- [ ] **Step 5: Write failing storage tests** in `src/bun/files.test.ts` (temp-folder pattern already used there): `readMap on a fresh world returns defaults and no chunks`; `writeChunk then readChunks round-trips, including coordinate -3,-7`; `readMap lists written chunks with painted flags`; `readChunks returns null for a corrupt chunk file and still returns others`; `readMap rebuilds the index when map.json is deleted`; `readMap rebuilds when a chunk file exists that the index lacks`; `deleteChunk removes it from disk and index`; `openWorld creates no maps folder until first write` (the entries and images folders behavior is unchanged).
- [ ] **Step 6: Run `bun test src/bun/files.test.ts`; expect FAIL**
- [ ] **Step 7: Implement** the four methods in `openWorld` under `join(root, "maps")`; `readMap` reads `map.json`, and if absent or if the set of `x_y.json` files differs from `chunks`, rescans the folder with `parseChunkKey`, rewrites `map.json` and returns it. Defaults: `chunkSize: CHUNK_SIZE`, `seaLevel: SEA_LEVEL`, `seed: 1`.
- [ ] **Step 8: Run `bun test`; expect PASS**

### Task 5: RPC for the map

**Files:**

- Modify: `src/shared/api.ts`, `src/bun/service.ts`, `src/bun/index.ts`, `src/bun/service.test.ts`

**Interfaces:**

- Consumes: `World` methods (Task 4).
- Produces in `Api`:
  - `mapInfo(params: {}): Promise<MapInfo>`
  - `readChunks(params: { coords: ChunkCoord[] }): Promise<(ChunkPayload | null)[]>` where `ChunkPayload = { preset: Preset; seed: number; painted: boolean; heights: string }` (heights base64, so it crosses RPC as JSON)
  - `saveChunk(params: { coord: ChunkCoord; chunk: ChunkPayload }): Promise<void>`
  - `removeChunk(params: { coord: ChunkCoord }): Promise<void>`

- [ ] **Step 1: Write failing service tests** (using the existing service test setup): `mapInfo returns an empty map for a new world`; `saveChunk then readChunks returns the same payload`; `readChunks returns null for a chunk that was never saved`; `removeChunk makes the chunk disappear from mapInfo`; `saveChunk rejects heights of the wrong length` (throws).
- [ ] **Step 2: Run `bun test src/bun/service.test.ts`; expect FAIL**
- [ ] **Step 3: Implement** the four service methods (convert payload to `Chunk` with `decodeChunk`/`encodeChunk`, validate length), add them to `Api`, and wire handlers in `src/bun/index.ts` the same way the existing ones are.
- [ ] **Step 4: Run `bun test`; expect PASS**

### Task 6: Chunk cache and renderer

**Files:**

- Create: `src/mainview/chunkCache.ts`, `src/mainview/chunkCache.test.ts`, `src/mainview/chunkRender.ts`, `src/mainview/chunkRender.test.ts`

**Interfaces:**

- Consumes: `ChunkCoord`, `chunkKey` (Task 3).
- Produces:
  - `export class LruCache<V> { constructor(capacity: number, onEvict?: (key: string, value: V) => void); get(key: string): V | undefined; set(key: string, value: V): void; has(key: string): boolean; delete(key: string): void; get size(): number }` (`get` marks recently used).
  - `export function heightColor(height: number, seaLevel: number): [number, number, number]` (deep water, shallow, beach, land, highland, peak bands).
  - `export function heightsToRgba(heights: Uint8Array, seaLevel: number): Uint8ClampedArray`
  - `export function thumbnailRgba(heights: Uint8Array, chunkSize: number, seaLevel: number): Uint8ClampedArray` (8 by 8, mean height per block).

- [ ] **Step 1: Write failing tests**: `LruCache evicts the least recently used past capacity`; `get refreshes recency so the touched key survives`; `onEvict is called with the evicted key and value`; `size never exceeds capacity`; `heightColor is bluish below seaLevel and not above` (blue channel greater than red below, red greater than blue above); `heightsToRgba has 4 bytes per cell and opaque alpha`; `thumbnailRgba is 8*8*4 bytes and a uniform chunk gives a uniform thumbnail`.
- [ ] **Step 2: Run `bun test src/mainview/chunkCache.test.ts src/mainview/chunkRender.test.ts`; expect FAIL**
- [ ] **Step 3: Implement** with a `Map` for LRU ordering (delete and re-insert on `get`).
- [ ] **Step 4: Run tests; expect PASS**

### Task 7: Map view (read-only, pan and zoom)

**Files:**

- Create: `src/mainview/MapView.svelte`, `src/mainview/mapLoader.ts`, `src/mainview/mapLoader.test.ts`
- Modify: `src/mainview/App.svelte`, `src/mainview/api.ts` (only if the proxy needs no change, leave untouched)

**Interfaces:**

- Consumes: `visibleChunks`, `clampZoom`, `chunkKey` (Task 3); `LruCache`, `heightsToRgba`, `thumbnailRgba` (Task 6); `api.mapInfo`, `api.readChunks` (Task 5).
- Produces:
  - `export function createMapLoader(deps: { readChunks: (coords: ChunkCoord[]) => Promise<(ChunkPayload | null)[]>; capacity: number }): { request(coords: ChunkCoord[]): void; get(coord: ChunkCoord): ChunkPayload | undefined; onLoaded(cb: () => void): void }` — requests only coords that are neither cached nor in flight, fetches them in one batched call, caches in an `LruCache`.

- [ ] **Step 1: Write failing tests** for `createMapLoader` with a fake `readChunks`: `request fetches missing coords in a single batch call`; `already cached coords are not fetched again`; `in-flight coords are not requested twice`; `onLoaded fires after a batch resolves`; `a null result is cached as absent and not refetched`; `loader never holds more than capacity chunks`.
- [ ] **Step 2: Run `bun test src/mainview/mapLoader.test.ts`; expect FAIL**
- [ ] **Step 3: Implement `createMapLoader`**, then `MapView.svelte`: one canvas sized to its container; camera state; wheel zooms around the cursor using `clampZoom`; drag pans; a `requestAnimationFrame` redraw only when camera or loaded data changes (dirty flag, no continuous loop). Per chunk a bitmap (`OffscreenCanvas` from `heightsToRgba`) is built once and kept alongside the loader's entry; draw the thumbnail when `chunkSize * zoom < 24`, else the full bitmap with `imageSmoothingEnabled = false`. Only chunks in the map index are requested and drawn. Add a Map toggle in `App.svelte` next to the existing sidebar controls that swaps the editor area for `MapView`.
- [ ] **Step 4: Run `bun test`; expect PASS. Then run the app (`hutch run start`), open a world, switch to Map, confirm an empty map shows and the toggle returns to entries.**

### Task 8: Add and regenerate chunks (worker)

**Files:**

- Create: `src/mainview/terrain.worker.ts`, `src/mainview/chunkTools.ts`, `src/mainview/chunkTools.test.ts`
- Modify: `src/mainview/MapView.svelte`, `vite.config.ts` (only if the worker import needs it)

**Interfaces:**

- Consumes: `generateChunk`, `Preset`, `PRESETS` (Task 1); `saveChunk` (Task 5); loader (Task 7).
- Produces:
  - Worker message protocol: in `{ id: number; x: number; y: number; seed: number; preset: Preset; chunkSize: number }`, out `{ id: number; heights: Uint8Array }`.
  - `export function addableSlots(index: ChunkCoord[]): ChunkCoord[]` — empty coordinates 4-adjacent to an existing chunk, or just `(0,0)` when the index is empty.
  - `export function needsRegenerateConfirm(chunk: { painted: boolean }): boolean`

- [ ] **Step 1: Write failing tests**: `addableSlots returns (0,0) for an empty map`; `addableSlots returns only empty 4-neighbors without duplicates`; `addableSlots includes negative neighbors`; `needsRegenerateConfirm is true for painted, false otherwise`.
- [ ] **Step 2: Run `bun test src/mainview/chunkTools.test.ts`; expect FAIL**
- [ ] **Step 3: Implement** both functions and the worker (calls `generateChunk`, posts the result, transfers the buffer). In `MapView.svelte`: draw an add button (preset menu) on addable slots in view; adding posts to the worker, then `saveChunk` with `painted: false`, then updates index and loader. Selecting a chunk shows a panel with preset select, seed re-roll and Regenerate; regenerate on a painted chunk calls `window.confirm` first and does nothing on cancel. Remove chunk button calls `removeChunk` with the same confirmation when painted.
- [ ] **Step 4: Run `bun test`; expect PASS. Manually add three adjacent continent chunks and confirm borders line up; regenerate a chunk; confirm cancel keeps it.**

### Task 9: Painting, debounced save and undo

**Files:**

- Create: `src/mainview/strokes.ts`, `src/mainview/strokes.test.ts`
- Modify: `src/mainview/MapView.svelte`

**Interfaces:**

- Consumes: `paint`, `smooth` (Task 2); `saveChunk` (Task 5).
- Produces:
  - `export function createUndoStack(limit?: number): { push(heights: Uint8Array): void; pop(): Uint8Array | undefined; clear(): void; get size(): number }` (default limit 20, oldest dropped).
  - `export function createDebouncedSaver(save: () => Promise<void>, delayMs: number): { schedule(): void; flush(): Promise<void> }`.

- [ ] **Step 1: Write failing tests**: `undo stack pops in reverse order`; `undo stack drops the oldest past the limit`; `clear empties the stack`; `saver coalesces many schedule calls into one save` (fake timers or injected clock); `flush saves immediately when pending and is a no-op otherwise`.
- [ ] **Step 2: Run `bun test src/mainview/strokes.test.ts`; expect FAIL**
- [ ] **Step 3: Implement both helpers.** In `MapView.svelte` add tools raise, lower, smooth with a brush radius slider. On pointer down in a selected chunk push the current heights to the undo stack, then apply `paint`/`smooth` for each pointer move (cell computed from camera and chunk origin; ignore moves outside the chunk), re-render only that chunk's bitmap and thumbnail, mark `painted: true`, and `schedule()` a save (500 ms); pointer up calls `flush()`. `Cmd/Ctrl+Z` pops the stack, re-renders and saves. Switching chunk or leaving the Map view flushes and clears the stack.
- [ ] **Step 4: Run `bun test`; expect PASS. Manually paint across a stroke, confirm one save per stroke (check the chunk file's modified time), undo, and that a painted chunk reloads painted after restart.**

### Task 10: Performance check

**Files:**

- Create: `scripts/make-test-world.ts`, `docs/map-performance.md`
- Modify: `package.json` (add script `"test-world": "bun scripts/make-test-world.ts"`), `README.md` (Map section), `TODO.md` (follow-ups: map-to-entry links)

**Interfaces:**

- Consumes: `generateChunk`, `encodeChunk` (Tasks 1, 4).

- [ ] **Step 1: Write `scripts/make-test-world.ts`**: takes an output folder and a side length (default 100) and writes a `side * side` grid of continent chunks plus `map.json` in the Task 4 format. Run `bun run test-world <scratch folder> 100`; expect 10,000 chunk files and a valid `map.json`.
- [ ] **Step 2: Open that folder as a world** in the app, switch to Map and pan and zoom across the full range. Record in `docs/map-performance.md`: frame rate while panning (browser performance panel), time to first paint of the Map view, memory after a long pan, and the visible chunk count at minimum zoom. Pass: 60 fps panning, first paint without reading chunk heights, memory flat after the LRU cap is reached. Report any miss rather than adjusting the targets.
- [ ] **Step 3: Add the README Map section** (what it does, `maps/` layout) and run `npx oxlint --fix`, `npx oxfmt`, `npx oxlint --deny-warnings --format=agent` and `bun test`; expect clean and all passing.

---

## Self-review notes

- Spec coverage: generation and presets (1), painting and smooth (2, 9), grid and negative coords (3, 4), sparse storage, index and rebuild (4), batched API (5), LRU, thumbnails, bitmaps (6, 7), worker generation and confirm-on-regenerate (8), debounced saves and undo (9), perf target (10).
- Types used across tasks (`ChunkCoord`, `Chunk`, `ChunkPayload`, `MapInfo`, `Preset`) are defined in Tasks 1, 3, 4 and 5 and used consistently.
- Not covered by design: map-to-entry links, biomes, image export (spec non-goals).
