# 3D view review handoff

The implementation is in the attached `feat/3d-view` worktree, based on
`1ff28c5`. It is still in the working tree. Review tracked changes with
`git diff HEAD` and include the new source and test files listed by
`git ls-files --others --exclude-standard`.

The read-only 3D view opens in the map stage. It shows terrain for world maps
and extruded geometry for interiors. Users can orbit, pan, and zoom. Layer
visibility updates the preview, and returning to 2D restores the same mounted
editor with its current selection, history, and saving behavior. If WebGL 2
cannot start or the graphics context is lost, the preview offers **Return to
2D**. The toolbar also offers **2D view** throughout the preview.

Windows validation is intentionally pending. The initial compatibility
handoff treated the Windows check as a prerequisite. The subsequent request
authorized implementation ahead of that check and required a working 2D
fallback.

## Implementation map

| Area | What changed |
| --- | --- |
| [Terrain](../src/core/map3d/terrain.ts) | Builds a height field from visible filled land and subtracts lakes. Sea and contour shapes remain part of the draped image. Terrain uses map X/Y as Three.js X/Z and stores height in Y. A sea-only map gets a flat surface. A fully hidden map gets an empty scene. |
| [Shared rasteriser](../src/core/map/merge.ts) and [topography](../src/core/map/topography.ts) | Reuses the distance transform and adds optional raster bounds so the world surface can cover the visible document extent. Walking each outline's grid bounds replaced the full-grid scan across all outlines. This affects merge and topography callers as well. |
| [Interior classification](../src/core/map3d/interior.ts) and [wall geometry](../src/core/map3d/walls.ts) | Uses the existing Floors, Walls, and Doors & fixtures layer names. Flattens curved strokes, splits wall runs at convex door and window polygons, and keeps the sill and lintel at windows. Filled details use name-based furniture heights with a default for other props. |
| [3D scene](../src/mainview/map/scene3d.ts) and [interior meshes](../src/mainview/map/interiorMeshes.ts) | Drapes the existing [2D renderer](../src/mainview/map/sceneRenderer.ts) onto the terrain, caps texture size at the smaller of 4096 pixels and the GPU limit, and redraws after a material loads. Interior geometry batches solids, translucent panes, and floors by texture. Frames are scheduled on demand. |
| [Map host](../src/mainview/map/MapCanvas.svelte), [fallback](../src/mainview/map/Scene3D.svelte), and [interior host](../src/mainview/map/InteriorView.svelte) | Retains the 2D canvases and suppresses map drawing and editing shortcuts during preview. Imports the 3D renderer on entry, keeps the layer controls live, and disposes the graphics resources when the preview exits. |

The feature derives its geometry from `MapDocument` and uses the existing SVG
format. [Package metadata](../package.json), [Electrobun
metadata](../electrobun.config.ts), and both lockfiles were updated. The app
version is 1.18.0. See the [changelog](../CHANGELOG.md) and [follow-up
items](../TODO.md).

## Review priorities

1. **Editor lifecycle.** Trace entry, document changes, rapid exit during load,
   context loss, and re-entry. Check that the fallback always leaves 2D
   reachable and that input, selection, history, and saves behave the same
   after the round trip. Layer visibility remains editable in preview.
2. **Raster compatibility.** Check edge sampling and the order of solid and cut
   passes in the shared rasteriser. Overlapping land should still fill an
   interior hole where it covers it, and lakes should still cut the final
   union. Use the existing merge and topography suites along with
   [terrain tests](../src/core/map3d/terrain.test.ts).
3. **Geometry and materials.** Check top-down orientation and drape alignment
   on an asymmetric map. On interiors, concentrate on shared strokes, angled
   openings, overlapping cuts, and floor tile alignment across rooms. The
   opening clip assumes convex polygons. The window pane uses the opening
   footprint. See the [wall tests](../src/core/map3d/walls.test.ts) and
   [generated-interior tests](../src/core/map3d/interior.test.ts).
4. **Graphics lifecycle.** Check that Three.js stays in the lazy chunk and that
   toggling visibility or closing during a material load cannot redraw stale
   geometry. Follow teardown through the resize observer, frame scheduling,
   controls, textures, materials, and WebGL context.

## Verification so far

| Check | Result |
| --- | --- |
| `bun test`, strict Oxlint, and `git diff --check` | 603 tests passed. Lint and whitespace checks passed. |
| `hutch run build` on Apple Silicon macOS | Stable package built. The startup bundle references a separate 3D chunk through a dynamic import. Vite emitted its chunk-size warning. |
| Packaged macOS smoke test | Rendered the generated island and a wood-floored tavern in the bundled WebKit view. A forced WebGL 2 creation failure returned to the mounted 2D editor. |
| Chromium smoke test with mocked desktop RPC | Checked layer visibility, saved edits and undo, delayed terrain texture redraw, forced context loss, and saving after returning from the unavailable-WebGL fallback. After 20 repeated tavern visits, every WebGL context created during the test had been released. |
| Type checks | Standalone TypeScript reported the same diagnostics on the base checkout and feature worktree. Svelte Check with the project's Svelte and TypeScript versions reported the existing furniture-test assertion type error at [interior.test.ts](../src/core/map/interior.test.ts#L437). |

[Performance measurements](./map-performance.md#3d-view-measurements) include
the fixture sizes, timings, and JavaScript heap figures. Driver GPU memory is
unmeasured. The browser and packaged smoke harnesses were temporary, outside
the feature diff.

## Reproduce the main checks

1. In the feature worktree, run `hutch install --frozen-lockfile`, `bun test`,
   `npx oxlint --deny-warnings --format=agent`, and `git diff --check`.
2. Run `hutch run start` with a disposable world. Generate an island with
   topography and a tavern with windows and a wood floor. Open each through
   the **3D view** toolbar button. Orbit, pan, and zoom. Toggle a layer, return
   to 2D, and confirm the earlier selection is still present. Undo until the
   original edit is reached. The visibility changes themselves enter history.
3. In a disposable browser or WebView session, intercept
   `HTMLCanvasElement.prototype.getContext` so only `webgl2` returns `null`.
   Open 3D, check that the unavailable message appears, click **Return to 2D**,
   and save a 2D edit. Restore the original method or reload the session. For
   context loss, open a working 3D view and invoke `loseContext()` on its
   `WEBGL_lose_context` extension when available. Confirm that the context-loss
   message gives the same return path.

Windows x64 is the [release target](../.github/workflows/release.yml).
When a Windows test host is available, repeat the packaged smoke test there
and record WebGL 2 availability and fallback behavior. Until then, report
Windows as pending.
