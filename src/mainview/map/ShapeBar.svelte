<script lang="ts">
  import { PRIMITIVE_KINDS, type PrimitiveKind } from "../../core/map/primitives";
  import { arrowNav } from "../ui/keyboard";
  import { Circle, Square, Triangle } from "@lucide/svelte";

  let { kind, onChange }: { kind: PrimitiveKind; onChange: (kind: PrimitiveKind) => void } = $props();

  const ICONS = { circle: Circle, triangle: Triangle, square: Square };
  const label = (value: PrimitiveKind) => value[0]!.toUpperCase() + value.slice(1);
</script>

<div class="shape-bar" role="toolbar" aria-label="Shapes" use:arrowNav={{ selector: "button", orientation: "horizontal" }}>
  {#each PRIMITIVE_KINDS as value (value)}
    {@const Icon = ICONS[value]}
    <button class:active={kind === value} aria-pressed={kind === value} aria-label={label(value)} title={label(value)} onclick={() => onChange(value)}>
      <Icon size={16} aria-hidden="true" />
    </button>
  {/each}
</div>

<style>
  .shape-bar {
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
