# Marker Types Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** Typed markers with a hover strip, `M` cycling, per-type pin icons and cursor.

**Architecture:** Pure type list in core, one icon-path table in the view layer used by strip, cursor and canvas.

**Tech Stack:** Bun test, Svelte 5, canvas `Path2D`.

**Spec:** `docs/superpowers/specs/2026-12-15-marker-types-design.md`

## Global Constraints

- Types in order: place, character, faction, event, city, castle, port, ruins.
- Missing or unknown `data-type` loads as no type (reads as `place`).
- No code comments; run `npx oxlint --fix`, `npx oxfmt`, then `npx oxlint --deny-warnings --format=agent`.

## Review Focus

- Unknown `data-type="idea"` in a file: marker loads, type ignored.
- `M` held while typing in a field: must not cycle (existing `ignoresGlobalShortcuts`).
- Cycling wraps both directions.
- Strip stays open while moving the pointer from the button to the strip.

### Task 1: Types, model, persistence
**Files:** Create `src/core/markerTypes.ts`, `src/core/markerTypes.test.ts`; modify `src/core/vector.ts`, `src/core/svg.ts`, `src/core/svg.test.ts`, `src/core/markers.ts`, `src/core/markers.test.ts`.
**Produces:** `MARKER_TYPES`, `MarkerType`, `DEFAULT_MARKER_TYPE`, `nextMarkerType(type: MarkerType, step: 1 | -1): MarkerType`; `Marker.type?`; `addMarker(doc, layerId, x, y, type?)`; `updateMarker` patch with `type`.
- [ ] Tests: `nextMarkerType` forward, backward, wraps both ways; svg round-trip with `type`; unknown `data-type` dropped; `addMarker` with type stores it; `updateMarker` sets type.
- [ ] Run, see FAIL; implement; run, PASS; commit `feat: marker types in model and svg`.

### Task 2: Icon table and cursor
**Files:** Create `src/mainview/markerIcons.ts`, `src/mainview/markerIcons.test.ts`; modify `src/mainview/cursors.ts`, `src/mainview/cursors.test.ts`.
**Produces:** `markerIconPaths(type: MarkerType): string[]`; `cursorStyle(tool, color, filled?, markerType?)`.
- [ ] Tests: every type returns at least one path string; circles and rects become closed path data; marker cursor for two types differs; non-marker tools unchanged.
- [ ] Run FAIL, implement, PASS; commit `feat: marker icons and cursor`.

### Task 3: Canvas pins, toolbar strip, M cycling, dialog
**Files:** Modify `src/mainview/overlayRenderer.ts`, `src/mainview/Toolbar.svelte`, `src/mainview/MapCanvas.svelte`, `src/mainview/MarkerDialog.svelte`.
- [ ] Pins draw the type icon in a 12px-radius circle via `Path2D`.
- [ ] Toolbar: props `markerType`, `onMarkerType`; Marker button shows the type icon; hover or focus-within opens the strip to the right, closing on leave.
- [ ] MapCanvas: `markerType` state; `M` activates the tool, `M` again cycles (`Shift+M` back); new markers use it; cursor passes it.
- [ ] Dialog: Type select; save includes `type`.
- [ ] Verify in the running app; commit `feat: marker type strip, cycling and pin icons`.

### Task 4: Docs and version
- [ ] CHANGELOG entry, bump 1.10.0 in `package.json` and `electrobun.config.ts`, README tool list mentions Marker (`M`); commit `chore: bump version to 1.10.0`.
