<script lang="ts">
  import type { MarkerType } from "../core/markerTypes";
  import { markerIconPaths } from "./markerIcons";

  let { type, size = 16 }: { type: MarkerType; size?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  {#each markerIconPaths(type) as d}<path {d} />{/each}
</svg>
