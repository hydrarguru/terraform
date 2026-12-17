<script lang="ts">
  import { Dices, Info } from "@lucide/svelte";
  import { cubicOut } from "svelte/easing";
  import { fade, fly } from "svelte/transition";
  import { rollSeed } from "../../core/map/generate";
  import {
    INTERIOR_KINDS,
    INTERIOR_LIMITS,
    INTERIOR_SIZES,
    TILE_SIZE,
    type InteriorKind,
    type InteriorOptions,
    type InteriorSize,
    generateInterior,
    layoutInterior,
  } from "../../core/map/interior";
  import { pathData } from "../../core/map/svg";
  import type { Material } from "../../core/map/vector";
  import MaterialPicker from "../map/MaterialPicker.svelte";
  import MaterialPattern from "../map/MaterialPattern.svelte";
  import { floorMaterials } from "../map/materials";
  import { modal } from "../ui/keyboard";
  import Select from "../ui/Select.svelte";

  type Params = Omit<Parameters<typeof generateInterior>[0], "origin">;

  let {
    onGenerate,
    onClose,
  }: {
    onGenerate: (params: Params) => void | Promise<void>;
    onClose: () => void;
  } = $props();

  const KIND_INFO: Record<InteriorKind, string> = {
    tavern: "A common room with a bar and hearth, plus side rooms.",
    house: "A small home with a hearth.",
    shop: "A shop floor with a counter and back rooms.",
    keep: "A fortified keep with stairs to the upper floors.",
    "city block": "A grid of lots, each with its own street door.",
  };
  const SLIDERS: {
    key: keyof InteriorOptions;
    label: string;
    step: number;
    hint: string;
    display: (value: number) => string;
  }[] = [
    { key: "roomSize", label: "Room size", step: 0.05, display: (v) => `${Math.round(v * 100)}%`, hint: "Scales how large rooms grow before they are split. Low gives many small rooms; high gives a few large ones." },
    { key: "rooms", label: "Rooms", step: 1, display: (v) => (v === 0 ? "Auto" : String(v)), hint: "How many rooms to split the building into. Auto follows Room size. Small footprints cannot hold as many rooms as the slider allows." },
    { key: "exits", label: "Outside doors", step: 1, display: String, hint: "How many doors lead outside, each from a different room." },
    { key: "extraDoors", label: "Extra doors", step: 0.05, display: (v) => `${Math.round(v * 100)}%`, hint: "Adds doors between neighbouring rooms beyond the minimum needed to connect them, creating loops." },
    { key: "windows", label: "Windows", step: 0.05, display: (v) => `${Math.round(v * 100)}%`, hint: "How much of the outer wall has windows." },
  ];
  const PREVIEW_MARGIN = 1;
  const capitalize = (value: string) => value[0]!.toUpperCase() + value.slice(1);
  const kindOptions = INTERIOR_KINDS.map((value) => ({ value, label: capitalize(value) }));
  const sizeOptions = INTERIOR_SIZES.map((value) => ({ value, label: capitalize(value) }));

  let kind = $state<InteriorKind>("tavern");
  let size = $state<InteriorSize>("medium");
  let seed = $state(rollSeed());
  let material = $state<Material>();
  let loadingMaterial = $state(false);
  let options = $state<Required<InteriorOptions>>({ roomSize: 1, rooms: 0, exits: 1, extraDoors: 0, windows: 0.3 });
  let busy = $state(false);
  let error = $state<string | null>(null);

  const params = $derived<Params>({ kind, size, seed: Math.round(seed) || 0, ...options, material });
  const layout = $derived(layoutInterior(params));
  const preview = $derived(generateInterior({ ...params, origin: { x: 0, y: 0 } }));
  const previewShapes = $derived([...preview.floors, ...preview.walls, ...preview.details]);
  const extentX = $derived(((layout.width + PREVIEW_MARGIN * 2) * TILE_SIZE) / 2);
  const extentY = $derived(((layout.height + PREVIEW_MARGIN * 2) * TILE_SIZE) / 2);
  const sizeInfo = $derived(
    `${layout.rooms.length} rooms, ${layout.width}×${layout.height} tiles, about ${layout.width * TILE_SIZE}×${layout.height * TILE_SIZE} map px (one tile is ${TILE_SIZE} px).`,
  );

  async function submit() {
    busy = true;
    error = null;
    try {
      await onGenerate(params);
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
  <div class="dialog interior" role="dialog" transition:fly|global={{ y: 12, duration: 200, easing: cubicOut }} aria-modal="true" aria-labelledby="interior-title" use:modal>
    <h2 id="interior-title">Generate interior</h2>
    <div class="body">
      <div class="preview">
        <svg viewBox="{-extentX} {-extentY} {extentX * 2} {extentY * 2}" role="img" aria-label="Interior preview">
          {#if material}<MaterialPattern id="interior-preview-material" {material} />{/if}
          {#each previewShapes as shape (shape.id)}
            <path
              d={pathData(shape)}
              fill={shape.material ? "url(#interior-preview-material)" : (shape.fill ?? "none")}
              stroke={shape.stroke ?? "none"}
              stroke-width={shape.strokeWidth}
              vector-effect="non-scaling-stroke"
            />
          {/each}
        </svg>
      </div>
      <div class="fields">
        <label class="wide" data-autofocus>
          Kind
          <Select bind:value={kind} label="Kind" options={kindOptions} />
          <span class="info">{KIND_INFO[kind]}</span>
        </label>
        <hr class="separator" />
        <label>
          Size
          <Select bind:value={size} label="Size" options={sizeOptions} />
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
        <span class="info wide">{sizeInfo}</span>
        <MaterialPicker label="Floor material" choices={floorMaterials} size={32} bind:material bind:loading={loadingMaterial} />
        <hr class="separator" />
        {#each SLIDERS as { key, label, step, hint, display }, index (key)}
          <label class="slider">
            <span class="slider-label">
              {label} · {display(options[key])}
              <button type="button" class="hint" aria-label="About {label}" aria-describedby="tip-{key}">
                <Info size={14} aria-hidden="true" />
              </button>
              <span class="tip" class:end={index % 2 === 1} id="tip-{key}" role="tooltip">{hint}</span>
            </span>
            <input
              type="range"
              min={INTERIOR_LIMITS[key].min}
              max={INTERIOR_LIMITS[key].max}
              {step}
              disabled={key === "roomSize" && options.rooms > 0}
              bind:value={options[key]}
            />
          </label>
        {/each}
      </div>
    </div>
    <hr class="separator" />
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <div class="row">
      <button class="danger" onclick={onClose}>Cancel</button>
      <button class="primary" disabled={busy || loadingMaterial} onclick={submit}>{busy ? "Generating" : "Generate"}</button>
    </div>
  </div>
</div>

<style>
  .interior {
    width: min(840px, calc(100vw - 2 * var(--space-lg)));
    max-height: calc(100vh - 2 * var(--space-lg));
    overflow-y: auto;
  }

  .body {
    display: grid;
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
    gap: var(--space-lg);
    align-items: stretch;
  }

  .fields {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: var(--space-sm);
    align-content: start;
  }

  .preview {
    display: grid;
    place-items: center;
    width: 100%;
    min-height: 240px;
    background: var(--color-paper-2);
    border-radius: var(--radius-sm, 4px);
    overflow: hidden;
  }

  .preview svg {
    width: 100%;
    height: 100%;
  }

  .wide {
    grid-column: 1 / -1;
  }

  .separator {
    grid-column: 1 / -1;
    width: 100%;
    margin: var(--space-2xs) 0;
    border: 0;
    border-top: var(--rule-hair) solid var(--color-rule);
  }

  .info {
    font-size: var(--text-xs);
    color: var(--color-muted);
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

  @media (max-width: 760px) {
    .body {
      grid-template-columns: minmax(0, 1fr);
    }

    .preview {
      max-width: 320px;
      margin: 0 auto;
    }
  }

  .interior :global(.select) {
    display: flex;
  }

  .interior :global(.select-trigger) {
    width: 100%;
  }

  .seed {
    display: flex;
    gap: var(--space-xs);
  }

  .seed input {
    flex: 1;
    min-width: 0;
  }
</style>
