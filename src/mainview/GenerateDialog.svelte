<script lang="ts">
  import { CELL_SIZE, WATER_FILL, rollSeed } from "../core/generate";
  import { Dices } from "@lucide/svelte";
  import { DEFAULT_ROUGHNESS, DEFAULT_WARP, PRESETS, type Preset } from "../core/terrain";
  import { pathData } from "../core/svg";
  import type { Shape } from "../core/vector";
  import { generateInWorker } from "./generateWorker";
  import Select, { type SelectOption } from "./Select.svelte";

  let {
    onGenerate,
    onClose,
  }: {
    onGenerate: (params: {
      preset: Preset;
      seed: number;
      size: number;
      roughness: number;
      warp: number;
    }) => Promise<void>;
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
  let roughness = $state(DEFAULT_ROUGHNESS);
  let warp = $state(DEFAULT_WARP);
  let busy = $state(false);
  let error = $state<string | null>(null);

  const PREVIEW_MAX_CELLS = 512;
  let previewShapes = $state<Shape[]>([]);
  const previewable = $derived(sizeValid && size <= PREVIEW_MAX_CELLS);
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
    renderPreview({ preset, seed, size, roughness, warp, origin: { x: 0, y: 0 } });
  });

  async function submit() {
    if (!sizeValid) {
      error = `Size must be between ${MIN_CELLS} and ${MAX_CELLS} cells.`;
      return;
    }
    busy = true;
    error = null;
    try {
      await onGenerate({ preset, seed, size, roughness, warp });
      onClose();
    } catch (failure) {
      error = failure instanceof Error ? failure.message : String(failure);
    } finally {
      busy = false;
    }
  }
</script>

<svelte:window onkeydown={(event) => event.key === "Escape" && onClose()} />

<div class="backdrop" role="presentation" onclick={(event) => event.target === event.currentTarget && onClose()}>
  <div class="dialog generate" role="dialog" aria-modal="true" aria-labelledby="generate-title">
    <h2 id="generate-title">Generate terrain</h2>
    <div class="preview" style:--preview-water={WATER_FILL}>
      {#if previewable}
        <svg
          viewBox="{-previewExtent} {-previewExtent} {previewExtent * 2} {previewExtent * 2}"
          role="img"
          aria-label="Terrain preview"
        >
          {#each previewShapes as shape (shape.id)}
            <path
              d={pathData(shape)}
              fill={shape.fill ?? "none"}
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
    </div>
    <div class="fields">
      <label class="wide">
        Preset
        <Select bind:value={preset} label="Preset" options={presetOptions} />
        <span class="info">{PRESET_INFO[preset]}</span>
      </label>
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
      <label>
        Roughness
        <input type="range" min="0.2" max="0.8" step="0.05" bind:value={roughness} />
      </label>
      <label>
        Coast warp
        <input type="range" min="0" max="0.8" step="0.05" bind:value={warp} />
      </label>
      <span class="info wide">
        {sizeValid ? sizeInfo(size) : `Enter ${MIN_CELLS}–${MAX_CELLS} cells.`}
        {#if size >= SLOW_CELLS}Large areas can take a while to generate.{/if}
      </span>
    </div>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <div class="row">
      <button onclick={onClose}>Cancel</button>
      <button class="primary" disabled={busy} onclick={submit}>{busy ? "Generating" : "Generate"}</button>
    </div>
  </div>
</div>

<style>
  .generate {
    width: min(460px, calc(100vw - 2 * var(--space-lg)));
  }

  .fields {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: var(--space-sm);
  }

  .preview {
    display: grid;
    place-items: center;
    width: 160px;
    height: 160px;
    margin: 0 auto var(--space-sm);
    background: var(--preview-water);
    border-radius: var(--radius-sm, 4px);
    overflow: hidden;
  }

  .preview .info {
    padding: var(--space-sm);
    text-align: center;
    color: var(--color-paper);
  }

  .preview svg {
    width: 100%;
    height: 100%;
  }

  .wide {
    grid-column: 1 / -1;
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
