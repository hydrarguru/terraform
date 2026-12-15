# Marker types

## Intent

Markers get a type, chosen from a pill bar at the top center of the map or by cycling with `M`. Each type has an icon, shown on the pin, in the bar and as the custom cursor. Builds on `2026-12-15-map-markers-design.md`.

## Goals

- Eight types: place, character, faction, event, city, castle, port, ruins (no idea).
- While the Marker tool is active, a pill-shaped bar at the top center (same place as the rotate/scale bar) lists the types; clicking one selects it. The toolbar's Marker button shows the current type's icon.
- `M` activates the Marker tool; `M` again cycles to the next type, `Shift+M` to the previous, both wrapping.
- The custom cursor for the Marker tool is the selected type's icon.
- Pins draw their type icon; the Marker dialog can change an existing marker's type.
- Type persists as `data-type`; markers without one read as `place`.

## Non-goals

Per-type colours, user-defined types, a hover strip on the toolbar button, changing the type of several markers at once.

## Constraints

- Icons are lucide shapes, copied as path data into plain TypeScript so they can be unit tested and drawn on canvas (`Path2D`), as SVG in the bar and in the cursor.
- Linked/plain look is unchanged: linked pins are accent-filled, plain pins white with an accent outline.

## Approaches

1. Import lucide icon components for the bar and draw something else on canvas. Two sources of truth.
2. One icon table of path data, used by bar, cursor and canvas. **Chosen.**
3. Rasterise icons to images for the canvas. More moving parts, blurry at zoom.

## Design

- `src/core/markerTypes.ts`: `MARKER_TYPES`, `MarkerType`, `DEFAULT_MARKER_TYPE = "place"`, `nextMarkerType(type, step)`.
- `Marker.type?: MarkerType`; `addMarker(..., type?)`; `updateMarker` patch accepts `type`.
- `src/mainview/markerIcons.ts`: `markerIconPaths(type): string[]` (SVG path data, circles and rects converted to paths).
- Icons: place MapPin, character User, faction Flag, event CalendarDays, city Building, castle Castle, port Anchor, ruins Landmark.

## Left to the builder

Pill styling, following the transform bar.
