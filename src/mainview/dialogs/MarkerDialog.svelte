<script lang="ts">
  import { untrack } from "svelte";
  import { cubicOut } from "svelte/easing";
  import { fade, fly } from "svelte/transition";
  import { modal } from "../ui/keyboard";
  import type { EntrySummary } from "../../shared/api";
  import { DEFAULT_MARKER_TYPE, MARKER_TYPES, type MarkerType } from "../../core/map/markerTypes";
  import MarkerGlyph from "../map/MarkerGlyph.svelte";
  import Select from "../ui/Select.svelte";

  let {
    entries,
    entry,
    label,
    type,
    onSave,
    onCancel,
  }: {
    entries: EntrySummary[];
    entry: string | undefined;
    label: string;
    type: MarkerType | undefined;
    onSave: (patch: { entry?: string; label?: string; type: MarkerType }) => void;
    onCancel: () => void;
  } = $props();

  let chosen = $state(untrack(() => entry ?? ""));
  let text = $state(untrack(() => label));
  let chosenType = $state<MarkerType>(untrack(() => type ?? DEFAULT_MARKER_TYPE));
  const typeOptions = MARKER_TYPES.map((value) => ({ value, label: value[0]!.toUpperCase() + value.slice(1) }));

  const options = $derived([
    { value: "", label: "No entry" },
    ...(entry && !entries.some((e) => e.name === entry) ? [{ value: entry, label: `${entry} (missing)` }] : []),
    ...entries.map((e) => ({ value: e.name, label: e.name })),
  ]);

  function submit(event: SubmitEvent) {
    event.preventDefault();
    onSave({ entry: chosen || undefined, label: text.trim() || undefined, type: chosenType });
  }
</script>

<svelte:window onkeydown={(event) => event.key === "Escape" && onCancel()} />

<div class="backdrop" role="presentation" transition:fade|global={{ duration: 150 }}>
  <div class="dialog" role="dialog" transition:fly|global={{ y: 12, duration: 200, easing: cubicOut }} aria-modal="true" aria-labelledby="marker-title" use:modal>
    <h2 id="marker-title">Edit marker</h2>
    <form onsubmit={submit}>
      <label>
        Label
        <input bind:value={text} data-autofocus placeholder="Optional" />
      </label>
      <label>
        Type
        <Select bind:value={chosenType} label="Type" options={typeOptions}>
          {#snippet icon(value)}<MarkerGlyph type={value} size={14} />{/snippet}
        </Select>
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
