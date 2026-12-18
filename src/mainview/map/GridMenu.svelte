<script lang="ts">
  import { Check, ChevronDown, Grid3x3 } from "@lucide/svelte";
  import { GRID_SIZES, type GridSize } from "../state/preferences";
  import { arrowNav } from "../ui/keyboard";

  let {
    size,
    shown,
    onToggle,
    onSelect,
  }: {
    size: GridSize;
    shown: boolean;
    onToggle: () => void;
    onSelect: (size: GridSize) => void;
  } = $props();

  let open = $state(false);
  let group: HTMLDivElement;
  let trigger: HTMLButtonElement;

  function choose(next: GridSize) {
    onSelect(next);
    open = false;
    trigger.focus();
  }
</script>

<svelte:window
  onpointerdown={(event) => {
    if (!group.contains(event.target as Node)) open = false;
  }}
  onblur={() => (open = false)}
  onkeydowncapture={(event) => {
    if (event.key === "Escape" && open) {
      event.stopPropagation();
      open = false;
      trigger.focus();
    }
  }}
/>

<div
  class="grid-menu"
  role="group"
  aria-label="Grid controls"
  bind:this={group}
  onpointerenter={() => (open = true)}
  onpointerleave={() => (open = false)}
  onfocusout={(event) => {
    if (!group.contains(event.relatedTarget as Node)) open = false;
  }}
>
  <div class="grid-button">
    <button
      aria-pressed={shown && size !== "off"}
      disabled={size === "off"}
      onclick={onToggle}
      title={size === "off" ? "Choose a grid size" : shown ? "Hide grid" : "Show grid"}
    ><Grid3x3 class="button-icon" size={16} aria-hidden="true" />Grid</button>
    <button
      class="grid-trigger"
      aria-label="Grid size"
      aria-expanded={open}
      aria-controls="grid-sizes"
      bind:this={trigger}
      onclick={() => (open = true)}
    ><ChevronDown size={14} aria-hidden="true" /></button>
  </div>
  {#if open}
    <div class="grid-options" id="grid-sizes" role="group" aria-label="Grid size" use:arrowNav={{ selector: "button", orientation: "vertical", wrap: true }}>
      {#each GRID_SIZES as option (option)}
        <button aria-pressed={size === option} onclick={() => choose(option)}>
          {option === "off" ? "Off" : option}
          {#if size === option}<Check size={14} aria-hidden="true" />{/if}
        </button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .grid-menu {
    position: relative;
  }

  .grid-button {
    display: flex;
  }

  .grid-button > button:first-child {
    border-top-right-radius: 0;
    border-bottom-right-radius: 0;
  }

  .grid-trigger {
    padding: 0 var(--space-xs);
    border-left: none;
    border-top-left-radius: 0;
    border-bottom-left-radius: 0;
  }

  .grid-options {
    position: absolute;
    top: 100%;
    right: 0;
    display: grid;
    min-width: 100%;
    padding: var(--space-2xs);
    border: var(--rule-hair) solid var(--color-rule);
    border-radius: var(--radius-card);
    background: var(--color-paper);
    box-shadow: var(--shadow-card);
    z-index: 4;
  }

  .grid-options > button {
    justify-content: space-between;
    min-height: 32px;
    padding: 0 var(--space-sm);
    border-color: transparent;
  }
</style>
