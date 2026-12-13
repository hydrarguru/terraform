# Map performance

How the Map view stays fast regardless of world size, and what was measured.

## Design

- Only chunks inside the viewport are drawn; the visible set is computed from the camera rectangle (`src/core/camera.ts`).
- Startup reads the chunk index in `maps/map.json`, not chunk heights.
- Heights load lazily in batches of 64 chunks, nearest to the viewport centre first.
- Each chunk is drawn once into a cached canvas; panning only blits cached canvases.
- Below 128 px per chunk on screen the view draws an 8 by 8 thumbnail instead (kept in a 20,000-entry cache); full bitmaps and heights live in 400-entry LRU caches.
- Minimum zoom is clamped so at most 2,500 chunks are visible.
- Painting redraws only the edited chunk; saves happen once per stroke.
- Terrain generation runs in a Web Worker.

## Measurements

Test world: 100 by 100 chunks (10,000 files, 78 MB), made with `bun run test-world <folder> 100`.

| Check | Result |
| --- | --- |
| `readMap` on the 10,000-chunk world (storage) | 102 ms |
| `readChunks` for 64 chunks (storage) | 7 ms |
| Draw callback at minimum zoom, about 1,800 thumbnails on screen, nothing loading | p50 4.9 ms, p95 15.3 ms, max 16.4 ms |
| Chunks read while panning over already loaded area | 1 |

Measured in the built-in browser pane with a mocked backend (chunk heights generated in memory), an 800 by 600 viewport, and a pane that throttles animation frames to about 30 fps. Draw time was measured by timing each animation-frame callback, so it excludes compositing.

## Not measured

- 60 fps in the packaged desktop app; the pane's throttled frame rate hides it.
- Real RPC and disk cost while chunks stream in during a fast pan. Storage reads were timed separately above.
- Memory after a long pan; the caches are capped, but heap size was not sampled.
- Larger viewports: the 2,500-chunk cap scales draw count with screen area.
