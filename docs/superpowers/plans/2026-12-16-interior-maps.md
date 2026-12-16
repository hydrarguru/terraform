# Interior Maps Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Generate seeded floor plans (tavern, house, shop, keep, city block) as editable shapes and markers, stored as a separate map per place entry.

**Architecture:** A pure generator (`src/core/map/interior.ts`) lays out rooms by recursive subdivision and returns floor shapes, wall shapes and markers. An op adds them to the document as three layers. Per-entry maps are `maps/<entry>.svg`, read and written through the existing map API with an optional `name`; the map view switches between the world map and an interior.

**Tech Stack:** TypeScript, Bun (`bun test`), Svelte 5, Electrobun RPC.

**Spec:** `docs/superpowers/specs/2026-12-16-interior-maps-design.md`

## Global Constraints

- Plans are deterministic: same `kind`, `size`, `seed` give identical output (ids aside).
- Output is ordinary `Shape`/`Marker` data; no new storage format, no second render path.
- World map storage (`maps/map.svg`) and island generation are unchanged.
- No code comments except a one-line "why". Follow TDD: failing assertion before implementation.
- After code changes run `npx oxlint --fix` then `npx oxfmt`; before finishing `npx oxlint --deny-warnings --format=agent` and `bun test`.
- Branch `feat/interior-maps`. Bump the minor version in `package.json` and add a `CHANGELOG.md` entry (match its existing format).
- Deviation from the spec, decided here: generation runs on the main thread, not the worker. A plan is a few dozen rectangles; a worker adds a message type for no gain.

## Review Focus

- Smallest size of every kind still yields at least one room, a reachable entrance and no overlapping rooms.
- Seed `0` and very large seeds work and stay deterministic.
- Entry names with path characters (`../x`, `a/b`) can never read or write outside `maps/`.
- Opening an interior that has no file yet shows an empty map, not an error.
- Renaming an entry with no interior map does not fail; renaming one with a map moves the file.
- Switching maps with unsaved edits saves them to the right file first.
- A world marker with no entry offers no "Open interior map" action.

---

### Task 1: Room layout

**Files:**
- Create: `src/core/map/interior.ts`
- Test: `src/core/map/interior.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export const INTERIOR_KINDS = ["tavern", "house", "shop", "keep", "city block"] as const;
  export type InteriorKind = (typeof INTERIOR_KINDS)[number];
  export const INTERIOR_SIZES = ["small", "medium", "large"] as const;
  export type InteriorSize = (typeof INTERIOR_SIZES)[number];
  export type Room = { x: number; y: number; w: number; h: number };
  export type Opening = { x: number; y: number; horizontal: boolean };
  export type FixtureType = "bar" | "hearth" | "stairs";
  export type Fixture = { type: FixtureType; x: number; y: number };
  export type Layout = { width: number; height: number; rooms: Room[]; doors: Opening[]; fixtures: Fixture[] };
  export function layoutInterior(params: { kind: InteriorKind; size: InteriorSize; seed: number }): Layout;
  ```
  All coordinates are integer tiles. A door's `(x, y)` is the tile-grid point at the start of the wall segment it opens; `horizontal` is true when the wall runs along x.

- [ ] **Step 1: Write failing tests** in `interior.test.ts` (import from `./interior`):
  - `same inputs give the same layout`: `layoutInterior(p)` deep-equals itself for `seed` 0, 7 and `2**31`.
  - `different seeds give different layouts` for tavern/medium seeds 1 and 2.
  - `rooms tile the footprint`: for every kind except `city block`, summed room area equals `width * height`, and no two rooms overlap (pairwise rectangle test).
  - `rooms respect the minimum side`: every room side >= 3 tiles (>= 5 for `city block` lots).
  - `every room is reachable from the entrance` (not `city block`): treat rooms as nodes, each door as an edge between the two rooms whose shared wall contains it; the entrance is the one door on the footprint boundary; BFS from the room touching it reaches all rooms.
  - `exactly one entrance` on the footprint boundary for non-city kinds; for `city block` every lot has one door facing the footprint edge or the gap.
  - `tavern has a bar and a hearth; keep has stairs; house has a hearth; shop has a bar`.
  - `larger sizes give a larger footprint` for each kind (`small` < `medium` < `large` in area).
  - Run `bun test src/core/map/interior.test.ts`; confirm it fails on assertions (stub `layoutInterior` returning an empty layout first).

- [ ] **Step 2: Implement `layoutInterior`.** Base footprints in tiles, scaled by `small` 1, `medium` 1.5, `large` 2 (rounded): tavern 16x12, house 10x8, shop 10x8, keep 24x24, city block 32x32. Min room side 3 (5 for city block lots). Seeded PRNG: a small mulberry32 in the same file (no existing core PRNG). Algorithm: split a room along its longer side at a random tile leaving both parts >= min side, recurse while a room is larger than a per-kind cap (tavern/shop/house: area > 36; keep: area > 64; city block: area > 80); each split adds one door at a random tile on the dividing wall within the overlap of the two sides (this guarantees connectivity by induction). Add one entrance on a random footprint edge tile of the largest room. Fixtures go in the largest room (bar, hearth) or a corner room (stairs), by kind as in the tests. City block: no interior doors; each lot gets one door on a side facing the footprint edge or an adjacent split line, and no fixtures.

- [ ] **Step 3: Run tests, expect PASS. Commit** `feat: lay out interior rooms`.

### Task 2: Shapes, markers and marker types

**Files:**
- Modify: `src/core/map/interior.ts`, `src/core/map/markerTypes.ts`, `src/mainview/map/markerIcons.ts`
- Test: `src/core/map/interior.test.ts`, `src/core/map/markerTypes.test.ts`

**Interfaces:**
- Consumes: `Layout`, `layoutInterior` (Task 1); `corner`, `newId`, `Shape`, `Marker` from `./vector`.
- Produces:
  ```ts
  export const TILE_SIZE = 8;
  export type Interior = { floors: Shape[]; walls: Shape[]; markers: Marker[] };
  export function generateInterior(params: {
    kind: InteriorKind; size: InteriorSize; seed: number; origin: { x: number; y: number };
  }): Interior;
  ```
  `MARKER_TYPES` gains `"door"`, `"stairs"`, `"hearth"`, `"bar"`.

- [ ] **Step 1: Write failing tests:**
  - `floors are one closed shape per room, in world units`: shape count equals room count; each shape's anchor bounds equal `room * TILE_SIZE` offset so the footprint is centred on `origin`.
  - `walls outline every room with a stroke and no fill`.
  - `markers: one door marker per door at the wall midpoint, one per fixture, typed door/bar/hearth/stairs`.
  - `all shapes share one group` so the plan moves as a unit.
  - markerTypes/markerIcons existing tests must keep passing: add four types and four visually distinct lucide-style icons in `markerIcons.ts` (the file's own format); the test "types have different icons" enforces distinctness.

- [ ] **Step 2: Implement** `generateInterior` using `corner` anchors (rectangles). Floor fill `#d8c7a4`, wall stroke `#3b2f26` width 2; city block floors use `#b9b2a4`.
- [ ] **Step 3: Run `bun test`, expect PASS. Commit** `feat: generate interior shapes and markers`.

### Task 3: Add an interior to a document

**Files:**
- Modify: `src/core/map/ops.ts`
- Test: `src/core/map/ops.test.ts`

**Interfaces:**
- Consumes: `Interior` (Task 2), existing `addLayer` and `addShape`/`addMarker` conventions in `ops.ts` and `markers.ts`.
- Produces: `export function addInterior(doc: MapDocument, interior: Interior): MapDocument` appending three layers named `Floors`, `Walls`, `Doors & fixtures` (floors lowest, markers topmost), leaving existing layers untouched.

- [ ] **Step 1: Failing tests:** doc layer count grows by 3; names and order as above; shapes land in the right layers; markers land in the third layer; the input document is not mutated; adding twice yields six layers.
- [ ] **Step 2: Implement; run `bun test src/core/map`, expect PASS. Commit** `feat: add interior layers to a map`.

### Task 4: Generate interior dialog

**Files:**
- Create: `src/mainview/dialogs/InteriorDialog.svelte`
- Modify: `src/mainview/map/MapCanvas.svelte` (toolbar button beside "Generate terrain", handler, dialog mount)

**Interfaces:**
- Consumes: `generateInterior`, `INTERIOR_KINDS`, `INTERIOR_SIZES` (Tasks 1-2), `addInterior` (Task 3), `rollSeed` from `core/map/generate`.
- Produces: dialog props `{ onGenerate: (params: { kind: InteriorKind; size: InteriorSize; seed: number }) => void; onClose: () => void }`.

- [ ] **Step 1:** Build the dialog from `GenerateDialog.svelte`'s structure and styles: kind select, size select, seed field with a re-roll dice button (default `rollSeed()`), Generate and Cancel. Reuse `Select` and `modal`.
- [ ] **Step 2:** In `MapCanvas.svelte`, add a **Generate interior** button next to Generate terrain. On generate, place the plan at the viewport centre (same as `generate()`), `commit(addInterior(doc, interior))`, and select the new floor shapes. No active-layer check is needed because new layers are added.
- [ ] **Step 3:** Run the app (`hutch run start`), generate each kind, confirm layers, shapes and markers appear and undo removes them in one step. Run `bun test`. Commit `feat: generate interiors from the map toolbar`.

### Task 5: Per-entry map storage

**Files:**
- Modify: `src/bun/files.ts`, `src/bun/service.ts`, `src/shared/api.ts`
- Test: `src/bun/files.test.ts`, `src/bun/service.test.ts`

**Interfaces:**
- Produces: `readMapSvg(params: { name?: string })` and `writeMapSvg(params: { svg: string; name?: string })` in `Api`; `World.readMapSvg(name?)`, `World.writeMapSvg(text, name?)`; a name maps to `maps/<name>.svg`, no name to `maps/map.svg`. Names go through `isValidEntryName`; an invalid name rejects.

- [ ] **Step 1: Failing tests:** write then read with a name round-trips and leaves `map.svg` alone; reading a missing named map returns `null`; names `../x`, `a/b`, `` reject and write nothing outside `maps/`; `service.rename` moves `maps/<old>.svg` to `maps/<new>.svg` when present and succeeds when absent.
- [ ] **Step 2: Implement** by resolving the path from the optional name in `files.ts`; in `service.ts` `rename`, also rename the interior file via a new `World.renameMapSvg(oldName, newName)` that ignores a missing source.
- [ ] **Step 3: Run `bun test`, expect PASS. Commit** `feat: store an interior map per entry`.

### Task 6: Switch between world and interior maps

**Files:**
- Modify: `src/mainview/App.svelte`, `src/mainview/map/MapCanvas.svelte`

**Interfaces:**
- Consumes: named `readMapSvg`/`writeMapSvg` (Task 5).
- Produces: `MapCanvas` props `mapName: string | null` (null is the world map), `onOpenMap: (name: string | null) => void`.

- [ ] **Step 1:** `App.svelte` holds `openMap: string | null` and renders `<MapCanvas mapName={openMap} onOpenMap=... />` inside `{#key openMap}` so each map mounts fresh. Before the key changes, the old canvas must save: have `onOpenMap` run the same save-first path the app uses for entry switches (`afterSave`), and confirm `MapCanvas` flushes its debounced saver on destroy.
- [ ] **Step 2:** `MapCanvas` passes `name: mapName ?? undefined` to `readMapSvg`/`writeMapSvg`; a missing interior file loads `emptyDocument()` (existing `null` path).
- [ ] **Step 3:** On the world map, a marker with an `entry` gets a context-menu item **Open interior map** calling `onOpenMap(marker.entry)`. Inside an interior, the map bar shows the entry name and a **Back to world map** button calling `onOpenMap(null)`. Markers without an entry show neither.
- [ ] **Step 4:** Manual check in the app: link a marker to an entry, open its interior, generate a tavern, go back, reopen, rename the entry, reopen: plan persists each time. Edit then switch immediately: edit persists.
- [ ] **Step 5:** Update `README.md` (feature line and map paragraph), bump the version, add the `CHANGELOG.md` entry. Run oxlint, oxfmt, `bun test`. Commit `feat: open interior maps from entry markers`.
