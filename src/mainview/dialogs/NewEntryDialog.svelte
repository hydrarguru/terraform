<script lang="ts">
  import DialogHeader from "./DialogHeader.svelte";
  import { cubicOut } from "svelte/easing";
  import { fade, fly } from "svelte/transition";
  import { modal } from "../ui/keyboard";
  import type { EntryType } from "../../core/entries/entry";
  import Select from "../ui/Select.svelte";
  import TypeIcon from "../ui/TypeIcon.svelte";
  import { typeOptions } from "../ui/typeOptions";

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

<div class="backdrop" role="presentation" transition:fade|global={{ duration: 150 }}>
  <div class="dialog" role="dialog" transition:fly|global={{ y: 12, duration: 200, easing: cubicOut }} aria-modal="true" aria-labelledby="new-entry-title" use:modal>
    <DialogHeader id="new-entry-title" title="New entry" onClose={onCancel} />
    <form onsubmit={submit}>
    <label>
      Name
      <input bind:value={name} data-autofocus placeholder="Aldermere" />
    </label>
    <label>
      Type
      <Select bind:value={type} label="Type" options={typeOptions}>
        {#snippet icon(value)}<TypeIcon type={value} size={14} />{/snippet}
      </Select>
    </label>
    {#if error}<p class="error">{error}</p>{/if}
    <div class="row">
      <button type="submit" class="primary" disabled={name.trim() === ""}>Create</button>
    </div>
    </form>
  </div>
</div>
