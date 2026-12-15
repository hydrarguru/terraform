# Map markers, first iteration

## Intent

Point markers on the map that tie a spot to a world-building entry, so the map and the notes cross-reference. Covers the "Link map locations to entries" item in `TODO.md`.

## Goals

- Drop, select, move and delete markers on the map.
- A marker is linked to an entry or plain (unlinked, optional label).
- Markers belong to a layer and follow its visibility and lock, and take part in undo/redo.
- Markers persist in the map SVG.

## Non-goals

Clustering, marker categories or colours, labels drawn on the map, 3D view, entry-to-map backlinks, rotate/scale/merge on markers.

## Constraints

- Map file format is a single SVG (`src/core/svg.ts`); old files without markers must still load.
- Tools live in `Toolbar.svelte` and are handled in `MapCanvas.svelte`.

## Approaches

1. Markers as a point-typed shape in `Layer.shapes`. Reuses layers, but every shape consumer (pen, merge, transform, pick) must special-case it.
2. Markers as a separate `Layer.markers` list. Small SVG addition, shapes code untouched, layer visibility and lock still apply. **Chosen.**
3. A document-level markers list outside layers. Simpler, but markers would ignore layer hide/lock.

## Design

- Model: `Marker = { id, x, y, entry?: string, label?: string }`; `Layer.markers: Marker[]`.
- SVG: one `<circle>` per marker directly inside the layer `<g>` (a nested `<g>` would break the non-greedy layer regex in `parseSvg`), carrying `data-id`, `data-x`, `data-y`, `data-entry`, `data-label`.
- Tool: Marker (key `M`); click drops a plain marker on the active layer.
- Rendering: fixed screen size, drawn on the overlay canvas. Linked markers are a filled pin, plain ones a hollow dot. Entry type icons are deferred (lucide icons are Svelte components, not canvas paths).
- Select tool picks and drags markers; Delete removes them.
- Double-click a marker: open its linked entry, or, if plain, pick or create an entry to link.

## Left to the builder

Exact pin visuals, hit-test radius, and how the entry picker is presented, following existing dialogs.
