<script lang="ts">
  import { untrack } from "svelte";
  import { cubicOut } from "svelte/easing";
  import { fade, fly } from "svelte/transition";
  import type { EntrySummary } from "../../shared/api";
  import { canHaveInterior } from "../../core/map/markerTypes";
  import { modal } from "../ui/keyboard";
  import Select from "../ui/Select.svelte";

  let {
    entries,
    onChoose,
    onClose,
  }: {
    entries: EntrySummary[];
    onChoose: (name: string) => void;
    onClose: () => void;
  } = $props();

  const candidates = $derived(entries.filter(({ type }) => canHaveInterior(type)));
  const options = $derived(candidates.map(({ name }) => ({ value: name, label: name })));
  let target = $state(untrack(() => candidates.find(({ type }) => type === "place")?.name ?? candidates[0]?.name ?? ""));

  function submit() {
    onClose();
    onChoose(target);
  }
</script>

<svelte:window onkeydown={(event) => event.key === "Escape" && onClose()} />

<div class="backdrop" role="presentation" transition:fade|global={{ duration: 150 }} onclick={(event) => event.target === event.currentTarget && onClose()}>
  <div class="dialog" role="dialog" transition:fly|global={{ y: 12, duration: 200, easing: cubicOut }} aria-modal="true" aria-labelledby="open-interior-title" use:modal>
    <h2 id="open-interior-title">Open interior map</h2>
    <label data-autofocus>
      Entry
      <Select bind:value={target} label="Entry" {options} />
    </label>
    <div class="row">
      <button onclick={onClose}>Cancel</button>
      <button class="primary" onclick={submit}>Open</button>
    </div>
  </div>
</div>
