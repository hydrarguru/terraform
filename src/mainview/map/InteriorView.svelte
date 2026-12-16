<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { renameShapes, replaceWithInterior, setLayerFlag } from "../../core/map/ops";
  import { type InteriorKind, type InteriorSize, generateInterior } from "../../core/map/interior";
  import InteriorDialog from "../dialogs/InteriorDialog.svelte";
  import InteriorLayersPanel from "./InteriorLayersPanel.svelte";
  import MapCanvas, { type MapHost } from "./MapCanvas.svelte";

  let {
    onBackToWorld,
    ...canvasProps
  }: { onBackToWorld: () => void } & Omit<
    ComponentProps<typeof MapCanvas>,
    "barStart" | "layersPane" | "hostDialogOpen" | "interior"
  > = $props();

  let canvas = $state<{ flush(): Promise<void> }>();
  let generating = $state(false);

  export const flush = () => canvas?.flush() ?? Promise.resolve();

  function generate(host: MapHost, params: { kind: InteriorKind; size: InteriorSize; seed: number }) {
    const interior = generateInterior({ ...params, origin: host.center() });
    host.commit(replaceWithInterior(host.doc, interior));
    host.select(interior.floors.map((shape) => shape.id));
  }
</script>

<MapCanvas {...canvasProps} bind:this={canvas} hostDialogOpen={generating} interior>
  {#snippet barStart(host)}
    <button onclick={onBackToWorld}>Back to world map</button>
    <button onclick={() => (generating = true)}>Generate interior</button>
    {#if generating}
      <InteriorDialog onGenerate={(params) => generate(host, params)} onClose={() => (generating = false)} />
    {/if}
  {/snippet}
  {#snippet layersPane(host)}
    <InteriorLayersPanel
      doc={host.doc}
      activeLayerId={host.activeLayerId}
      onSelect={host.setActiveLayer}
      onToggle={(id, flag, value) => host.commit(setLayerFlag(host.doc, id, flag, value))}
      selectedIds={host.selectedIds}
      onPick={host.pick}
      onRenameShapes={(ids, name) => host.commit(renameShapes(host.doc, ids, name))}
    />
  {/snippet}
</MapCanvas>
