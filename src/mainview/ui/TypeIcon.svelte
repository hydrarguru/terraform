<script lang="ts">
  import { Layers, Lightbulb } from "@lucide/svelte";
  import type { EntryType } from "../../core/entries/entry";
  import MarkerGlyph from "../map/MarkerGlyph.svelte";

  let { type, size = 16, class: className = "" }: { type: EntryType | ""; size?: number; class?: string } = $props();
</script>

{#if type === ""}
  <Layers {size} class={className} aria-hidden="true" />
{:else if type === "idea"}
  <Lightbulb {size} class={className} aria-hidden="true" />
{:else}
  <MarkerGlyph {type} {size} class={className} />
{/if}
