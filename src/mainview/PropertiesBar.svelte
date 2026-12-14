<script lang="ts">
  import type { Shape } from "../core/vector";

  export type StylePatch = Partial<Pick<Shape, "fill" | "stroke" | "strokeWidth">>;

  let {
    shape,
    onChange,
    onRotate,
    onScale,
  }: {
    shape: Shape;
    onChange: (patch: StylePatch) => void;
    onRotate: (degrees: number) => void;
    onScale: (factor: number) => void;
  } = $props();

  const ROTATE_STEPS = [-180, -135, -90, -45, 45, 90, 135, 180];
  const SCALE_STEPS = [0.5, 2];

  function applyFree(event: Event, apply: (value: number) => void, neutral: number) {
    const input = event.currentTarget as HTMLInputElement;
    const value = Number(input.value);
    input.value = String(neutral);
    if (Number.isFinite(value) && value !== neutral) apply(value);
  }

  const readColor = (event: Event) => (event.currentTarget as HTMLInputElement).value;
  const readNumber = (event: Event) => Math.max(0, Number((event.currentTarget as HTMLInputElement).value) || 0);
</script>

<div class="properties" role="group" aria-label="Shape style">
  <label>
    Fill
    <input type="color" value={shape.fill ?? "#000000"} disabled={shape.fill === null} onchange={(e) => onChange({ fill: readColor(e) })} />
  </label>
  <label class="check">
    <input type="checkbox" checked={shape.fill === null} onchange={(e) => onChange({ fill: e.currentTarget.checked ? null : "#6a9a55" })} />
    None
  </label>
  <label>
    Stroke
    <input type="color" value={shape.stroke ?? "#000000"} disabled={shape.stroke === null} onchange={(e) => onChange({ stroke: readColor(e) })} />
  </label>
  <label class="check">
    <input type="checkbox" checked={shape.stroke === null} onchange={(e) => onChange({ stroke: e.currentTarget.checked ? null : "#2d4a28" })} />
    None
  </label>
  <label>
    Width
    <input type="number" min="0" step="0.5" value={shape.strokeWidth} onchange={(e) => onChange({ strokeWidth: readNumber(e) })} />
  </label>
  <span class="divider" aria-hidden="true"></span>
  <span class="transform" role="group" aria-label="Rotate">
    Rotate
    <select
      aria-label="Rotate by a preset angle"
      title="Rotate by a preset angle (clockwise is positive)"
      onchange={(e) => {
        const degrees = Number(e.currentTarget.value);
        e.currentTarget.value = "0";
        if (degrees) onRotate(degrees);
      }}
    >
      <option value="0">Preset…</option>
      {#each ROTATE_STEPS as step (step)}
        <option value={step}>{step > 0 ? "+" : "−"}{Math.abs(step)}°</option>
      {/each}
    </select>
    <input
      type="number"
      step="1"
      value="0"
      aria-label="Rotate by degrees"
      title="Rotate by any angle in degrees (clockwise is positive)"
      onchange={(e) => applyFree(e, onRotate, 0)}
    />
  </span>
  <span class="transform" role="group" aria-label="Scale">
    Scale
    {#each SCALE_STEPS as step (step)}
      <button title="Scale ×{step}" onclick={() => onScale(step)}>×{step}</button>
    {/each}
    <input
      type="number"
      min="0.01"
      step="0.1"
      value="1"
      aria-label="Scale by factor"
      title="Scale by any factor"
      onchange={(e) => applyFree(e, onScale, 1)}
    />
  </span>
</div>

<style>
  .properties {
    position: absolute;
    bottom: var(--space-sm);
    left: 50%;
    transform: translateX(-50%);
    display: flex;
    align-items: center;
    gap: var(--space-sm);
    padding: var(--space-2xs) var(--space-sm);
    border: var(--rule-hair) solid var(--color-rule);
    border-radius: var(--radius-card);
    background: var(--color-paper);
    box-shadow: var(--shadow-card);
    font-size: var(--text-sm);
    color: var(--color-muted);
  }

  label {
    display: flex;
    align-items: center;
    gap: var(--space-2xs);
  }

  .transform {
    display: flex;
    align-items: center;
    gap: var(--space-2xs);
  }

  .divider {
    align-self: stretch;
    border-left: var(--rule-hair) solid var(--color-rule);
  }

  .transform button {
    padding: 2px 6px;
  }

  input[type="number"] {
    width: 4rem;
  }
</style>
