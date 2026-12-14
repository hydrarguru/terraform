<script lang="ts">
  import { CELL_SIZE, rollSeed } from "../core/generate";
  import { Dices } from "@lucide/svelte";
  import { PRESETS, type Preset } from "../core/terrain";
  import Select, { type SelectOption } from "./Select.svelte";

  let {
    onGenerate,
    onClose,
  }: {
    onGenerate: (params: { preset: Preset; seed: number; size: number }) => Promise<void>;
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
  let busy = $state(false);
  let error = $state<string | null>(null);

  async function submit() {
    if (!sizeValid) {
      error = `Size must be between ${MIN_CELLS} and ${MAX_CELLS} cells.`;
      return;
    }
    busy = true;
    error = null;
    try {
      await onGenerate({ preset, seed, size });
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
    grid-template-columns: 1fr 1fr;
    gap: var(--space-sm);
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
  }
</style>
