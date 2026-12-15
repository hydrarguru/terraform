<script lang="ts" module>
  export type Tool = "select" | "direct" | "pen" | "rotate" | "scale" | "marker" | "hand";
</script>

<script lang="ts">
  import { arrowNav } from "./keyboard";
  import { MARKER_TYPES, type MarkerType } from "../core/markerTypes";
  import { markerIconPaths } from "./markerIcons";
  import { Hand, MousePointer2, PenTool, RotateCw, Scaling, SquareDashedMousePointer } from "@lucide/svelte";

  let {
    tool,
    onChange,
    markerType,
    onMarkerType,
  }: {
    tool: Tool;
    onChange: (tool: Tool) => void;
    markerType: MarkerType;
    onMarkerType: (type: MarkerType) => void;
  } = $props();

  const tools = [
    { id: "select", label: "Select", key: "V", icon: MousePointer2 },
    { id: "direct", label: "Direct select", key: "A", icon: SquareDashedMousePointer },
    { id: "pen", label: "Pen", key: "P", icon: PenTool },
    { id: "rotate", label: "Rotate", key: "R", icon: RotateCw },
    { id: "scale", label: "Scale", key: "S", icon: Scaling },
    { id: "marker", label: "Marker", key: "M", icon: null },
    { id: "hand", label: "Hand", key: "H", icon: Hand },
  ] as const;

  const label = (type: MarkerType) => type[0]!.toUpperCase() + type.slice(1);
</script>

{#snippet markerGlyph(type: MarkerType)}
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    {#each markerIconPaths(type) as d}<path {d} />{/each}
  </svg>
{/snippet}

<div class="toolbar" role="toolbar" aria-label="Map tools" use:arrowNav={{ selector: "button.tool", orientation: "vertical" }}>
  {#each tools as item (item.id)}
    {@const Icon = item.icon}
    <div class="slot">
      <button
        class="tool"
        class:active={tool === item.id}
        aria-pressed={tool === item.id}
        aria-label={item.id === "marker" ? `Marker: ${label(markerType)}` : item.label}
        title={item.id === "marker" ? `Marker: ${label(markerType)} (M, again to cycle)` : `${item.label} (${item.key})`}
        onclick={() => onChange(item.id)}
      >
        {#if Icon}<Icon size={16} aria-hidden="true" />{:else}{@render markerGlyph(markerType)}{/if}
      </button>
      {#if item.id === "marker"}
        <div class="strip" role="group" aria-label="Marker types">
          <div class="strip-row">
            {#each MARKER_TYPES as type (type)}
              <button
                class="type"
                class:active={tool === "marker" && markerType === type}
                aria-pressed={markerType === type}
                aria-label={label(type)}
                title={label(type)}
                onclick={() => {
                  onMarkerType(type);
                  onChange("marker");
                }}
              >
                {@render markerGlyph(type)}
              </button>
            {/each}
          </div>
        </div>
      {/if}
    </div>
  {/each}
</div>

<style>
  .toolbar {
    position: absolute;
    top: var(--space-sm);
    left: var(--space-sm);
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 4px;
    border: var(--rule-hair) solid var(--color-rule);
    border-radius: var(--radius-card);
    background: var(--color-paper);
  }

  .slot {
    position: relative;
  }

  button {
    width: 36px;
    padding: 0;
    border-color: transparent;
  }

  .strip {
    display: none;
    position: absolute;
    top: -4px;
    left: 100%;
    padding-left: var(--space-sm);
    z-index: 5;
  }

  .slot:hover .strip,
  .slot:focus-within .strip {
    display: block;
  }

  .strip-row {
    display: flex;
    gap: 4px;
    padding: 4px;
    border: var(--rule-hair) solid var(--color-rule);
    border-radius: var(--radius-card);
    background: var(--color-paper);
  }

  button.active {
    background: var(--color-accent-soft);
    color: var(--color-accent-soft-ink);
  }
</style>
