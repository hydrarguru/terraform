<script lang="ts">
  import { onMount } from "svelte";
  import type { Material } from "../../core/map/vector";
  import type { SavedPatchMaterial } from "../../shared/patchMaterials";
  import { api } from "../state/api";
  import Select from "../ui/Select.svelte";
  import { SOLID_MATERIAL, type MaterialChoice } from "./materials";

  let {
    label,
    choices,
    size,
    material = $bindable(),
    loading = $bindable(false),
  }: {
    label: string;
    choices: MaterialChoice[];
    size: number;
    material: Material | undefined;
    loading?: boolean;
  } = $props();

  let selected = $state(SOLID_MATERIAL);
  let saved = $state<SavedPatchMaterial[]>([]);
  let error = $state("");

  const options = $derived([...choices, ...saved.map(({ id, title }) => ({ value: id, label: title }))]);
  const credit = $derived(saved.find(({ id }) => id === selected)?.credit);

  onMount(() => {
    void api.listPatchMaterials({}).then(
      (library) => (saved = library),
      () => (error = "Could not read the offline material library."),
    );
  });

  async function select(value: string) {
    if (loading) return;
    error = "";
    const builtIn = choices.find((choice) => choice.value === value);
    if (builtIn) {
      selected = value;
      material = builtIn.material;
      return;
    }
    loading = true;
    try {
      const { tile } = await api.readPatchMaterial({ id: value });
      selected = value;
      material = { tile, size };
    } catch (failure) {
      error = failure instanceof Error ? failure.message : "Could not load the saved material.";
    } finally {
      loading = false;
    }
  }
</script>

<div class="material-picker">
  <span>{label}</span>
  <Select {label} {options} disabled={loading} bind:value={() => selected, (value) => void select(value)} />
  {#if credit}<span class="credit">{credit}</span>{/if}
  {#if error}<span role="alert">{error}</span>{/if}
</div>

<style>
  .material-picker {
    display: grid;
    gap: var(--space-xs);
    grid-column: 1 / -1;
    min-width: 0;
  }
  .credit {
    color: var(--color-muted);
    font-size: var(--text-xs);
  }
</style>
