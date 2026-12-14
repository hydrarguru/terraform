# Vector map canvas: design

## Intent

Replace the heightmap map view with an Illustrator-style vector canvas for sketching a fictional world: draw landmasses, coastlines, rivers and borders as Bézier paths, edit anchor points and handles, style them, organise them in layers. The noise generator stays, but as a shape factory: it produces an editable vector landmass instead of pixels.

## Goals

- Free-form, unbounded canvas with pan and zoom; shapes stay sharp at any zoom.
- Core tools only: select, direct select (anchors and handles), pen, pan, fill and stroke, layers, "generate island", delete, undo and redo.
- Performance independent of map size: per-frame cost depends on what is on screen, not on how many shapes or anchors exist.
- Storage is a plain SVG file in the world folder that opens in Illustrator or Inkscape.

## Non-goals (first version)

- Text labels, boolean operations (merge, cut), gradients, patterns, clipping masks.
- Pinning entries to map locations.
- Importing arbitrary SVG. Only files this app wrote (path commands M, L, C, Z, absolute) are read; anything else is skipped.
- Elevation and the 3D view. A later 3D view needs a separate height source (derived from elevation layers or an optional heightmap layer); not decided here.
- Collaborative editing.

## Anti-goals

- A canvas that is smooth on the demo map and stalls on a large one.
- Losing work: edits are saved without the user pressing anything, and a failed save is shown.
- A file format only this app can read.

## Constraints

- Svelte 5 UI in `src/mainview`; pure geometry and document logic in `src/core` (no I/O, no DOM), unit-tested with `bun test`.
- Storage through the existing `World` and RPC pattern (`src/bun/files.ts`, `src/shared/api.ts`).
- No new dependencies. Bézier fitting, tracing, spatial index and hit-testing are written in-house.
- Reuse `src/core/terrain.ts` noise for generation.

## Approaches considered

1. **SVG elements in the webview.** Least code (browser does hit-testing and storage maps directly), but the DOM slows with many shapes and a single huge path is expensive to redraw while zooming. Rejected: the user asked for the option that stays fastest long term.
2. **Canvas 2D with our own scene (chosen).** More code (hit-testing, selection, handles) but full control of what is drawn per frame, level-of-detail, caching and culling.
3. **A vector library such as paper.js.** Brings Bézier paths and booleans, but a dependency we cannot vouch for at thousands of shapes (unverified), and booleans are out of scope.

## Design

**Document model (`src/core/vector.ts`).**

- `Anchor = { x, y, inX, inY, outX, outY }` where handle values are offsets from the anchor; zero offsets mean a corner.
- `Shape = { id, anchors: Anchor[], closed, fill: string | null, stroke: string | null, strokeWidth }`.
- `Layer = { id, name, visible, locked, shapes: Shape[] }`. `MapDocument = { layers: Layer[] }` (first layer is bottom).

**File.** `maps/map.svg`: one `<g data-layer-id data-name data-visible data-locked>` per layer, one `<path data-id d fill stroke stroke-width>` per shape, using absolute `M`, `C`, `L`, `Z`. Written atomically, debounced (1 s after the last edit, and on leaving the view). Known limit: the whole file is rewritten on each save; if saves exceed about 200 ms on large maps, split into one file per layer.

**Rendering (`MapCanvas.svelte`).** Two stacked canvases: the scene (layers) and an overlay (selection, anchors, handles, pen preview).

- Spatial index: uniform grid of shape bounding boxes (`src/core/spatial.ts`), queried by the viewport and by the pointer.
- Per frame: query visible shapes, skip shapes smaller than 0.5 px on screen, draw each from a cached `Path2D`.
- Level of detail: each shape keeps simplified anchor lists at tolerances of 1, 2, 4, 8 and 16 screen pixels (Douglas-Peucker, computed lazily and invalidated when the shape is edited); the level is chosen from the current zoom.
- Redraw only when the camera, document or selection changes (dirty flag plus `requestAnimationFrame`).

**Interaction.**

- Select tool: click picks the topmost shape under the pointer (grid candidates, then `isPointInPath` / `isPointInStroke`); drag moves selected shapes.
- Direct select: click an anchor or handle, drag to move; Delete removes the selected anchor.
- Pen: click adds a corner anchor, click-drag adds a smooth anchor with symmetric handles, clicking the first anchor closes the path, Enter or double-click finishes an open path, Escape cancels.
- Hand: pan by dragging or holding Space. Wheel zooms around the cursor, clamped so at most about 100,000 grid cells are queried per frame.
- Properties bar: fill, stroke, stroke width. Layers panel: add, rename, reorder, show or hide, lock, delete.
- Undo and redo: command stack of document patches (add, delete, move anchors, restyle, layer changes); limit 100.

**Generator (`src/core/trace.ts`, `src/core/fit.ts`).** "Generate island" takes a preset, seed and size, samples `generateChunk` heights at world coordinates around the view centre, runs marching squares at sea level to get closed polylines, simplifies them, and fits cubic Béziers (Schneider's algorithm). Each landmass becomes a shape on the active layer, ready to edit.

**Migration.** The heightmap view, chunk storage and painting on `feat/world-map-generator` are removed once the vector canvas replaces them. The vector work branches from that branch so `terrain.ts` is available.

## Performance budget

- Pan and zoom hold 60 fps with a generated test map of 10,000 shapes and 1,000,000 anchors in total.
- Startup parses the SVG once; target under 2 s for that map, with a visible loading state.
- Moving one anchor redraws only that frame's visible shapes and never re-simplifies other shapes.

## Left to the builder

Grid cell size, simplification tolerance steps, colour defaults, keyboard shortcuts beyond those listed, and panel layout.

## Build order

1. Document model, SVG serialise and parse (`vector.ts`, `svg.ts`) with tests.
2. Spatial index, Bézier math (flatten, bounds, simplify), hit-testing helpers with tests.
3. Canvas renderer: camera, culling, LOD, cached paths; replaces the Map view's drawing.
4. Pen, select, direct select, properties bar, layers panel, undo and redo.
5. Tracing and curve fitting, "Generate island".
6. Storage RPC, autosave and save-error display.
7. Performance check on a generated 10,000-shape map; remove the heightmap view.

## Builder's check (answered reading it as the builder)

- File name and location: `maps/map.svg` (my call).
- Handle model: offsets relative to the anchor, symmetric by default (my call).
- Open for the user: none blocking.
