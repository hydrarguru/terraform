<script lang="ts">
  import { destinations, findShape, interiorEndpoint } from "../../core/map/ops";
  import { describe } from "./connectionMenu";
  import { ArrowUpRight } from "@lucide/svelte";
  import type { MapDocument } from "../../core/map/vector";

  let { source = $bindable(), doc, selectedIds, onJump }: {
    source: string | null;
    doc: MapDocument;
    selectedIds: string[];
    onJump: (id: string) => void;
  } = $props();

  const start = $derived(source && findShape(doc, source) ? source : null);
  const endpoint = $derived(interiorEndpoint(doc, selectedIds));
  const targets = $derived(endpoint ? destinations(doc, endpoint) : []);

  const duplicate = $derived(start && targets.includes(start));
  const destination = $derived(endpoint !== start ? endpoint : null);
</script>

<aside aria-label="Connections">
  <h3>Connections</h3>
  {#if start}
    <dl aria-live="polite">
      <dt>From</dt>
      <dd>{describe(doc, start).preview}</dd>
      <dt>To</dt>
      <dd class:muted={!destination}>{destination ? describe(doc, destination).preview : "Select another object"}</dd>
    </dl>
    <div class="actions">
      {#if duplicate}
        <span role="status">Already connected</span>
      {:else}
        <span>Right-click the destination and choose <strong>Connect</strong>.</span>
      {/if}
      <button class="quiet" onclick={() => (source = null)}>Cancel</button>
    </div>
  {:else if !targets.length}
    <p>Right-click an object and choose <strong>Start connection</strong>.</p>
  {/if}
  {#each targets as target (target)}
    {@const item = describe(doc, target)}
    <div class="row">
      <button
        class="jump"
        aria-label={`Go to ${item.name}, ${item.detail}`}
        title={item.visible ? `Go to ${item.name}` : "Show the layer to visit this object"}
        disabled={!item.visible}
        onclick={() => onJump(target)}
      >
        <span>{item.name}<small>{item.detail}</small></span>
        {#if item.visible}<ArrowUpRight size={16} aria-hidden="true" />{/if}
      </button>
    </div>
  {/each}
</aside>

<style>
  aside {
    pointer-events: auto;
    max-height: 40%;
    overflow-y: auto;
    padding: var(--space-xs);
    border: var(--rule-hair) solid var(--color-rule);
    border-radius: var(--radius-card);
    background: var(--color-paper);
    font-size: var(--text-sm);
    line-height: 1.4;
    overflow-wrap: anywhere;
  }

  h3, p, dd {
    margin: 0;
    font-size: inherit;
  }

  p, dt, small, .muted {
    color: var(--color-muted);
  }

  p {
    margin-top: var(--space-2xs);
  }

  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: var(--space-2xs) var(--space-sm);
    margin: var(--space-xs) 0;
  }

  .actions, .row {
    display: flex;
    align-items: center;
    gap: var(--space-2xs);
  }

  .actions > :first-child, .jump, .jump span {
    flex: 1;
    min-width: 0;
  }

  .row {
    border-top: var(--rule-hair) solid var(--color-rule);
    padding-top: var(--space-2xs);
    margin-top: var(--space-2xs);
  }

  .jump {
    border: none;
    padding: var(--space-2xs);
    border-radius: var(--space-xs);
    text-align: left;
    white-space: normal;
    line-height: inherit;
  }

  .jump:disabled {
    opacity: 1;
    color: var(--color-muted);
    background: transparent;
  }

  small {
    display: block;
    font-size: var(--text-xs);
  }
</style>
