<script lang="ts">
  import { cubicOut } from "svelte/easing";
  import { fade, fly } from "svelte/transition";
  import { modal } from "./keyboard";
  import type { EntrySummary } from "../shared/api";
  import Select from "./Select.svelte";

  let {
    entries,
    entry,
    label,
    onSave,
    onCancel,
  }: {
    entries: EntrySummary[];
    entry: string | undefined;
    label: string;
    onSave: (patch: { entry?: string; label?: string }) => void;
    onCancel: () => void;
  } = $props();

  let chosen = $state(entry ?? "");
  let text = $state(label);

  const options = $derived([
    { value: "", label: "No entry" },
    ...(entry && !entries.some((e) => e.name === entry) ? [{ value: entry, label: `${entry} (missing)` }] : []),
    ...entries.map((e) => ({ value: e.name, label: e.name })),
  ]);

  function submit(event: SubmitEvent) {
    event.preventDefault();
    onSave({ entry: chosen || undefined, label: text.trim() || undefined });
  }
</script>

<svelte:window onkeydown={(event) => event.key === "Escape" && onCancel()} />

<div class="backdrop" role="presentation" transition:fade|global={{ duration: 150 }}>
  <div class="dialog" role="dialog" transition:fly|global={{ y: 12, duration: 200, easing: cubicOut }} aria-modal="true" aria-labelledby="marker-title" use:modal>
    <h2 id="marker-title">Marker</h2>
    <form onsubmit={submit}>
      <label>
        Label
        <input bind:value={text} data-autofocus placeholder="Optional" />
      </label>
      <label>
        Entry
        <Select bind:value={chosen} label="Entry" {options} />
      </label>
      <div class="row">
        <button type="button" onclick={onCancel}>Cancel</button>
        <button type="submit" class="primary">Save</button>
      </div>
    </form>
  </div>
</div>
