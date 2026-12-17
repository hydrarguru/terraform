<script lang="ts">
  import { LINE_KINDS, type LineKind, isLineKind } from "../../core/map/lines";
  import type { Shape } from "../../core/map/vector";

  export type StylePatch = Partial<Pick<Shape, "fill" | "stroke" | "strokeWidth">>;

  let {
    shape,
    onChange,
    onLineChange,
    lineChangeDisabled = false,
  }: {
    shape: Shape;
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
    <label>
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
    <label>
      Fill
      <input type="color" value={shape.fill ?? "#000000"} disabled={shape.fill === null} onchange={(e) => onChange({ fill: readColor(e) })} />
    </label>
    <label class="check">
      <input type="checkbox" checked={shape.fill === null} onchange={(e) => onChange({ fill: e.currentTarget.checked ? null : "#6a9a55" })} />
      None
    </label>
  {/if}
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
</div>

<style>
  .properties {
    position: absolute;
    bottom: var(--space-sm);
    left: 0;
    right: 0;
    width: fit-content;
    margin-inline: auto;
    display: flex;
    align-items: center;
    gap: var(--space-sm);
    padding: var(--space-2xs) var(--space-sm);
    border: var(--rule-hair) solid var(--color-rule);
    border-radius: var(--radius-card);
    background: var(--color-paper);
    font-size: var(--text-sm);
    color: var(--color-muted);
  }

  label {
    display: flex;
    align-items: center;
    gap: var(--space-2xs);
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
  }
</style>
