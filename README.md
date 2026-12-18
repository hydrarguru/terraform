# Terraform

A desktop editor for building a fictional world. Each entry (place, character, faction, event or idea) is a Markdown file in a folder you choose, so your writing stays readable and portable.

## Features

- Typed entries with tags and optional per-type writing prompts; the type is fixed once created
- `[[Entry name]]` links with backlinks, suggestions while typing, and creation of missing entries
- One editor pane with a Write/Preview toggle (`Cmd/Ctrl+E`)
- Collapsible sidebar (`Cmd/Ctrl+B`) on top of search and filters by type and tag
- Images pasted or dropped into an entry, stored in the world's `images/` folder
- Renaming an entry rewrites the links that point to it
- A vector world map: draw with a pen, edit anchors and handles, organise shapes in layers, or generate islands, archipelagos, continents and lakes as editable shapes
- Interior maps: generate a tavern, house, shop, keep or city block floor plan from a seed, one map per entry, opened from the entry's marker on the world map

## Run

```bash
hutch run start
```

Pick a world folder on first launch. Layout:

```
my-world/
  entries/Aldermere.md
  images/aldermere-1.png
  maps/map.svg
  maps/interiors/Aldermere.svg
```

The Map view (map button in the sidebar footer) is a vector canvas stored as plain `maps/map.svg`, which opens in Illustrator or Inkscape. Tools: select (`V`), direct select (`A`), pen (`P`), marker (`M`, press again to cycle the marker type) and hand (`H`, or hold `Space`). `Delete` removes the selection, `Enter` or double click finishes a pen path, `Escape` cancels the selection and any pen path and returns to select, `Cmd/Ctrl+Z` and `Cmd/Ctrl+Shift+Z` undo and redo. On the world map, press `L` to draw paths. Press `L` again or `Shift+L` to cycle kinds, `Backspace` to remove the last anchor, and `Enter` to finish. Paths snap to nearby anchors on open strokes. The **Kind** field lets you change a selected path or turn an open stroke into a path. Press `K` to toggle Layers. Use **Generate island** to add a generated landmass to the active layer. Saves are debounced by one second.

In the 2D map, select one or more unlocked filled shapes and press `B` for **Free Paint**. Pick a solid color or click a saved material in the Materials panel. Scroll over the map to resize the circular brush. Click to dab or drag to paint. Hold `Shift` and scroll to blend strokes by adjusting opacity. The percentage appears beside the brush while you hold `Shift`. Each stroke is a separate undo step.

Right-click a world marker linked to an entry and choose **Open interior map** to open that entry's own map, stored as `maps/interiors/<entry>.svg` and renamed with the entry. **Generate interior** adds a floor plan (kind, size and seed) as three layers: floors, walls, and doors and fixtures. Doors are drawn as door frames in the walls; the bar, hearth and stairs are drawn as small shapes. **Back to world map** returns to the world.

## Develop

```bash
bun test
npx oxlint --deny-warnings --format=agent
```

- `src/core`: parsing, links, search, vector geometry, SVG, terrain generation and camera math (pure, no I/O)
- `src/bun`: Electrobun main process, file access and RPC handlers
- `src/mainview`: Svelte UI
- `src/shared`: types shared by both sides

Design and plan: `docs/superpowers/`. Map performance notes: `docs/map-performance.md`.
