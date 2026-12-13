<script lang="ts" module>
  export type Tool = "pan" | "raise" | "lower" | "smooth";
</script>

<script lang="ts">
  import { untrack } from "svelte";
  import { X } from "@lucide/svelte";
  import type { ChunkCoord } from "../core/camera";
  import type { ChunkPayload } from "../core/chunk";
  import { PRESETS, type Preset } from "../core/terrain";
  import { needsRegenerateConfirm } from "./chunkTools";

  let {
    coord,
    chunk,
    defaultSeed,
    busy,
    tool = $bindable("pan"),
    radius = $bindable(6),
    canUndo,
    onUndo,
    error,
    onAdd,
    onRegenerate,
    onRemove,
    onClose,
  }: {
    coord: ChunkCoord;
    chunk: ChunkPayload | null;
    defaultSeed: number;
    busy: boolean;
    tool?: Tool;
    radius?: number;
    canUndo: boolean;
    onUndo: () => void;
    error: string | null;
    onAdd: (preset: Preset, seed: number) => void;
    onRegenerate: (preset: Preset, seed: number) => void;
    onRemove: () => void;
    onClose: () => void;
  } = $props();

  let preset = $state<Preset>(untrack(() => chunk?.preset) ?? "island");
  let seed = $state(untrack(() => chunk?.seed ?? defaultSeed));
  let confirming = $state<"regenerate" | "remove" | null>(null);

  const rerollSeed = () => (seed = Math.floor(Math.random() * 1_000_000));
  const needsConfirm = $derived(chunk !== null && needsRegenerateConfirm(chunk));

  function ask(action: "regenerate" | "remove") {
    if (needsConfirm) confirming = action;
    else if (action === "regenerate") onRegenerate(preset, seed);
    else onRemove();
  }

  function confirm() {
    const action = confirming;
    confirming = null;
    if (action === "regenerate") onRegenerate(preset, seed);
    if (action === "remove") onRemove();
  }
</script>

<aside class="map-panel" aria-label="Chunk {coord.x}, {coord.y}">
  <header>
    <strong>{chunk ? "Chunk" : "New chunk"} {coord.x}, {coord.y}</strong>
    <button class="quiet" onclick={onClose} aria-label="Close panel"><X size={16} aria-hidden="true" /></button>
  </header>
  <label>
    Shape
    <select bind:value={preset} disabled={busy}>
      {#each PRESETS as option (option)}
        <option value={option}>{option}</option>
      {/each}
    </select>
  </label>
  <label>
    Seed
    <span class="seed">
      <input type="number" bind:value={seed} disabled={busy} />
      <button onclick={rerollSeed} disabled={busy}>Re-roll</button>
    </span>
  </label>
  {#if confirming}
    <p class="hint">
      {confirming === "regenerate" ? "Replace your painting?" : "Remove painted chunk?"}
    </p>
    <div class="actions">
      <button class="danger" onclick={confirm}>{confirming === "regenerate" ? "Replace" : "Remove"}</button>
      <button class="quiet" onclick={() => (confirming = null)}>Cancel</button>
    </div>
  {:else if chunk}
    <div class="actions">
      <button class="primary" onclick={() => ask("regenerate")} disabled={busy}>Regenerate</button>
      <button class="quiet" onclick={() => ask("remove")} disabled={busy}>Remove</button>
    </div>
  {:else}
    <div class="actions">
      <button class="primary" onclick={() => onAdd(preset, seed)} disabled={busy}>Add chunk</button>
    </div>
  {/if}
  {#if chunk}
    <fieldset class="tools">
      <legend>Brush</legend>
      {#each ["pan", "raise", "lower", "smooth"] as const as option (option)}
        <button class:primary={tool === option} onclick={() => (tool = option)} disabled={busy}>
          {option}
        </button>
      {/each}
    </fieldset>
    <label>
      Brush size {radius}
      <input type="range" min="1" max="20" bind:value={radius} />
    </label>
    <button onclick={onUndo} disabled={!canUndo}>Undo stroke</button>
  {/if}
  {#if error}<p class="error">{error}</p>{/if}
</aside>

<style>
  .map-panel {
    position: absolute;
    right: var(--space-md);
    bottom: var(--space-md);
    display: flex;
    flex-direction: column;
    gap: var(--space-sm);
    width: 260px;
    padding: var(--space-md);
    border: var(--rule-hair) solid var(--color-rule);
    border-radius: var(--radius-card);
    background: var(--color-paper);
    box-shadow: var(--shadow-card);
  }

  header,
  .actions,
  .seed {
    display: flex;
    align-items: center;
    gap: var(--space-xs);
  }

  header {
    justify-content: space-between;
  }

  label {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: var(--text-sm);
    color: var(--color-muted);
  }

  .seed input {
    flex: 1;
    min-width: 0;
  }

  .hint {
    margin: 0;
  }

  .tools {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-xs);
    margin: 0;
    padding: 0;
    border: 0;
  }

  .tools legend {
    padding: 0;
    margin-bottom: 4px;
    font-size: var(--text-sm);
    color: var(--color-muted);
  }
</style>
