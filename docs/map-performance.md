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

## Not measured

- The packaged desktop app, real disk writes of a 54 MB file, and the RPC transfer of that string (the mock fetches over HTTP).
- Time to move one anchor on a very large shape.
- Memory after a long pan.
- Larger viewports.
