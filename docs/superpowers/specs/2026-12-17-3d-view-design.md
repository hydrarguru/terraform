# 3D view

## Intent

The map is drawn flat, so a game master cannot see how a mountain range rises behind a coast or how tall a keep's walls feel next to its furniture. A read-only 3D view of the world map (terrain) and of interior maps (walls, floors, furniture) lets them look around what they drew, without a second thing to maintain.

## Goals

- Toggle any open map between 2D and 3D. World maps show terrain; interior maps show extruded walls, floors and furniture.
- Derive everything from the existing vector document. No new storage, no new file, no new shape fields.
- Reuse what exists: the scene renderer for the terrain's look, the rasteriser and distance transform for heights, the interior generator's layers and names for geometry.
- Orbit, pan and zoom with the mouse. Layer visibility toggles in the layers pane still apply.

## Non-goals

- Editing in 3D (selection, tools, drag). Edit in 2D, look in 3D.
- Multi-floor buildings, roofs, stairs that climb, furniture models, lighting presets, shadows, animation.
- Export (glTF, screenshots).
- Terraced heights from topography bands (follow-up, see below).
- Heights that survive a round trip: the 3D height field is recomputed from the shapes every time.

## Anti-goals

- A second source of truth for heights, such as storing a height map next to `map.svg`.
- A second drawing path for how a map looks. The 3D terrain wears the 2D rendering.
- Paying the 3D library's cost at startup for users who never open 3D.

## Decisions

### Height source (resolves the TODO item)

Rasterise the vector map. The terrain generator's noise is not recoverable: `TerrainSpec` stores only preset, seed and size, hand-drawn land has no spec, and any edit with the pen or direct select makes the noise disagree with the shapes. The vector shapes are what the user sees and edits, so the height field comes from them.

Height at a cell is its distance from the nearest water or map edge (`distanceFromOutside` in `src/core/map/topography.ts`, already used by topography bands), scaled so the deepest land cell reaches a fixed fraction of the map's extent. Lakes (`role: "lake"`) are subtracted from land, the sea (`role: "sea"`) is ignored, and contour bands (`role: "contour"`) are ignored. Shapes drawn by hand and generated islands behave the same. Coasts start at height 0, so there are no cliffs at the shoreline.

Cost: the grid is `rasterise`'s fixed 256 cells across the whole map's extent. A map with one small island in a huge sea gets a coarse island. Acceptable for v1; the follow-up is rasterising per landmass.

### Terrain look: drape the 2D rendering

`createSceneRenderer().draw` renders the document to an offscreen canvas covering the map's bounds. That canvas becomes the terrain mesh's texture. Strokes, topography band colours and Patch materials appear exactly as in 2D, with no re-implementation of fills. The canvas is capped at 4096 pixels or the GPU's maximum texture size, whichever is smaller. A material that finishes loading later triggers a redraw of the texture, the same hook the 2D view already uses (`onMaterialLoad`).

### Interior geometry: classify by part and name

Each generated interior gets one layer, and each of its shapes carries a `part`: `floor`, `wall` or `detail` (saved as `data-part`). Maps saved before this kept interiors on three layers named `Floors`, `Walls` and `Doors & fixtures`; loading them sets `part` from those layer names. Geometry follows from the part:

| Source | 3D |
| --- | --- |
| `floor` shapes | Flat filled polygons at height 0. A shape's `material` becomes a repeating texture (one world unit is one UV unit, `repeat = 1 / material.size`). |
| `wall` shapes | Each stroked polyline becomes a ribbon `strokeWidth` wide, extruded to wall height. Curves are flattened first. |
| `detail` shapes named `Door` | Not drawn as props. They cut a gap through the wall segments they cross, full height. |
| Shapes named `Window` | Cut the wall between sill and head height, and add a translucent pane. |
| Other filled `detail` shapes | Extruded polygons. Height comes from a table keyed by lower-cased shape name (`table`, `chair`, `bed`, `chest`, `shelf`, `barrel`, `bar`, `hearth`, `stairs`). Unknown names are extruded to a small default so hand-drawn shapes still show. |
| Open line `detail` shapes (door jambs, steps, chest lids) | Skipped. |

Doors cut by geometry, not by connectivity. Each wall segment is clipped against each opening's polygon, which yields the parameter range of the segment inside the opening; the wall is emitted for the rest. This works for any orientation and needs no polygon boolean library. Limit: openings are treated as convex, which holds for everything the generator and the shape tool produce.

Name matching is the one soft coupling in the design. It is contained by putting the height table next to `FURNITURE_TYPES` and `fixture` names in `src/core/map/interior.ts` and adding a test that every furniture type has a height, so adding a type without a height fails a test.

### Where it lives in the UI

A 2D/3D toggle in the map toolbar. In 3D, `MapCanvas` keeps its canvases mounted but hidden and overlays the 3D scene, so selection, history, saving and shortcuts are untouched, and the layers pane stays live. Drawing tools are disabled in 3D. The 3D scene rebuilds when the document changes (layer visibility, or an edit arriving after switching back and forth). A split pane like Preview interior is the alternative; it costs a layout and doubles the render work, so it waits for demand.

### Library

Add `three` for WebGL scene, camera, orbit controls, `ShapeGeometry` and `ExtrudeGeometry` (which includes polygon triangulation). Writing a WebGL renderer and a triangulator by hand is more code than the dependency. Load it with a dynamic `import()` the first time the user opens 3D, so startup and 2D editing are unaffected.

Unverified, check in the spike: that WebGL 2 works in Electrobun's webview on macOS and Windows (and Linux, if shipped), and what the library adds to the build.

## Architecture

```
MapDocument ──► src/core/map3d/*  (pure, bun-tested, no DOM, no three)
                  heightfield.ts   rasterise + distance → Float32Array heights
                  terrainMesh.ts   heights → positions, uvs, indices
                  interiorParts.ts layers → floors, wall pieces, props
                  walls.ts         wall polylines + openings → box pieces
                        │
                        ▼
              src/mainview/map/scene3d.ts   (three: renderer, camera, controls,
                        │                     geometry from the arrays, textures)
                        ▼
              Scene3D.svelte  ──► MapCanvas overlay + toolbar toggle
```

Rule: anything with a branch in it lives in `core` and is unit tested without a GPU. `scene3d.ts` only wraps arrays in `BufferGeometry`.

Coordinates: map `(x, y)` with height `h` becomes three `(x, h, y)`, so a top-down camera shows the map exactly as in 2D. That mapping mirrors handedness, so triangle winding must be flipped; tests assert upward normals.

Scale: a tile is 8 map units. Wall height is 14 units, door lintels and furniture are fractions of that. Terrain peak is 8% of the map's extent by default. Both are constants, tuned by eye during the spike and later.

## Performance

- Terrain: a 257 by 257 vertex grid is about 66,000 vertices. One mesh, one texture.
- Interior: floors, walls and props are merged per material, so a plan is a handful of draw calls regardless of shape count.
- The height field and offscreen render run once per document change, not per frame. Frames only re-render on camera input (render on demand, no animation loop).
- Measure on the existing `bun run test-map` map before calling this done; record the numbers in `docs/map-performance.md`.

## Risks

1. **WebGL in the webview.** If it is missing or slow on a target OS, the design fails. First task is a spike that settles this before any other code.
2. **Coarse heights on sparse maps.** One 256-cell grid over the whole extent. Visible on maps with a tiny island in a large sea. Mitigation is the per-landmass follow-up.
3. **Name-keyed props.** A user who renames "Table" to "Desk" gets the default height. Accepted; the shape still shows.
4. **Bundle size** from `three`. Mitigated by lazy loading; size to be recorded.

## Follow-ups

- Terraced heights from `contour` bands, so the 3D matches topography exactly.
- Rasterise per landmass for sparse maps.
- Markers as billboards at terrain height.
- Wall cutaway toggle for interiors.
- Per-world scale settings (vertical exaggeration).

## Left to the builder

Colours of the sky and ground plane, default camera angle and distance, wall and prop heights beyond the starting table, control mapping details beyond orbit, pan and zoom.
