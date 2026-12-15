<script lang="ts">
  import { Eye, EyeClosed } from "@lucide/svelte";

  let { open }: { open: boolean } = $props();
</script>

<span class="icon" class:closed={!open}>
  <span class="open-eye"><Eye size={14} aria-hidden="true" /></span>
  <span class="closed-eye"><EyeClosed size={14} aria-hidden="true" /></span>
</span>

<style>
  .icon {
    position: relative;
    display: inline-flex;
  }

  .open-eye,
  .closed-eye {
    display: inline-flex;
    transition: opacity 150ms ease;
  }

  .closed-eye {
    position: absolute;
    inset: 0;
    opacity: 0;
  }

  .closed .open-eye {
    opacity: 0;
  }

  .closed .closed-eye {
    opacity: 1;
  }
</style>
