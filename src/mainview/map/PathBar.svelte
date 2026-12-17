<script lang="ts">
  import { LINE_KINDS, LINE_PRESETS, type LineKind } from "../../core/map/lines";
  import { arrowNav } from "../ui/keyboard";

  let { kind, onChange }: { kind: LineKind; onChange: (kind: LineKind) => void } = $props();
</script>

<div class="path-bar" role="toolbar" aria-label="Path kinds" use:arrowNav={{ selector: "button", orientation: "horizontal" }}>
  {#each LINE_KINDS as value (value)}
    {@const preset = LINE_PRESETS[value]}
    <button class:active={kind === value} aria-pressed={kind === value} onclick={() => onChange(value)}>
      <span class="swatch" class:dashed={preset.dash !== null} style:--swatch={preset.stroke} aria-hidden="true"></span>
      {value}
    </button>
  {/each}
</div>

<style>
  .path-bar {
    position: absolute;
    top: var(--space-sm);
    left: 0;
    right: 0;
    width: fit-content;
    margin-inline: auto;
    display: flex;
    gap: 4px;
    padding: 4px;
    border: var(--rule-hair) solid var(--color-rule);
    border-radius: 999px;
    background: var(--color-paper);
  }

  @media (max-width: 1150px) {
    .path-bar {
      left: 60px;
      right: 280px;
      max-width: calc(100% - 340px);
      flex-wrap: wrap;
      justify-content: center;
      border-radius: var(--radius-card);
    }
  }

  button {
    display: flex;
    align-items: center;
    gap: var(--space-2xs);
    border-color: transparent;
    border-radius: 999px;
    text-transform: capitalize;
  }

  button.active {
    background: var(--color-accent-soft);
    color: var(--color-accent-soft-ink);
  }

  .swatch {
    width: 14px;
    border-top: 2px solid var(--swatch);
  }

  .dashed {
    border-top-style: dashed;
  }
</style>
