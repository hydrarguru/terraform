<script lang="ts">
  import { FURNITURE_TYPES, type FurnitureType } from "../../core/map/interior";
  import { arrowNav } from "../ui/keyboard";
  import { Armchair, BedDouble, Cylinder, Library, Package, RectangleHorizontal } from "@lucide/svelte";

  let { type, onChange, vertical = false }: { type: FurnitureType | null; vertical?: boolean; onChange: (type: FurnitureType) => void } = $props();

  const ICONS = { table: RectangleHorizontal, chair: Armchair, bed: BedDouble, chest: Package, shelf: Library, barrel: Cylinder };
  const label = (value: FurnitureType) => value[0]!.toUpperCase() + value.slice(1);
</script>

<div class="furniture-bar" class:vertical role="toolbar" aria-label="Furniture" aria-orientation={vertical ? "vertical" : "horizontal"} use:arrowNav={{ selector: "button", orientation: vertical ? "vertical" : "horizontal" }}>
  {#each FURNITURE_TYPES as value (value)}
    {@const Icon = ICONS[value]}
    <button class:active={type === value} aria-pressed={type === value} aria-label={label(value)} title={label(value)} onclick={() => onChange(value)}>
      <Icon size={16} aria-hidden="true" />
    </button>
  {/each}
</div>

<style>
  .furniture-bar {
    position: absolute;
    top: var(--space-sm);
    left: 0;
    right: 0;
    width: fit-content;
    margin-inline: auto;
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 4px;
    border: var(--rule-hair) solid var(--color-rule);
    border-radius: 999px;
    background: var(--color-paper);
  }

  .furniture-bar.vertical {
    position: static;
    flex-direction: column;
    border: 0;
    padding: 0;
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
