<script lang="ts">
  import { CELL_SIZE, rollSeed } from "../core/generate";
  import { PRESETS, type Preset } from "../core/terrain";
  import Select from "./Select.svelte";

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
  ];
  const presetOptions = PRESETS.map((value) => ({
    value,
    label: value[0]!.toUpperCase() + value.slice(1),
  }));
  const sizeOptions = SIZES.map(({ cells, name }) => ({ value: cells, label: name }));
  const sizeInfo = (cells: number) =>
    `${cells}×${cells} cells, about ${cells * CELL_SIZE}×${cells * CELL_SIZE} map px (one cell is ${CELL_SIZE} px).`;

  let preset = $state<Preset>("island");
  let seed = $state(rollSeed());
  let size = $state(128);
  let busy = $state(false);
  let error = $state<string | null>(null);

  async function submit() {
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
    <label>
      Preset
      <Select bind:value={preset} label="Preset" options={presetOptions} />
      <span class="info">{PRESET_INFO[preset]}</span>
    </label>
    <label>
      Seed
      <span class="seed">
        <input type="number" bind:value={seed} />
        <button type="button" onclick={() => (seed = rollSeed())}>New seed</button>
      </span>
    </label>
    <label>
      Size
      <Select bind:value={size} label="Size" options={sizeOptions} />
      <span class="info">{sizeInfo(size)}</span>
    </label>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <div class="row">
      <button onclick={onClose}>Cancel</button>
      <button class="primary" disabled={busy} onclick={submit}>{busy ? "Generating" : "Generate"}</button>
    </div>
  </div>
</div>

<style>
  .generate :global(.select-trigger),
  .generate input[type="number"] {
    min-height: 48px;
    font-size: var(--text-md);
  }

  .generate :global(.select) {
    display: flex;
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
