<script lang="ts" module>
  export type Tool = "select" | "direct" | "pen" | "rotate" | "scale" | "marker" | "hand";
</script>

<script lang="ts">
  import { arrowNav } from "./keyboard";
  import { Hand, MapPin, MousePointer2, PenTool, RotateCw, Scaling, SquareDashedMousePointer } from "@lucide/svelte";

  let { tool, onChange }: { tool: Tool; onChange: (tool: Tool) => void } = $props();

  const tools = [
    { id: "select", label: "Select", key: "V", icon: MousePointer2 },
    { id: "direct", label: "Direct select", key: "A", icon: SquareDashedMousePointer },
    { id: "pen", label: "Pen", key: "P", icon: PenTool },
    { id: "rotate", label: "Rotate", key: "R", icon: RotateCw },
    { id: "scale", label: "Scale", key: "S", icon: Scaling },
    { id: "marker", label: "Marker", key: "M", icon: MapPin },
    { id: "hand", label: "Hand", key: "H", icon: Hand },
  ] as const;
</script>

<div class="toolbar" role="toolbar" aria-label="Map tools" use:arrowNav={{ selector: "button", orientation: "vertical" }}>
  {#each tools as item (item.id)}
    {@const Icon = item.icon}
    <button
      class:active={tool === item.id}
      aria-pressed={tool === item.id}
      aria-label={item.label}
      title="{item.label} ({item.key})"
      onclick={() => onChange(item.id)}
    >
      <Icon size={16} aria-hidden="true" />
    </button>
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
