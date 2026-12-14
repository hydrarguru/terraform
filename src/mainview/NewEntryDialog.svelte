<script lang="ts">
  import { modal } from "./keyboard";
  import { ENTRY_TYPES, type EntryType } from "../core/entry";
  import Select from "./Select.svelte";

  let {
    onCreate,
    onCancel,
    initialName = "",
  }: {
    onCreate: (name: string, type: EntryType) => Promise<string | null>;
    onCancel: () => void;
    initialName?: string;
  } = $props();

  let name = $derived(initialName);
  let type = $state<EntryType>("place");
  let error = $state<string | null>(null);

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    error = await onCreate(name.trim(), type);
  }
</script>

<svelte:window onkeydown={(event) => event.key === "Escape" && onCancel()} />

<div class="backdrop" role="presentation">
  <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="new-entry-title" use:modal>
    <h2 id="new-entry-title">New entry</h2>
    <form onsubmit={submit}>
    <label>
      Name
      <input bind:value={name} data-autofocus placeholder="Aldermere" />
    </label>
    <label>
      Type
      <Select bind:value={type} label="Type" options={ENTRY_TYPES.map((value) => ({ value, label: value }))} />
    </label>
    {#if error}<p class="error">{error}</p>{/if}
    <div class="row">
      <button type="button" onclick={onCancel}>Cancel</button>
      <button type="submit" class="primary" disabled={name.trim() === ""}>Create</button>
    </div>
    </form>
  </div>
</div>
