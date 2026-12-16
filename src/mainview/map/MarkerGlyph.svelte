<script lang="ts">
  import type { MarkerType } from "../../core/map/markerTypes";
  import { markerIconPaths } from "./markerIcons";

  let { type, size = 16, class: className = "" }: { type: MarkerType; size?: number; class?: string } = $props();
</script>

<svg class={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  {#each markerIconPaths(type) as d}<path {d} />{/each}
</svg>
