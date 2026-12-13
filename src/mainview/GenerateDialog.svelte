<script lang="ts">
  import { PRESETS, type Preset } from "../core/terrain";

  let {
    onGenerate,
    onClose,
  }: { onGenerate: (params: { preset: Preset; seed: number; size: number }) => Promise<void>; onClose: () => void } =
    $props();

  const SIZES = [64, 128, 256];
  const rollSeed = () => Math.floor(Math.random() * 1_000_000);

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
  <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="generate-title">
    <h2 id="generate-title">Generate island</h2>
    <label>
      Preset
      <select bind:value={preset}>
        {#each PRESETS as option (option)}<option value={option}>{option}</option>{/each}
      </select>
    </label>
    <label>
      Seed
      <span class="seed">
        <input type="number" bind:value={seed} />
        <button type="button" onclick={() => (seed = rollSeed())}>Re-roll</button>
      </span>
    </label>
    <label>
      Size
      <select bind:value={size}>
        {#each SIZES as option (option)}<option value={option}>{option}</option>{/each}
      </select>
    </label>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <div class="row">
      <button onclick={onClose}>Cancel</button>
      <button class="primary" disabled={busy} onclick={submit}>{busy ? "Generating" : "Generate"}</button>
    </div>
  </div>
</div>

<style>
  .seed {
    display: flex;
    gap: var(--space-xs);
  }

  .seed input {
    flex: 1;
  }
</style>
