<script lang="ts">
  import { ArrowLeft, DoorOpen } from "@lucide/svelte";
  import type { ComponentProps } from "svelte";
  import { renameShapes, replaceWithInterior, setLayerFlag } from "../../core/map/ops";
  import { generateInterior } from "../../core/map/interior";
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

  function generate(host: MapHost, params: Omit<Parameters<typeof generateInterior>[0], "origin">) {
    const interior = generateInterior({ ...params, origin: host.center() });
    host.commit(replaceWithInterior(host.doc, interior));
    host.select(interior.floors.map((shape) => shape.id));
  }
</script>

<MapCanvas {...canvasProps} bind:this={canvas} hostDialogOpen={generating} interior onGenerateInterior={() => (generating = true)}>
  {#snippet barStart(host)}
    <button onclick={onBackToWorld}><ArrowLeft class="button-icon" size={16} aria-hidden="true" />Back to world map</button>
    {#if !host.view3d}
      <button onclick={() => (generating = true)}><DoorOpen class="button-icon" size={16} aria-hidden="true" />Generate interior</button>
    {/if}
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
