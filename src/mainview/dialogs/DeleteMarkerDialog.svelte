<script lang="ts">
  import { cubicOut } from "svelte/easing";
  import { fade, fly } from "svelte/transition";
  import { modal } from "../ui/keyboard";

  let { name, onConfirm, onCancel }: { name: string; onConfirm: () => void; onCancel: () => void } = $props();
</script>

<svelte:window onkeydown={(event) => event.key === "Escape" && onCancel()} />

<div class="backdrop" role="presentation" transition:fade|global={{ duration: 150 }} onclick={(event) => event.target === event.currentTarget && onCancel()}>
  <div class="dialog" role="alertdialog" transition:fly|global={{ y: 12, duration: 200, easing: cubicOut }} aria-modal="true" aria-labelledby="delete-marker-title" use:modal>
    <h2 id="delete-marker-title">Delete marker</h2>
    <p>Delete “{name}”? You can undo this afterwards.</p>
    <div class="row">
      <button data-autofocus onclick={onCancel}>Cancel</button>
      <button class="danger" onclick={onConfirm}>Delete</button>
    </div>
  </div>
</div>
