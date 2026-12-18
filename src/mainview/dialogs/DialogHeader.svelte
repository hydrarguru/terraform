<script lang="ts">
  import { X } from "@lucide/svelte";

  let { id, title, onClose }: {
    id: string;
    title: string;
    onClose: () => void;
  } = $props();
</script>

<header>
  <h2 {id}>{title}</h2>
  <button type="button" class="quiet" aria-label="Close" onclick={onClose}>
    <X size={18} aria-hidden="true" />
  </button>
</header>

<style>
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-sm);
  }
  h2 { margin: 0; }
  button.quiet { width: 36px; padding: 0; flex-shrink: 0; }
</style>
