# Topography: design

## Intent

Show elevation on generated landmasses so hills and mountains read at a glance, without a separate biome or painting system.

## Goals

- Optional Topography toggle and Levels slider (2-8, default 4) in the Generate dialog.
- Extra contours traced from the existing height grid at evenly spaced heights between sea level and 255.
- Each level becomes closed shapes in the island's group, drawn as stacked filled bands (low to high) with a thin darker outline.
- Fills run green, tan, brown, pale grey.
- Deterministic: same seed, preset and style give the same bands.

## Non-goals

- Hillshading, a separate topography layer, 3D view height source.
- Updating bands after hand edits to the coast.

## Anti-goals

- Changing output when topography is off. Off must match today exactly.

## Constraints

- Reuse `traceContours`, `assembleRegions` and `fitClosedCurve` in `src/core/map/generate.ts`.
- New `role: "contour"` on `Shape`; bands move, delete and regenerate with the island group.
- The `terrain` spec records the topography setting so regeneration reproduces it.

## Approaches

1. **Filled bands with outlines (chosen).** Tinted elevation and contour lines in one look.
2. Contour lines only. Quieter under markers but reads less clearly as terrain. Rejected by the user.

## Tests

- Off gives output identical to today.
- On gives N nested levels per island, each inside the one below.
- Output is deterministic for a given seed.
