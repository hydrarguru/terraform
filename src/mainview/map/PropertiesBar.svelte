<script lang="ts">
  import { LINE_KINDS, type LineKind, isLineKind } from "../../core/map/lines";
  import type { Shape } from "../../core/map/vector";

  export type StylePatch = Partial<Pick<Shape, "fill" | "stroke" | "strokeWidth">>;

  let {
    shape, materialScale, mixedScale, onMaterialChange,
    onChange,
    onLineChange,
    lineChangeDisabled = false,
  }: {
    shape: Shape;
    materialScale?: number;
    mixedScale: boolean;
    onMaterialChange: (percent: number | null) => void;
    onChange: (patch: StylePatch) => void;
    onLineChange?: (kind: LineKind | undefined) => void;
    lineChangeDisabled?: boolean;
  } = $props();

  const kindLabel = $props.id();
  const readColor = (event: Event) => (event.currentTarget as HTMLInputElement).value;
  const readNumber = (event: Event) => Math.max(0, Number((event.currentTarget as HTMLInputElement).value) || 0);
</script>

<div class="properties" role="group" aria-label="Shape style">
  {#if onLineChange}
    <label class="section">
      <span id={kindLabel}>Kind</span>
      <select
        aria-labelledby={kindLabel}
        disabled={lineChangeDisabled}
        value={shape.line ?? ""}
        onchange={(event) => {
          const value = event.currentTarget.value;
          onLineChange?.(isLineKind(value) ? value : undefined);
        }}
      >
        <option value="">Plain stroke</option>
        {#each LINE_KINDS as kind (kind)}
          <option value={kind}>{kind[0]!.toUpperCase() + kind.slice(1)}</option>
        {/each}
      </select>
    </label>
  {/if}
  {#if !shape.line}
    <div class="section" role="group" aria-label="Fill">
      <label>
        Fill
        <input type="color" value={shape.fill ?? "#000000"} disabled={shape.fill === null} onchange={(e) => onChange({ fill: readColor(e) })} />
      </label>
      <label class="check">
        <input type="checkbox" aria-label="No fill" checked={shape.fill === null} onchange={(e) => onChange({ fill: e.currentTarget.checked ? null : "#6a9a55" })} />
        None
      </label>
    </div>
  {/if}
  {#if materialScale !== undefined}
    <div class="section" role="group" aria-label="Material">
      <label>Scale
        <input type="number" aria-label="Material scale percent" min="1" max="1000" step="1"
          placeholder="Mixed" value={mixedScale ? "" : materialScale}
          onchange={({currentTarget: input}) => {
            if (input.value && input.validity.valid) onMaterialChange(input.valueAsNumber);
            else input.value = mixedScale ? "" : String(materialScale);
          }} />%
      </label>
      <button type="button" onclick={() => onMaterialChange(null)}>Remove material</button>
    </div>
  {/if}
  <div class="section" role="group" aria-label="Stroke">
    <label>
      Stroke
      <input type="color" value={shape.stroke ?? "#000000"} disabled={shape.stroke === null} onchange={(e) => onChange({ stroke: readColor(e) })} />
    </label>
    <label class="check">
      <input type="checkbox" aria-label="No stroke" checked={shape.stroke === null} onchange={(e) => onChange({ stroke: e.currentTarget.checked ? null : "#2d4a28" })} />
      None
    </label>
  </div>
  <label class="section">
    Width
    <input type="number" min="0" step="0.5" value={shape.strokeWidth} onchange={(e) => onChange({ strokeWidth: readNumber(e) })} />
  </label>
</div>

<style>
  .properties {
    position: absolute;
    bottom: var(--space-sm);
    left: var(--space-sm);
    right: var(--space-sm);
    width: fit-content;
    max-width: calc(100% - 2 * var(--space-sm));
    margin-inline: auto;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--space-2xs) 0;
    padding: var(--space-2xs);
    border: var(--rule-hair) solid var(--color-rule);
    border-radius: var(--radius-pill);
    background: var(--color-paper);
    font-size: var(--text-sm);
    color: var(--color-muted);
  }

  .section {
    display: flex;
    align-items: center;
    gap: var(--space-xs);
    padding-inline: var(--space-sm);
    min-height: 36px;
  }

  .section + .section {
    border-left: var(--rule-hair) solid var(--color-rule);
  }

  label {
    display: flex;
    align-items: center;
    gap: var(--space-2xs);
  }

  .check {
    font-size: var(--text-xs);
    cursor: pointer;
  }

  input[type="checkbox"] {
    width: 14px;
    height: 14px;
    min-height: 0;
    margin: 0;
    accent-color: var(--color-accent);
    cursor: pointer;
  }

  input[type="color"] {
    flex: none;
    width: 28px;
    height: 28px;
    min-height: 0;
    padding: 3px;
    border-color: var(--color-rule);
    border-radius: 50%;
    background: transparent;
    cursor: pointer;
  }

  input[type="color"]::-webkit-color-swatch-wrapper {
    padding: 0;
  }

  input[type="color"]::-webkit-color-swatch {
    border: none;
    border-radius: 50%;
  }

  input[type="color"]:disabled {
    opacity: 0.35;
    cursor: not-allowed;
  }

  select {
    font: inherit;
    color: var(--color-ink);
    background-color: var(--color-paper);
    border: var(--rule-hair) solid var(--color-rule);
    border-radius: var(--radius-pill);
    padding: var(--space-2xs) var(--space-xs);
  }

  input[type="number"] {
    width: 4rem;
    min-height: 32px;
    padding-inline: var(--space-xs);
    border-color: var(--color-rule);
    font-variant-numeric: tabular-nums;
  }
</style>
