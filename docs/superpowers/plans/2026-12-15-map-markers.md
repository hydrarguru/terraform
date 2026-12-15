# Map Markers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Place, move, delete, persist and link point markers on the map.

**Architecture:** Markers live in an optional `Layer.markers` list, so hide/lock/undo come with the layer and document history. Pure logic goes in `src/core/markers.ts`; `MapCanvas.svelte` wires the tool, selection and drag; the overlay canvas draws them; a small dialog links an entry.

**Tech Stack:** Bun test, Svelte 5, canvas 2D.

**Spec:** `docs/superpowers/specs/2026-12-15-map-markers-design.md`

## Global Constraints

- Old map files without markers must still load; `Layer.markers` is optional.
- Markers are serialized as `<circle>` directly inside the layer `<g>`, never a nested `<g>` (`parseSvg` matches layers with a non-greedy `<g>...</g>`).
- Hidden or locked layers: their markers are not drawn-as-interactive, not pickable, not movable.
- No code comments; run `npx oxlint --fix`, `npx oxfmt` after changes and `npx oxlint --deny-warnings --format=agent` before finishing.
- Bump minor version in `package.json` (1.8.0 to 1.9.0) and add a CHANGELOG `Unreleased` entry in the last task.

## Review Focus

- Label or entry name containing `&`, `<`, `"`: must round-trip through SVG.
- Marker with non-finite `data-x`/`data-y` in a hand-edited file: dropped, not loaded as NaN.
- Marker on a locked or hidden layer: cannot be picked or dragged.
- Marker linked to an entry that was later deleted or renamed: still draws (as linked), double-click offers re-linking rather than opening a missing tab.
- Undo after dropping or dragging a marker restores the previous position or removes it.

---

### Task 1: Marker model and SVG round-trip

**Files:**

- Modify: `src/core/vector.ts`, `src/core/svg.ts`
- Test: `src/core/svg.test.ts`

**Interfaces:**

- Produces: `type Marker = { id: string; x: number; y: number; entry?: string; label?: string }`; `Layer.markers?: Marker[]`.

- [ ] **Step 1: Write failing tests in `svg.test.ts`**
  - `markers round-trip`: a layer with `markers: [{ id: "m1", x: 10.5, y: -3, entry: "Aldermere", label: 'A & "B" <c>' }, { id: "m2", x: 0, y: 0 }]` survives `parseSvg(serializeSvg(doc))` deeply equal.
  - `layer without markers parses with no markers key`: `parseSvg(serializeSvg(emptyDocument())).layers[0]` has `markers === undefined`.
  - `marker with non-finite coordinates is dropped`: input `<g data-layer-id="a"><circle data-id="m" data-x="abc" data-y="1"/></g>` yields no markers.
  - `markers do not disturb shapes`: a layer with one shape and one marker parses back with both.
- [ ] **Step 2: Run `bun test src/core/svg.test.ts`.** Expected: FAIL on assertions (markers missing).
- [ ] **Step 3: Implement.** Add `Marker` and `markers?` to `vector.ts`. In `svg.ts`: `serializeMarker(marker): string` emitting `<circle data-id data-x data-y [data-entry] [data-label] r="4"/>` using `escapeText` and `round`; append after the shapes in `serializeLayer` only when `markers?.length`. In `parseSvg`, read `<circle\b...>` matches per layer via `readAttributes`, drop non-finite coordinates, set `markers` only when non-empty.
- [ ] **Step 4: Run the same command.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: marker model and svg persistence`.

### Task 2: Marker operations and picking

**Files:**

- Create: `src/core/markers.ts`
- Test: `src/core/markers.test.ts`

**Interfaces:**

- Consumes: `MapDocument`, `Marker`, `Layer` from `vector.ts`; `newId`.
- Produces (all pure, return a new `MapDocument`):
  - `addMarker(doc: MapDocument, layerId: string, x: number, y: number): { doc: MapDocument; id: string }`
  - `moveMarker(doc: MapDocument, id: string, x: number, y: number): MapDocument`
  - `updateMarker(doc: MapDocument, id: string, patch: Partial<Pick<Marker, "entry" | "label">>): MapDocument` (an `undefined` or empty-string value removes the key)
  - `removeMarker(doc: MapDocument, id: string): MapDocument`
  - `findMarker(doc: MapDocument, id: string): { marker: Marker; layer: Layer } | null`
  - `pickMarker(doc: MapDocument, x: number, y: number, radius: number): string | null` (topmost layer first, last marker first; skips hidden and locked layers; hit when distance `<= radius`)

- [ ] **Step 1: Write failing tests** covering each function: add puts the marker on the named layer and returns its id; move changes only that marker; update sets and clears `entry`/`label`; remove deletes it; find returns the owning layer; `pickMarker` returns the id within radius, `null` outside, `null` on a locked layer, `null` on a hidden layer, and the later marker when two overlap.
- [ ] **Step 2: Run `bun test src/core/markers.test.ts`.** Expected: FAIL (module missing assertions via stub exports throwing).
- [ ] **Step 3: Implement** the signatures above in `markers.ts` with one private `mapMarkers(doc, fn)` helper reused by move/update/remove.
- [ ] **Step 4: Run the command.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: marker operations and picking`.

### Task 3: Draw markers on the overlay

**Files:**

- Modify: `src/mainview/overlayRenderer.ts`

**Interfaces:**

- Consumes: `Marker`, `Layer`.
- Produces: `OverlayState.markers: { marker: Marker; selected: boolean }[]` (visible layers only; the caller filters).

- [ ] **Step 1: Implement `drawMarker(ctx, marker, selected, unit)`** in `overlayRenderer.ts`: fixed 8px radius at screen scale (multiply by `unit`). Linked (`marker.entry` set): filled `ACCENT` pin; plain: white fill with `ACCENT` outline. Selected: extra 2px outer ring. Call it for every entry of `state.markers` in `drawOverlay` after locked shapes.
- [ ] **Step 2: Verify visually in Task 4** (canvas drawing has no unit test; this is stated as a verification gap).
- [ ] **Step 3: Commit** `feat: draw markers on the overlay`.

### Task 4: Marker tool, select, drag and delete in MapCanvas

**Files:**

- Modify: `src/mainview/Toolbar.svelte`, `src/mainview/MapCanvas.svelte`

**Interfaces:**

- Consumes: Task 2 functions; Task 3 `OverlayState.markers`.
- Produces: `Tool` gains `"marker"`; `MapCanvas` state `selectedMarkerId: string | null`.

- [ ] **Step 1: Toolbar.** Add `{ id: "marker", label: "Marker", key: "M", icon: MapPin }` (from `@lucide/svelte`) and extend the `Tool` type.
- [ ] **Step 2: MapCanvas wiring.**
  - `TOOL_KEYS.m = "marker"`.
  - In `onPointerDown`: with the marker tool, `commit(addMarker(doc, activeLayerId, point.x, point.y).doc)`, select the new id, return. Skip when the active layer is locked or hidden.
  - In `pressSelect`: first `pickMarker(doc, point.x, point.y, tolerance())`; if hit, set `selectedMarkerId`, clear `selectedIds`, and start `drag = { kind: "marker", base: doc, id, grab }`. Clicking elsewhere clears `selectedMarkerId`.
  - In `onPointerMove`/`onPointerUp`: handle `kind: "marker"` with `moveMarker`, committing to history on release only if the document changed (same pattern as the `move` drag).
  - `deleteSelection`: if `selectedMarkerId`, `commit(removeMarker(doc, id))` and clear it.
  - Pass `markers` to `drawOverlay`: all markers from visible layers, `selected` per `selectedMarkerId`.
  - `apply` clears `selectedMarkerId` when the marker no longer exists.
- [ ] **Step 3: Verify in the app** (run the `run` skill or `bun run dev`, whichever the project uses): press `M`, click to drop, switch to Select, drag, Delete, Cmd/Ctrl+Z restores, reload shows persisted markers, hidden layer hides them, locked layer blocks picking.
- [ ] **Step 4: Commit** `feat: marker tool with select, drag and delete`.

### Task 5: Link a marker to an entry

**Files:**

- Create: `src/mainview/MarkerDialog.svelte`
- Modify: `src/mainview/MapCanvas.svelte`, `src/mainview/App.svelte`

**Interfaces:**

- Consumes: `updateMarker`, `findMarker`; `EntrySummary` from `src/shared/api.ts`; `Select` and the `modal` action as `NewEntryDialog.svelte` does.
- Produces: `MapCanvas` props `entries: EntrySummary[]` and `onOpenEntry: (name: string) => void`; `MarkerDialog` props `{ entries: EntrySummary[]; entry: string | undefined; label: string; onSave: (patch: { entry?: string; label?: string }) => void; onCancel: () => void }`.

- [ ] **Step 1: `MarkerDialog.svelte`.** Same backdrop/dialog markup and transitions as `NewEntryDialog`. A label input and a `Select` whose options are `{ value: "", label: "No entry" }` plus one per entry (value = name). Cancel and Save buttons; Escape cancels.
- [ ] **Step 2: Double-click handling in MapCanvas.** On `dblclick` over a marker (use `pickMarker`): if `marker.entry` exists in `entries`, call `onOpenEntry(marker.entry)`; otherwise open `MarkerDialog` (covers plain and dangling links). Context menu gains "Edit marker" for a marker under the cursor, opening the same dialog. Saving calls `commit(updateMarker(doc, id, patch))`.
- [ ] **Step 3: App.svelte.** Pass `{entries}` and `onOpenEntry={(name) => afterSave(() => show(name))}` to `MapCanvas`.
- [ ] **Step 4: Verify in the app:** link a marker, double-click opens the entry tab; unlink and relink; delete the linked entry then double-click opens the dialog instead of a blank tab.
- [ ] **Step 5: Commit** `feat: link markers to entries`.

### Task 6: Lint, changelog, version

**Files:**

- Modify: `package.json`, `CHANGELOG.md`, `TODO.md`

- [ ] **Step 1:** Run `npx oxlint --fix`, `npx oxfmt`, `npx oxlint --deny-warnings --format=agent`, `bun test`. Expected: no warnings, all tests pass.
- [ ] **Step 2:** Add under `Unreleased / Added` in `CHANGELOG.md`: marker tool with select, drag, delete, persistence and entry linking. Bump `package.json` to `1.9.0`. Remove "Link map locations to entries" from `TODO.md` and add "Marker entry type icons; follow entry renames".
- [ ] **Step 3: Commit** `chore: bump version to 1.9.0`.
