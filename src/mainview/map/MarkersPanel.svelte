<script lang="ts">
  import { cubicOut } from "svelte/easing";
  import { fly } from "svelte/transition";
  import { Palette, Pencil, Trash2, Type } from "@lucide/svelte";
  import { DEFAULT_MARKER_TYPE } from "../../core/map/markerTypes";
  import type { MapDocument, Marker } from "../../core/map/vector";
  import EyeIcon from "../ui/EyeIcon.svelte";
  import MarkerGlyph from "./MarkerGlyph.svelte";

  let {
    doc,
    selectedId,
    showMarkers,
    onToggleMarkers,
    showMarkerLabels,
    onToggleLabels,
    onGoTo,
    onEdit,
    onColor,
    onRemove,
  }: {
    doc: MapDocument;
    selectedId: string | null;
    showMarkers: boolean;
    onToggleMarkers: () => void;
    showMarkerLabels: boolean;
    onToggleLabels: () => void;
    onEdit: (id: string) => void;
    onColor: (id: string, color: string) => void;
    onGoTo: (id: string) => void;
    onRemove: (id: string) => void;
  } = $props();

  const DEFAULT_MARKER_COLOR = "#2f7cf6";

  const markers = $derived(doc.layers.flatMap((layer) => layer.markers ?? []));

  const typeName = (marker: Marker) => {
    const type = marker.type ?? DEFAULT_MARKER_TYPE;
    return type[0]!.toUpperCase() + type.slice(1);
  };
  const nameOf = (marker: Marker) => marker.label ?? marker.entry ?? typeName(marker);
</script>

{#if markers.length > 0}
  <aside class="markers" aria-label="Markers" transition:fly={{ x: 24, duration: 200, easing: cubicOut }}>
    <header>
      <h3>Markers</h3>
      <span class="count">{markers.length}</span>
      <button
        class="labels"
        aria-pressed={showMarkerLabels}
        aria-label={showMarkerLabels ? "Hide marker labels" : "Show marker labels"}
        title={showMarkerLabels ? "Hide marker labels" : "Show marker labels"}
        onclick={onToggleLabels}
      >
        <span class="icon" class:off={!showMarkerLabels}>
          <Type size={14} aria-hidden="true" />
          <svg class="slash" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <path d="M3 3L21 21" pathLength="1" />
          </svg>
        </span>
      </button>
      <button
        class="labels"
        aria-pressed={showMarkers}
        aria-label={showMarkers ? "Hide markers" : "Show markers"}
        title={showMarkers ? "Hide markers" : "Show markers"}
        onclick={onToggleMarkers}
      >
        <EyeIcon open={showMarkers} />
      </button>
    </header>
    <ul>
      {#each markers as marker (marker.id)}
        <li class:picked={marker.id === selectedId} style:--marker-color={marker.color ?? DEFAULT_MARKER_COLOR}>
          <button class="go" title="Go to marker" onclick={() => onGoTo(marker.id)}>
            <MarkerGlyph type={marker.type ?? DEFAULT_MARKER_TYPE} size={14} />
            <span>{nameOf(marker)}</span>
          </button>
          <button class="edit" aria-label="Edit marker" title="Edit marker" onclick={() => onEdit(marker.id)}>
            <Pencil size={14} aria-hidden="true" />
          </button>
          <label class="color-button" title="Marker colour">
            <Palette size={14} aria-hidden="true" />
            <input
              type="color"
              aria-label="Marker colour"
              value={marker.color ?? DEFAULT_MARKER_COLOR}
              onchange={(e) => onColor(marker.id, e.currentTarget.value)}
            />
          </label>
          <button class="remove" aria-label="Delete marker" title="Delete marker" onclick={() => onRemove(marker.id)}>
            <Trash2 size={14} aria-hidden="true" />
          </button>
        </li>
      {/each}
    </ul>
  </aside>
{/if}

<style>
  .markers {
    max-height: 40%;
    min-height: 0;
    pointer-events: auto;
    display: flex;
    flex-direction: column;
    padding: var(--space-xs);
    border: var(--rule-hair) solid var(--color-rule);
    border-radius: var(--radius-card);
    background: var(--color-paper);
  }

  header {
    display: flex;
    align-items: center;
    gap: var(--space-2xs);
    padding: 0 4px var(--space-2xs);
  }

  h3 {
    margin: 0;
    font-size: var(--text-sm);
  }

  .color-button {
    position: relative;
    display: inline-flex;
    align-items: center;
    padding: 2px 4px;
    border-radius: 8px;
    cursor: pointer;
  }

  .color-button:hover {
    background: var(--color-paper-3);
  }

  .color-button input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    padding: 0;
    border: 0;
    opacity: 0;
    cursor: pointer;
  }

  .icon {
    position: relative;
    display: inline-flex;
  }

  .slash {
    position: absolute;
    inset: 0;
  }

  .slash path {
    stroke-dasharray: 1;
    stroke-dashoffset: 1;
    transition: stroke-dashoffset 200ms ease;
  }

  .off .slash path {
    stroke-dashoffset: 0;
  }

  .count {
    margin-right: auto;
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
    color: var(--color-muted);
  }

  ul {
    margin: 0;
    padding: 0;
    overflow-y: auto;
    scrollbar-width: none;
    list-style: none;
  }

  li {
    display: flex;
    align-items: center;
    gap: 2px;
    border-radius: 8px;
    background: color-mix(in srgb, var(--marker-color) 20%, transparent);
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  ul::-webkit-scrollbar {
    display: none;
  }

  .go {
    flex: 1;
    min-width: 0;
    justify-content: flex-start;
    gap: var(--space-2xs);
    font-size: var(--text-sm);
  }

  button {
    padding: 2px 4px;
    border-color: transparent;
  }

  .remove:hover {
    color: var(--color-error);
  }

  button span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  li:hover {
    background: color-mix(in srgb, var(--marker-color) 32%, transparent);
  }

  li.picked {
    background: color-mix(in srgb, var(--marker-color) 40%, transparent);
  }

  li.picked .go {
    font-weight: 700;
  }

  .go:hover,
  .remove:hover,
  .edit:hover,
  .color-button:hover {
    background: transparent;
  }
</style>
