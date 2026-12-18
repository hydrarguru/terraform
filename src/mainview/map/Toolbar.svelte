<script lang="ts" module>
  export type Tool = "select" | "direct" | "paint" | "pen" | "path" | "shape" | "rotate" | "scale" | "marker" | "furniture" | "hand";
</script>

<script lang="ts">
  import { arrowNav } from "../ui/keyboard";
  import type { LineKind } from "../../core/map/lines";
  import type { MarkerType } from "../../core/map/markerTypes";
  import type { FurnitureType } from "../../core/map/interior";
  import type { PrimitiveKind } from "../../core/map/primitives";
  import MarkerGlyph from "./MarkerGlyph.svelte";
  import { Armchair, Brush, BedDouble, Circle, Cylinder, Hand, Library, Package, RectangleHorizontal, MousePointer2, PenTool, RotateCw, Route, Scaling, Square, SquareDashedMousePointer, Triangle } from "@lucide/svelte";

  let {
    tool,
    onChange,
    markerType,
    pathKind,
    primitiveKind,
    furnitureType,
    interior = false,
  }: {
    tool: Tool;
    onChange: (tool: Tool) => void;
    markerType: MarkerType;
    pathKind: LineKind;
    primitiveKind: PrimitiveKind;
    furnitureType: FurnitureType;
    interior?: boolean;
  } = $props();

  const PRIMITIVE_ICONS = { circle: Circle, triangle: Triangle, square: Square };

  const FURNITURE_ICONS = { table: RectangleHorizontal, chair: Armchair, bed: BedDouble, chest: Package, shelf: Library, barrel: Cylinder };

  const allTools = [
    { id: "select", label: "Select", key: "V", icon: MousePointer2 },
    { id: "direct", label: "Direct select", key: "A", icon: SquareDashedMousePointer },
    { id: "pen", label: "Pen", key: "P", icon: PenTool },
    { id: "paint", label: "Free Paint", key: "B", icon: Brush },
    { id: "path", label: "Path", key: "L", icon: Route },
    { id: "shape", label: "Shape", key: "U", icon: null },
    { id: "rotate", label: "Rotate", key: "R", icon: RotateCw },
    { id: "scale", label: "Scale", key: "S", icon: Scaling },
    { id: "marker", label: "Marker", key: "M", icon: null },
    { id: "furniture", label: "Furniture", key: "F", icon: null },
    { id: "hand", label: "Hand", key: "H", icon: Hand },
  ] as const;
  const tools = $derived(allTools.filter((item) => interior ? item.id !== "path" : item.id !== "furniture"));

  const label = (type: string) => type[0]!.toUpperCase() + type.slice(1);

  function describe(item: (typeof allTools)[number]) {
    const choice =
      item.id === "path" ? pathKind : item.id === "marker" ? markerType : item.id === "shape" ? primitiveKind : item.id === "furniture" ? furnitureType : null;
    if (choice === null) return { name: item.label, title: `${item.label} (${item.key})` };
    const name = `${item.label}: ${label(choice)}`;
    return { name, title: `${name} (${item.key}, again to cycle)` };
  }
</script>

<div class="toolbar" role="toolbar" aria-label="Map tools" use:arrowNav={{ selector: "button.tool", orientation: "vertical" }}>
  {#each tools as item (item.id)}
    {@const Icon = item.id === "shape" ? PRIMITIVE_ICONS[primitiveKind] : item.id === "furniture" ? FURNITURE_ICONS[furnitureType] : item.icon}
    <div class="slot">
      <button
        class="tool"
        class:active={tool === item.id}
        aria-pressed={tool === item.id}
        aria-label={describe(item).name}
        title={describe(item).title}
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
