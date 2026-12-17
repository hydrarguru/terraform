# Map performance

The Map view is a Canvas 2D vector scene. Pan and zoom cost depends on what is in the viewport, not on map size.

## Design

- Shapes are indexed in a uniform grid (256 world-unit cells); a frame queries only the cells under the viewport.
- Shapes smaller than half a pixel on screen are skipped.
- Zoomed out, shapes draw from simplified polylines at power-of-two tolerances; zoomed in they draw exact Béziers. Paths are cached per shape and level in a `WeakMap`, so editing one shape rebuilds only that path.
- The scene canvas redraws only when the camera or document changes; selection, anchors and the pen preview live on a separate overlay canvas.
- The document is immutable with structural sharing, so undo is a snapshot swap and unchanged shapes keep their caches.
- The whole SVG is rewritten on save, debounced by one second.

## Measurements

Test map: `bun run test-map <folder> 10000 256 0.005` gives 10,000 shapes, 994,896 anchors, a 54 MB `map.svg`.

| Check                                              | Result                                |
| -------------------------------------------------- | ------------------------------------- |
| Fetch and parse the 54 MB SVG until the first draw | 776 ms                                |
| Zoom out to the whole map, frame interval          | p50 16.8 ms, p95 76.2 ms, max 99.7 ms |
| Whole map, idle redraw                             | p50 16.6 ms                           |
| Pan across the whole map                           | p50 16.6 ms, p95 17.3 ms, max 19.9 ms |
| Zoom in from the whole map                         | p50 16.6 ms, p95 17.2 ms, max 52.2 ms |

Measured in the built-in browser pane with a mocked backend (the SVG served by the dev server), an 800 by 600 viewport, and animation-frame intervals (capped at about 16.6 ms by the display).

The 60 fps panning and 2 s load targets are met. The slow frames while zooming are the first draw of each zoom level building its path caches; they are above the 16.6 ms budget.

## 2D measurements still pending

- The packaged desktop app, real disk writes of a 54 MB file, and the RPC transfer of that string (the mock fetches over HTTP).
- Time to move one anchor on a very large shape.
- Memory after a long pan.
- Larger viewports.

## 3D WebGL probe

The stable Electrobun package on Apple Silicon macOS rendered an 800 × 600 lit cube
from `views://mainview/index.html`. The three-second automatic orbit averaged
60.0 frames per second with the window in front and 12.6 in a run that began in
the background. The probe verified one draw call, camera movement, a lit center
pixel and no WebGL errors.
The reported GPU was Apple GPU, with a maximum texture size of 16,384 pixels.
This measures the compatibility probe only. Terrain, interiors, and real map
performance still need measuring.

| Vite output | Baseline | Probe |
| --- | ---: | ---: |
| Initial JavaScript chunk | 498.05 kB | 499.68 kB |
| On-demand Three.js and orbit probe | — | 542.81 kB (134.16 kB gzip) |

Vite emitted a dynamic import from the startup chunk to the Three.js probe. The
initial chunk grew by 1.63 kB, including Vite's import preloader, the probe
button, and the result reporter.

The [release workflow](../.github/workflows/release.yml) targets Windows. WebGL 2
and frame rate on Windows remain unverified. [The v1.17.0 release](https://github.com/hydrarguru/terraform/releases/tag/v1.17.0)
publishes Windows x64 assets.

To check Windows, open a generated island and a tavern in the 3D view of the packaged app, force WebGL 2 creation to fail to confirm the 2D fallback, and record WebGL 2 availability and frame rate here.

## 3D view measurements

The packaged macOS Apple Silicon smoke test opened a generated island with
topography and a tavern with tiled wood flooring, doors, windows, and
furniture. The packaged WebKit view submitted the first 3D draws in
404 ms for the island and 39 ms for the tavern.
The same test forced WebGL 2 context creation to fail and returned to the
mounted 2D view.

Chromium on the same Mac used a 1440 × 900 viewport and mocked desktop RPC.
Time to first draw starts before the toolbar click on a map already loaded in
2D. Active orbit frame intervals use WebGL draw timestamps during pointer drag.

| Fixture | First draw | Orbit p50 | Orbit p95 |
| --- | ---: | ---: | ---: |
| Generated island, first visit | 170 ms | — | — |
| Generated tavern, warmed import | 74 ms | 17 ms | 17 ms |
| 10,000-shape test map (74 MiB SVG), first visit | 2,310 ms | 17 ms | 18 ms |
| Generated tavern with 16 rooms, warmed import | 109 ms | 17 ms | 18 ms |

The 10,000-shape map used
`bun scripts/make-test-map.ts <folder> 10000 256 0.005`. Rasterising only the
grid cells inside each shape's bounds reduced first-draw time from 2,987 ms
in the initial implementation to 1,655–2,310 ms in two runs.

Across 20 repeat tavern visits, Chromium's JavaScript heap after forced garbage
collection went from 13.8 MiB to 14.8 MiB. All 22 WebGL contexts created in that
session were released, including both earlier visits. Driver GPU memory and
Windows compatibility remain unmeasured.

The production Vite build emitted a 502.35 kB startup chunk and a separate
587.36 kB 3D chunk (148.21 kB gzip). Three.js is loaded through the 3D view's
dynamic import.
