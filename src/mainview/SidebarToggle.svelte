<script lang="ts">
  let {
    open,
    floating = false,
    onToggle,
  }: { open: boolean; floating?: boolean; onToggle: () => void } = $props();

  const label = $derived(open ? "Close sidebar" : "Open sidebar");
</script>

<button
  class="sidebar-toggle electrobun-webkit-app-region-no-drag"
  class:floating
  onclick={onToggle}
  aria-label={label}
  title="{label} (Cmd/Ctrl+B)"
>
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <rect x="3" y="4" width="18" height="16" rx="2.5" />
    <path d="M9.5 4v16" />
  </svg>
</button>
