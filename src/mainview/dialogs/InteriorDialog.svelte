<script lang="ts">
  import { Dices } from "@lucide/svelte";
  import { cubicOut } from "svelte/easing";
  import { fade, fly } from "svelte/transition";
  import { rollSeed } from "../../core/map/generate";
  import { INTERIOR_KINDS, INTERIOR_SIZES, type InteriorKind, type InteriorSize } from "../../core/map/interior";
  import { modal } from "../ui/keyboard";
  import Select from "../ui/Select.svelte";

  let {
    onGenerate,
    onClose,
  }: {
    onGenerate: (params: { kind: InteriorKind; size: InteriorSize; seed: number }) => void;
    onClose: () => void;
  } = $props();

  const capitalize = (value: string) => value[0]!.toUpperCase() + value.slice(1);
  const kindOptions = INTERIOR_KINDS.map((value) => ({ value, label: capitalize(value) }));
  const sizeOptions = INTERIOR_SIZES.map((value) => ({ value, label: capitalize(value) }));

  let kind = $state<InteriorKind>("tavern");
  let size = $state<InteriorSize>("medium");
  let seed = $state(rollSeed());

  function submit() {
    onClose();
    onGenerate({ kind, size, seed: Math.round(seed) || 0 });
  }
</script>

<svelte:window onkeydown={(event) => event.key === "Escape" && onClose()} />

<div class="backdrop" role="presentation" transition:fade|global={{ duration: 150 }} onclick={(event) => event.target === event.currentTarget && onClose()}>
  <div class="dialog interior" role="dialog" transition:fly|global={{ y: 12, duration: 200, easing: cubicOut }} aria-modal="true" aria-labelledby="interior-title" use:modal>
    <h2 id="interior-title">Generate interior</h2>
    <label data-autofocus>
      Kind
      <Select bind:value={kind} label="Kind" options={kindOptions} />
    </label>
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
    <div class="row">
      <button class="danger" onclick={onClose}>Cancel</button>
      <button class="primary" onclick={submit}>Generate</button>
    </div>
  </div>
</div>

<style>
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
