# Topography Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Optional elevation bands on generated islands, drawn as stacked filled shapes with thin outlines.

**Architecture:** `generateIsland` already traces the sea-level contour from a 0-255 height grid. With topography on, it traces N more contours between sea level and the grid's highest cell and emits each as closed shapes with `role: "contour"` in the island's group, ordered low to high so they stack. The level count is stored in the `terrain` spec so regeneration and save/load reproduce it.

**Tech Stack:** TypeScript, Svelte, `bun test`.

**Spec:** `docs/superpowers/specs/2026-12-16-topography-design.md`

## Global Constraints

- Levels slider range 2-8, default 4; topography off by default.
- Off output must equal today's output exactly.
- Reuse `traceContours`, `assembleRegions`, `fitClosedCurve` in `src/core/map/generate.ts`; no new dependencies.
- Branch `feat/topography`. No commits unless the user asks.
- After code changes run `npx oxlint --fix` then `npx oxfmt`; finish with `npx oxlint --deny-warnings --format=agent`.

## Review Focus

- Lake preset with topography on: no bands (it is water). Test in Task 1.
- A grid whose highest cell is at or below sea level: no bands, no crash. Test in Task 1.
- Save then load keeps `role: "contour"`; otherwise bands turn into plain land shapes that merge and block regeneration. Test in Task 2.
- Bands must not count as land for merge or markers (`!shape.role` filters). Covered by the role; no new test beyond Task 2.
- Regenerate keeps the level count (spec spreads into `generateInWorker`). Covered by Task 2's spec round trip.

---

### Task 1: Generate bands in the core

**Files:**
- Modify: `src/core/map/vector.ts` (role union, `TerrainSpec`)
- Modify: `src/core/map/generate.ts`
- Test: `src/core/map/generate.test.ts`

**Interfaces:**
- Produces: `Shape["role"]` includes `"contour"`. `TerrainSpec` gains `topography?: number` (level count). `generateIsland` params gain `topography?: number`; when set, the `terrain` spec carries it.

- [ ] **Step 1: Create the branch** `git switch -c feat/topography`.

- [ ] **Step 2: Write failing tests** in `generate.test.ts`, new `describe("topography")`, all with `{ preset: "island", seed: 1, origin }` unless noted:
  - `off by default`: output of `generateIsland({...base})` equals output with `topography: undefined`, compared via `strip`, and has no `role === "contour"` shapes.
  - `adds N bands after the land shapes`: with `topography: 4`, the shapes with `role === "contour"` come after every non-contour shape, all share the land's `group`, and their fills take at least 2 distinct values and none equals `LAND`.
  - `bands nest`: for each contour shape, `shapeBounds` lies inside the `shapeBounds` of the coast shape (first shape), allowing 1 px tolerance.
  - `deterministic`: two calls with `topography: 3` are equal after `strip`.
  - `records the setting`: `shapes[0].terrain.topography === 3`.
  - `lake preset gets no bands`: `preset: "lake", topography: 4` yields no contour shapes.
  - `survives a flat grid`: `preset: "lake"` style case is not enough; instead call with `landAmount: -0.15, featureSize: 0.5, topography: 8` and assert it returns without throwing and every shape has finite anchors.

- [ ] **Step 3: Run** `bun test src/core/map/generate.test.ts` and confirm the new tests fail on assertions (add the type changes from Step 4 first so they compile; the stubs return no contour shapes).

- [ ] **Step 4: Implement.**
  - `vector.ts`: `role?: "sea" | "lake" | "contour"`; `TerrainSpec` gets `topography?: number`.
  - `generate.ts`: destructure `topography` out of params before `...style`; include it in `terrain` only when defined. Extract the existing ring-to-shapes mapping into a local function taking `(level, fill, stroke, strokeWidth, role?)` so the coast and the bands share it. For bands, when `topography` is set and the preset is not `"lake"`: compute `peak = max(heights)`; for `k = 1..topography`, `level = SEA_LEVEL + k * (peak - SEA_LEVEL) / (topography + 1)`; skip all bands when `peak <= SEA_LEVEL`. Emit shapes in ascending `k` after the coast shapes, `role: "contour"`, stroke `#4a4036`, `strokeWidth: 0.5`.
  - Fill per level: export `BAND_FILLS` (8 hex colours, green to tan to brown to pale grey, first one distinct from `LAND_FILL`); level `k` of `N` uses index `Math.round(((k - 1) * (BAND_FILLS.length - 1)) / (N - 1))`. Callers pass `topography >= 2`; clamp with `Math.max(2, ...)` inside `generateIsland` so a bad value cannot divide by zero.

- [ ] **Step 5: Run** `bun test src/core/map/generate.test.ts` and `bun test`. Expected: all pass.

### Task 2: Persist the role and setting

**Files:**
- Modify: `src/core/map/svg.ts` (role whitelist at `parseShape`, `parseTerrain`)
- Test: `src/core/map/svg.test.ts`

**Interfaces:**
- Consumes: `role: "contour"`, `TerrainSpec.topography` from Task 1.

- [ ] **Step 1: Write failing test** in `svg.test.ts` `describe("terrain metadata")`: a shape with `role: "contour"` and `terrain: { ..., topography: 4 }` round-trips through `serializeSvg` then `parseSvg` with both values intact. Also assert a `topography` that is not a finite number in the SVG text (replace `4` with `"x"` in the JSON) is dropped while the rest of `terrain` survives.

- [ ] **Step 2: Run** `bun test src/core/map/svg.test.ts`; expect FAIL on the role assertion.

- [ ] **Step 3: Implement.** Add `"contour"` to the role whitelist array in `parseShape`. In `parseTerrain`, if `value.topography` is defined but not a finite number, delete it from the returned spec.

- [ ] **Step 4: Run** `bun test`; expect PASS.

### Task 3: Dialog controls and labels

**Files:**
- Modify: `src/mainview/map/generateWorker.ts` (`GenerateParams` gains `topography?: number`)
- Modify: `src/mainview/dialogs/GenerateDialog.svelte`
- Modify: `src/mainview/map/LayersPanel.svelte` (`autoLabel`: `"Contour"` for `role === "contour"`)

**Interfaces:**
- Consumes: `generateIsland` accepts `topography` (worker spreads the request into it, so no worker change).

- [ ] **Step 1: Implement.**
  - `GenerateParams`: add `topography?: number`.
  - Dialog: `let topography = $state(false)` and `let levels = $state(4)`. Below the sliders add a checkbox labelled "Topography" with an info line ("Adds shaded elevation bands inside the land.") and, shown only when checked, a range input 2-8 step 1 labelled "Levels". Build one derived `topographyParam = $derived(topography ? levels : undefined)`; pass `topography: topographyParam` in both the `renderPreview` call and the `onGenerate` call. Match the existing label/slider markup and classes.
  - `autoLabel`: add the contour case.

- [ ] **Step 2: Run** `npx oxlint --fix`, `npx oxfmt`, `bun test`, `npx oxlint --deny-warnings --format=agent`. Expected: no warnings, all tests pass.

- [ ] **Step 3: Manual check** in the app: Generate an island with Topography on, confirm the preview shows bands, generate, click the island (whole group selects), save, reopen the map, regenerate (bands return with the same level count), merge two islands (bands do not merge as land). Report anything not checked.
