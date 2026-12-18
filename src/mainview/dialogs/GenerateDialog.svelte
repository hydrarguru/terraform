<script lang="ts">
  import { cubicOut } from "svelte/easing";
  import { fade, fly } from "svelte/transition";
  import { CELL_SIZE, DEFAULT_TOPOGRAPHY_LEVELS, LAND_FILL, MAX_TOPOGRAPHY_LEVELS, MIN_TOPOGRAPHY_LEVELS, WATER_FILL, rollSeed } from "../../core/map/generate";
  import { Dices, Info, Waves } from "@lucide/svelte";
  import {
    DEFAULT_STYLE,
    METHODS,
    PRESETS,
    type Method,
    type Preset,
    type TerrainStyle,
  } from "../../core/map/terrain";
  import { pathData } from "../../core/map/svg";
  import type { Material, Shape } from "../../core/map/vector";
  import { type GenerateParams, generateInWorker } from "../map/generateWorker";
  import MaterialPicker from "../map/MaterialPicker.svelte";
  import MaterialPattern from "../map/MaterialPattern.svelte";
  import { terrainMaterials } from "../map/materials";
  import { modal } from "../ui/keyboard";
  import Select, { type SelectOption } from "../ui/Select.svelte";

  let {
    onGenerate,
    onClose,
  }: {
    onGenerate: (params: Omit<GenerateParams, "origin">) => Promise<void>;
    onClose: () => void;
  } = $props();

  const PRESET_INFO: Record<Preset, string> = {
    island: "One landmass with a rounded coast.",
    archipelago: "Many small islands scattered across the area.",
    continent: "Sprawling land that fills the whole area.",
    lake: "A body of water. Place it on land and merge to carve out a lake.",
    atoll: "A ring of islands around a lagoon.",
    peninsula: "Land reaching out from one edge.",
    bay: "A coastline with a bay cut into it.",
  };
  const METHOD_INFO: Record<Method, string> = {
    noise: "Smooth, natural coastlines.",
    voronoi: "Angular coasts shaped like hand-drawn map cells.",
    cellular: "Chunky, cave-like blobs.",
  };
  type SliderKey = Exclude<keyof TerrainStyle, "method">;
  const SLIDERS: { key: SliderKey; label: string; min: number; max: number; step: number; hint: string }[] = [
    { key: "featureSize", label: "Feature size", min: 0.5, max: 2, step: 0.05, hint: "Scales every landmass and gap. Below 1 gives more, smaller islands; above 1 gives fewer, larger ones." },
    { key: "landAmount", label: "Land amount", min: -0.15, max: 0.15, step: 0.01, hint: "Raises or lowers the sea level. Positive values grow the land, negative values flood it. The edges of the area always stay underwater." },
    { key: "roughness", label: "Roughness", min: 0.2, max: 0.8, step: 0.05, hint: "How much fine detail the coast has. Low is smooth and rounded, high is ragged. With Voronoi and Cellular it blends extra detail into the cell shapes." },
    { key: "warp", label: "Coast warp", min: 0, max: 0.8, step: 0.05, hint: "Distorts the map before it is cut into coastlines. Higher values give fjords, inlets and twisting shores." },
    { key: "clustering", label: "Clustering", min: 0, max: 1, step: 0.05, hint: "Groups land into dense and sparse regions. Raise it on large archipelagos to break up the evenly spaced look; 0 gives uniform islands." },
  ];
  const SIZES = [
    { cells: 32, name: "Tiny" },
    { cells: 64, name: "Small" },
    { cells: 128, name: "Medium" },
    { cells: 256, name: "Large" },
    { cells: 512, name: "Huge" },
    { cells: 1024, name: "Vast" },
  ];
  const CUSTOM = "custom";
  const MIN_CELLS = 16;
  const MAX_CELLS = 1024;
  const SLOW_CELLS = 512;
  const methodOptions = METHODS.map((value) => ({
    value,
    label: value[0]!.toUpperCase() + value.slice(1),
  }));
  const presetOptions = PRESETS.map((value) => ({
    value,
    label: value[0]!.toUpperCase() + value.slice(1),
  }));
  const sizeOptions: SelectOption<number | string>[] = [
    ...SIZES.map(({ cells, name }) => ({ value: cells, label: `${name} · ${cells}` })),
    { value: CUSTOM, label: "Custom…" },
  ];
  const sizeInfo = (cells: number) =>
    `${cells}×${cells} cells, about ${cells * CELL_SIZE}×${cells * CELL_SIZE} map px (one cell is ${CELL_SIZE} px).`;

  let preset = $state<Preset>("island");
  let seed = $state(rollSeed());
  let sizeChoice = $state<number | string>(128);
  let customSize = $state(200);
  const size = $derived(sizeChoice === CUSTOM ? Math.round(customSize) : (sizeChoice as number));
  const sizeValid = $derived(Number.isInteger(size) && size >= MIN_CELLS && size <= MAX_CELLS);
  let style = $state<TerrainStyle>({ ...DEFAULT_STYLE });
  let selectedMaterial = $state<Material>();
  let loadingMaterial = $state(false);
  const material = $derived(preset === "lake" ? undefined : selectedMaterial);
  let topography = $state(false);
  let levels = $state(DEFAULT_TOPOGRAPHY_LEVELS);
  const topographyParam = $derived(topography ? levels : undefined);
  let busy = $state(false);
  let error = $state<string | null>(null);

  const PREVIEW_MAX_CELLS = 512;
  let previewShapes = $state<Shape[]>([]);
  let showWater = $state(true);
  const previewable = $derived(sizeValid && size <= PREVIEW_MAX_CELLS);
  const previewBackground = $derived(
    !showWater ? "var(--color-paper-2)" : preset === "lake" ? LAND_FILL : WATER_FILL,
  );
  const previewExtent = $derived((size * CELL_SIZE) / 2);

  type PreviewRequest = Parameters<typeof generateInWorker>[0];
  let previewRunning = false;
  let previewQueued: PreviewRequest | null = null;

  async function renderPreview(request: PreviewRequest) {
    if (previewRunning) {
      previewQueued = request;
      return;
    }
    previewRunning = true;
    let shapes: Shape[] = [];
    try {
      shapes = await generateInWorker(request);
    } catch {
      shapes = [];
    }
    previewRunning = false;
    if (previewQueued) {
      const next = previewQueued;
      previewQueued = null;
      await renderPreview(next);
    } else if (previewable) {
      previewShapes = shapes;
    }
  }

  $effect(() => {
    if (!previewable) {
      previewQueued = null;
      previewShapes = [];
      return;
    }
    renderPreview({ preset, seed, size, ...style, topography: topographyParam, origin: { x: 0, y: 0 } });
  });

  async function submit() {
    if (!sizeValid) {
      error = `Size must be between ${MIN_CELLS} and ${MAX_CELLS} cells.`;
      return;
    }
    busy = true;
    error = null;
    try {
      await onGenerate({ preset, seed, size, ...style, topography: topographyParam, material });
      onClose();
    } catch (failure) {
      error = failure instanceof Error ? failure.message : String(failure);
    } finally {
      busy = false;
    }
  }
</script>

<svelte:window onkeydown={(event) => event.key === "Escape" && onClose()} />

<div class="backdrop" role="presentation" transition:fade|global={{ duration: 150 }} onclick={(event) => event.target === event.currentTarget && onClose()}>
  <div class="dialog generate" role="dialog" transition:fly|global={{ y: 12, duration: 200, easing: cubicOut }} aria-modal="true" aria-labelledby="generate-title" use:modal>
    <h2 id="generate-title">Generate terrain</h2>
    <div class="body">
      <div class="preview" class:empty={!previewable} style:--preview-background={previewBackground}>
        {#if previewable}
          <svg
            viewBox="{-previewExtent} {-previewExtent} {previewExtent * 2} {previewExtent * 2}"
            role="img"
            aria-label="Terrain preview"
          >
            {#if material}<MaterialPattern id="terrain-preview-material" {material} />{/if}
            {#each previewShapes as shape (shape.id)}
              <path
                d={pathData(shape)}
                fill={shape.role === "lake" && !showWater ? "none" : material && !shape.role ? "url(#terrain-preview-material)" : (shape.fill ?? "none")}
                stroke={shape.stroke ?? "none"}
                stroke-width={shape.strokeWidth}
                fill-rule="evenodd"
                vector-effect="non-scaling-stroke"
              />
            {/each}
          </svg>
        {:else}
          <span class="info">No preview above {PREVIEW_MAX_CELLS} cells.</span>
        {/if}
        <button
          type="button"
          class="water-toggle"
          aria-pressed={showWater}
          title={showWater ? "Hide water in the preview" : "Show water in the preview"}
          onclick={() => (showWater = !showWater)}
        >
          <Waves class="button-icon" size={14} aria-hidden="true" />
          Water
        </button>
      </div>
      <div class="fields">
        <label class="wide" data-autofocus>
          Preset
          <Select bind:value={preset} label="Preset" options={presetOptions} />
          <span class="info">{PRESET_INFO[preset]}</span>
        </label>
        <label class="wide">
          Method
          <Select bind:value={style.method} label="Method" options={methodOptions} />
          <span class="info">{METHOD_INFO[style.method]}</span>
        </label>
        <hr class="separator" />
        <label>
          Size
          <Select bind:value={sizeChoice} label="Size" options={sizeOptions} />
          {#if sizeChoice === CUSTOM}
            <input
              type="number"
              aria-label="Custom size in cells"
              min={MIN_CELLS}
              max={MAX_CELLS}
              step="1"
              bind:value={customSize}
            />
          {/if}
        </label>
        <label>
          Seed
          <span class="seed">
            <input type="number" bind:value={seed} />
            <button type="button" aria-label="Roll a new seed" title="Roll a new seed" onclick={() => (seed = rollSeed())}>
              <Dices size={16} aria-hidden="true" />
            </button>
          </span>
        </label>
        <span class="info wide">
          {sizeValid ? sizeInfo(size) : `Enter ${MIN_CELLS}–${MAX_CELLS} cells.`}
          {#if size >= SLOW_CELLS}Large areas can take a while to generate.{/if}
        </span>
        <div class="wide" hidden={preset === "lake"}>
          <MaterialPicker label="Land material" choices={terrainMaterials} size={96} bind:material={selectedMaterial} bind:loading={loadingMaterial} />
        </div>
        <hr class="separator" />
        {#each SLIDERS as { key, label, min, max, step, hint }, index (key)}
          <label class="slider">
            <span class="slider-label">
              {label}
              <button type="button" class="hint" aria-label="About {label}" aria-describedby="tip-{key}">
                <Info size={14} aria-hidden="true" />
              </button>
              <span class="tip" class:end={index % 2 === 1} id="tip-{key}" role="tooltip">{hint}</span>
            </span>
            <input type="range" {min} {max} {step} bind:value={style[key]} />
          </label>
        {/each}
        <label class="wide check">
          <input type="checkbox" bind:checked={topography} />
          Topography
          <span class="info">Adds shaded elevation bands inside the land.</span>
        </label>
        {#if topography}
          <label class="wide">
            Levels · {levels}
            <input type="range" min={MIN_TOPOGRAPHY_LEVELS} max={MAX_TOPOGRAPHY_LEVELS} step="1" bind:value={levels} />
          </label>
        {/if}
      </div>
    </div>
    <hr class="separator" />
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <div class="row">
      <button class="danger" onclick={onClose}>Cancel</button>
      <button class="primary" disabled={busy || (preset !== "lake" && loadingMaterial)} onclick={submit}>{busy ? "Generating" : "Generate"}</button>
    </div>
  </div>
</div>

<style>
  .generate {
    width: min(840px, calc(100vw - 2 * var(--space-lg)));
    max-height: calc(100vh - 2 * var(--space-lg));
    overflow-y: auto;
  }

  .fields {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: var(--space-sm);
  }

  .body {
    display: grid;
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
    gap: var(--space-lg);
    align-items: stretch;
  }

  .preview {
    display: grid;
    place-items: center;
    width: 100%;
    min-height: 240px;
    position: relative;
    background: var(--preview-background);
    border-radius: var(--radius-sm, 4px);
    overflow: hidden;
  }

  .preview.empty {
    background: var(--color-paper-2);
  }

  .preview .info {
    padding: var(--space-sm);
    text-align: center;
  }

  .water-toggle {
    position: absolute;
    right: var(--space-xs);
    bottom: var(--space-xs);
    min-height: 28px;
    padding: 0 var(--space-sm);
    background: var(--color-paper);
    font-size: var(--text-xs);
  }

  .water-toggle[aria-pressed="true"] {
    background: var(--color-accent-soft);
    border-color: transparent;
    color: var(--color-accent-soft-ink);
  }

  .preview svg {
    width: 100%;
    height: 100%;
  }

  .separator {
    grid-column: 1 / -1;
    width: 100%;
    margin: var(--space-2xs) 0;
    border: 0;
    border-top: var(--rule-hair) solid var(--color-rule);
  }

  .slider {
    position: relative;
  }

  .slider input {
    display: block;
  }

  .slider-label {
    display: flex;
    align-items: center;
    gap: var(--space-2xs);
  }

  .hint {
    min-height: 0;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--color-muted);
  }

  .hint:hover,
  .hint:focus-visible {
    color: var(--color-ink);
  }

  .tip {
    position: absolute;
    left: 0;
    bottom: calc(100% + var(--space-2xs));
    z-index: 2;
    width: max-content;
    max-width: 240px;
    padding: var(--space-xs) var(--space-sm);
    border: var(--rule-hair) solid var(--color-rule);
    border-radius: var(--space-xs);
    background: var(--color-paper);
    box-shadow: var(--shadow-card);
    font-size: var(--text-xs);
    line-height: 1.4;
    color: var(--color-ink);
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
    transition: opacity 0.12s;
  }

  .tip.end {
    left: auto;
    right: 0;
  }

  .hint:hover ~ .tip,
  .hint:focus-visible ~ .tip {
    opacity: 1;
    visibility: visible;
  }

  @media (max-width: 760px) {
    .body {
      grid-template-columns: minmax(0, 1fr);
    }

    .preview {
      max-width: 320px;
      margin: 0 auto;
    }
  }

  .wide {
    grid-column: 1 / -1;
  }

  .generate .check {
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-xs);
  }

  .check input {
    width: auto;
    flex: none;
  }

  .check .info {
    flex-basis: 100%;
  }

  .generate :global(.select) {
    display: flex;
  }

  .generate :global(.select-trigger) {
    width: 100%;
  }

  .info {
    font-size: var(--text-xs);
    color: var(--color-muted);
  }


  .seed {
    display: flex;
    gap: var(--space-xs);
  }

  .seed input {
    flex: 1;
    min-width: 0;
  }

  input[type="range"] {
    margin: 0;
    appearance: none;
    min-height: 20px;
    padding: 0;
    border: 0;
    background: transparent;
  }

  input[type="range"]::-webkit-slider-runnable-track {
    height: 4px;
    border-radius: 2px;
    background: var(--color-rule);
  }

  input[type="range"]::-webkit-slider-thumb {
    appearance: none;
    width: 16px;
    height: 16px;
    margin-top: -6px;
    border: 0;
    border-radius: 50%;
    background: var(--color-accent);
  }
</style>
