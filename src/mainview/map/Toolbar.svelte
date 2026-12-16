<script lang="ts" module>
  export type Tool = "select" | "direct" | "pen" | "shape" | "rotate" | "scale" | "marker" | "hand";
</script>

<script lang="ts">
  import { arrowNav } from "../ui/keyboard";
  import type { MarkerType } from "../../core/map/markerTypes";
  import type { PrimitiveKind } from "../../core/map/primitives";
  import MarkerGlyph from "./MarkerGlyph.svelte";
  import { Circle, Hand, MousePointer2, PenTool, RotateCw, Scaling, Square, SquareDashedMousePointer, Triangle } from "@lucide/svelte";

  let {
    tool,
    onChange,
    markerType,
    primitiveKind,
  }: {
    tool: Tool;
    onChange: (tool: Tool) => void;
    markerType: MarkerType;
    primitiveKind: PrimitiveKind;
  } = $props();

  const PRIMITIVE_ICONS = { circle: Circle, triangle: Triangle, square: Square };

  const tools = [
    { id: "select", label: "Select", key: "V", icon: MousePointer2 },
    { id: "direct", label: "Direct select", key: "A", icon: SquareDashedMousePointer },
    { id: "pen", label: "Pen", key: "P", icon: PenTool },
    { id: "shape", label: "Shape", key: "U", icon: null },
    { id: "rotate", label: "Rotate", key: "R", icon: RotateCw },
    { id: "scale", label: "Scale", key: "S", icon: Scaling },
    { id: "marker", label: "Marker", key: "M", icon: null },
    { id: "hand", label: "Hand", key: "H", icon: Hand },
  ] as const;

  const label = (type: string) => type[0]!.toUpperCase() + type.slice(1);
</script>

<div class="toolbar" role="toolbar" aria-label="Map tools" use:arrowNav={{ selector: "button.tool", orientation: "vertical" }}>
  {#each tools as item (item.id)}
    {@const Icon = item.id === "shape" ? PRIMITIVE_ICONS[primitiveKind] : item.icon}
    <div class="slot">
      <button
        class="tool"
        class:active={tool === item.id}
        aria-pressed={tool === item.id}
        aria-label={item.id === "marker" ? `Marker: ${label(markerType)}` : item.id === "shape" ? `Shape: ${label(primitiveKind)}` : item.label}
        title={item.id === "marker"
          ? `Marker: ${label(markerType)} (M, again to cycle)`
          : item.id === "shape"
            ? `Shape: ${label(primitiveKind)} (U, again to cycle)`
            : `${item.label} (${item.key})`}
        onclick={() => onChange(item.id)}
      >
        {#if Icon}<Icon size={16} aria-hidden="true" />{:else}<MarkerGlyph type={markerType} />{/if}
      </button>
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

  button.active {
    background: var(--color-accent-soft);
    color: var(--color-accent-soft-ink);
  }
</style>
