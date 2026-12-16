<script lang="ts">
  import { shortcut } from "../state/shortcuts";

  let {
    open,
    onToggle,
    side = "left",
  }: { open: boolean; onToggle: () => void; side?: "left" | "right" } = $props();

  const label = $derived(
    side === "left"
      ? `${open ? "Close" : "Open"} sidebar`
      : `${open ? "Hide" : "Show"} links and prompts`,
  );
  const title = $derived(`${label} (${shortcut(side === "left" ? ["Mod", "B"] : ["Mod", "Shift", "B"])})`);
</script>

<button
  class="sidebar-toggle electrobun-webkit-app-region-no-drag"
  onclick={onToggle}
  aria-label={label}
  {title}
>
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
    <rect x="3" y="4" width="18" height="16" rx="2.5" />
    <path d={side === "left" ? "M9.5 4v16" : "M14.5 4v16"} />
  </svg>
</button>
