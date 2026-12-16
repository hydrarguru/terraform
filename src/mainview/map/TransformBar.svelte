<script lang="ts">
  let {
    mode,
    snap = $bindable(),
    onRotate,
    onScale,
  }: { mode: "rotate" | "scale"; snap: boolean; onRotate: (degrees: number) => void; onScale: (factor: number) => void } = $props();

  const ROTATE_STEPS = [-180, -135, -90, -45, 45, 90, 135, 180];
  const SCALE_STEPS = [0.5, 2];
  function applyFactor(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const factor = Number(input.value);
    input.value = "1";
    if (Number.isFinite(factor) && factor > 0 && factor !== 1) onScale(factor);
  }
</script>

<div class="transform-bar" role="group" aria-label="Transform">
  {#if mode === "rotate"}
  <span class="group" role="group" aria-label="Rotate">
    Rotate
    {#each ROTATE_STEPS as step (step)}
      <button title="Rotate {step}°" onclick={() => onRotate(step)}>{step > 0 ? "+" : "−"}{Math.abs(step)}°</button>
    {/each}
    <label class="snap" title="Snap dragged rotation to 15° steps (or hold Shift)">
      <input type="checkbox" bind:checked={snap} />
      Snap
    </label>
  </span>
  {:else}
  <span class="group" role="group" aria-label="Scale">
    Scale
    {#each SCALE_STEPS as step (step)}
      <button title="Scale ×{step}" onclick={() => onScale(step)}>×{step}</button>
    {/each}
    <input type="number" min="0.01" step="0.1" value="1" aria-label="Scale by factor" title="Scale by any factor" onchange={applyFactor} />
    <span title="Hold Shift while dragging to stretch the nearest side">Shift-drag stretches a side</span>
  </span>
  {/if}
</div>

<style>
  .transform-bar {
    position: absolute;
    top: var(--space-sm);
    left: 0;
    right: 0;
    width: fit-content;
    margin-inline: auto;
    display: flex;
    align-items: center;
    gap: var(--space-md);
    padding: var(--space-2xs) var(--space-md);
    border: var(--rule-hair) solid var(--color-rule);
    border-radius: 999px;
    background: var(--color-paper);
    font-size: var(--text-sm);
    color: var(--color-muted);
  }

  .group {
    display: flex;
    align-items: center;
    gap: var(--space-2xs);
  }

  .snap {
    display: flex;
    align-items: center;
    gap: var(--space-2xs);
  }

  .group button {
    padding: 2px 6px;
  }

  input[type="number"] {
    width: 4rem;
  }
</style>
