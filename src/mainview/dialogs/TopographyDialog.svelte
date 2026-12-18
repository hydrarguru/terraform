<script lang="ts">
  import DialogHeader from "./DialogHeader.svelte";
  import { cubicOut } from "svelte/easing";
  import { fade, fly } from "svelte/transition";
  import {
    DEFAULT_TOPOGRAPHY_LEVELS,
    MAX_TOPOGRAPHY_LEVELS,
    MIN_TOPOGRAPHY_LEVELS,
  } from "../../core/map/generate";
  import { modal } from "../ui/keyboard";

  let { onChoose, onClose }: { onChoose: (levels: number) => void; onClose: () => void } = $props();

  let levels = $state(DEFAULT_TOPOGRAPHY_LEVELS);

  function submit() {
    onClose();
    onChoose(levels);
  }
</script>

<svelte:window onkeydown={(event) => event.key === "Escape" && onClose()} />

<div class="backdrop" role="presentation" transition:fade|global={{ duration: 150 }} onclick={(event) => event.target === event.currentTarget && onClose()}>
  <div class="dialog" role="dialog" transition:fly|global={{ y: 12, duration: 200, easing: cubicOut }} aria-modal="true" aria-labelledby="topography-title" use:modal>
    <DialogHeader id="topography-title" title="Add topography" onClose={onClose} />
    <label data-autofocus>
      Levels · {levels}
      <input type="range" min={MIN_TOPOGRAPHY_LEVELS} max={MAX_TOPOGRAPHY_LEVELS} step="1" bind:value={levels} />
    </label>
    <div class="row">
      <button class="primary" onclick={submit}>Add</button>
    </div>
  </div>
</div>
