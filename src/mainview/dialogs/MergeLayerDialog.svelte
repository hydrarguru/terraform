<script lang="ts" module>
  export const NEW_LAYER = "__new__";
</script>

<script lang="ts">
  import DialogHeader from "./DialogHeader.svelte";
  import { untrack } from "svelte";
  import { cubicOut } from "svelte/easing";
  import { fade, fly } from "svelte/transition";
  import { modal } from "../ui/keyboard";
  import type { Layer } from "../../core/map/vector";
  import Select from "../ui/Select.svelte";

  let {
    layers,
    initial,
    onChoose,
    onClose,
  }: {
    layers: Layer[];
    initial: string;
    onChoose: (target: string) => void;
    onClose: () => void;
  } = $props();

  const options = $derived([
    ...layers.filter((layer) => !layer.locked).map((layer) => ({ value: layer.id, label: layer.name })),
    { value: NEW_LAYER, label: "New layer" },
  ]);
  let target = $state(untrack(() => (options.some((option) => option.value === initial) ? initial : NEW_LAYER)));

  function submit() {
    onClose();
    onChoose(target);
  }
</script>

<svelte:window onkeydown={(event) => event.key === "Escape" && onClose()} />

<div class="backdrop" role="presentation" transition:fade|global={{ duration: 150 }} onclick={(event) => event.target === event.currentTarget && onClose()}>
  <div class="dialog" role="dialog" transition:fly|global={{ y: 12, duration: 200, easing: cubicOut }} aria-modal="true" aria-labelledby="merge-title" use:modal>
    <DialogHeader id="merge-title" title="Merge across layers" onClose={onClose} />
    <label>
      Place the merged object on
      <Select bind:value={target} label="Target layer" options={options} />
    </label>
    <div class="row">
      <button class="primary" onclick={submit}>Merge</button>
    </div>
  </div>
</div>
