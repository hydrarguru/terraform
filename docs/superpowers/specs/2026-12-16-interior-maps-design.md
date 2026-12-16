# Interior maps

## Intent

A game master needs a believable floor plan for a tavern, house, shop, keep or city block in seconds, then wants to tweak it by hand and link it to the place's entry. Today the map view holds one world map (`maps/map.svg`) and only generates landmasses.

## Goals

- Generate an interior floor plan from a kind, a size and a seed; the same inputs give the same plan.
- Output ordinary editable shapes and markers, so every existing tool works on the result.
- Give a place entry its own interior map, reachable from the world map's marker for that place.

## Non-goals

- Multi-floor buildings, furniture detail, city street networks.
- Changing how the world map is stored or generated.

## Anti-goals

- A generator whose output cannot be edited with the pen, direct select, layers and markers.
- A second rendering or storage path next to the vector map.

## Approaches

1. **Separate interior map per place entry (chosen).** Stored as `maps/<entry>.svg`; the map view switches between the world and an interior. Reuses the vector canvas and save path; costs a map-selection concept in the view and the bun file layer.
2. Drop plans onto the world map at small scale. No new storage, but plans are unreadable at world zoom and clutter the world layers.
3. Embed the plan inside the entry Markdown. Separates it from the editor and loses layers and tools.

## Design

- **Generator** (`src/core/map/interior.ts`, pure): subdivides a rectangular footprint recursively into rooms (binary split with a minimum room size), then places doors on shared walls so every room is reachable, a hall or common room connects the rest, and a few fixtures per kind (bar, hearth, stairs). Kinds set footprint proportions, room-size limits and fixtures. Seeded by the existing seeded random utilities in `terrain.ts` where reusable.
- **Output**: walls and floors as shapes on separate layers, doors and fixtures as markers (new marker types if the existing set lacks them). Grouped like islands so it moves as one object.
- **UI**: a Generate interior control in the toolbar with kind, size and seed (re-roll), run in the existing worker (`generate.worker.ts`).
- **Storage**: a place entry gets an optional interior map file `maps/<entry>.svg`. The entry's marker on the world map opens it; the map view shows which map is open and offers a way back. Renaming an entry renames the file.

## Left to the builder

Exact room-size limits per kind, wall thickness, marker icons, how the map switcher looks, and how the city block kind lays out buildings (a grid of lots is enough).
