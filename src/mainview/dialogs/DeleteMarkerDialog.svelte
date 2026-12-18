<script lang="ts">
  import DialogHeader from "./DialogHeader.svelte";
  import { cubicOut } from "svelte/easing";
  import { fade, fly } from "svelte/transition";
  import { modal } from "../ui/keyboard";

  let {
    name,
    entry,
    onConfirm,
    onCancel,
  }: { name: string; entry: string | null; onConfirm: (deleteEntry: boolean) => void; onCancel: () => void } = $props();

  let deleteEntry = $state(false);
</script>

<svelte:window onkeydown={(event) => event.key === "Escape" && onCancel()} />

<div class="backdrop" role="presentation" transition:fade|global={{ duration: 150 }} onclick={(event) => event.target === event.currentTarget && onCancel()}>
  <div class="dialog" role="alertdialog" transition:fly|global={{ y: 12, duration: 200, easing: cubicOut }} aria-modal="true" aria-labelledby="delete-marker-title" use:modal>
    <DialogHeader id="delete-marker-title" title="Delete marker" onClose={onCancel} />
    <p>Delete “{name}”? You can undo this afterwards.</p>
    {#if entry}
      <label class="check">
        <input type="checkbox" bind:checked={deleteEntry} />
        Also delete the entry “{entry}” (cannot be undone)
      </label>
    {/if}
    <div class="row">
      <button class="danger" onclick={() => onConfirm(deleteEntry)}>Delete</button>
    </div>
  </div>
</div>
