<script lang="ts">
  import { ArrowLeft, DoorOpen } from "@lucide/svelte";
  import type { ComponentProps } from "svelte";
  import { addInterior, findShape, renameLayer, renameShapes, replaceWithInterior, setLayerFlag } from "../../core/map/ops";
  import { generateInterior } from "../../core/map/interior";
  import InteriorDialog from "../dialogs/InteriorDialog.svelte";
  import ConnectionsPanel from "./ConnectionsPanel.svelte";
  import InteriorLayersPanel from "./InteriorLayersPanel.svelte";
  import MapCanvas, { type MapHost } from "./MapCanvas.svelte";

  let {
    onBackToWorld,
    ...canvasProps
  }: { onBackToWorld: () => void } & Omit<
    ComponentProps<typeof MapCanvas>,
    "connectionSource" | "onGenerateInterior" | "barStart" | "layersPane" | "hostDialogOpen" | "interior"
  > = $props();

  let canvas = $state<{ flush(): Promise<void> }>();
  let source = $state<string | null>(null);
  let append = $state(false);
  let origin = $state<ReturnType<MapHost["center"]> | null>(null);

  export const flush = () => canvas?.flush() ?? Promise.resolve();

  function generate(host: MapHost, params: Omit<Parameters<typeof generateInterior>[0], "origin">) {
    if (!origin) return;
    const interior = generateInterior({ ...params, origin });
    const next = append && host.doc.layers.some(layer => layer.shapes.length || layer.markers?.length) ? addInterior(host.doc, interior) : replaceWithInterior(host.doc, interior);
    host.commit(next);
    host.setActiveLayer(findShape(next, interior.floors[0]!.id)!.layer.id);
    host.select(interior.floors.map((shape) => shape.id));
  }
</script>

<MapCanvas {...canvasProps} bind:this={canvas} hostDialogOpen={!!origin} interior
  bind:connectionSource={source}
  onGenerateInterior={(point) => {
    append = true;
    origin = point;
  }}
>
  {#snippet barStart(host)}
    <button onclick={onBackToWorld}><ArrowLeft class="button-icon" size={16} aria-hidden="true" />Back to world map</button>
    {#if !host.view3d}
      {#if host.doc.layers.some(layer => layer.shapes.length)}
        <button title="Generate another interior at the center of the view" onclick={() => { append = true; origin = host.center(); }}>Add interior here</button>
      {/if}
      <button onclick={() => { append = false; origin = host.center(); }}><DoorOpen class="button-icon" size={16} aria-hidden="true" />{host.doc.layers.some(layer => layer.shapes.length) ? "Replace map" : "Generate interior"}</button>
    {/if}
    {#if origin}
      <InteriorDialog onGenerate={(params) => generate(host, params)} onClose={() => (origin = null)} />
    {/if}
  {/snippet}
  {#snippet layersPane(host)}
    {#if !host.view3d}
      <ConnectionsPanel
        bind:source
        doc={host.doc}
        selectedIds={host.selectedIds}
        onJump={host.jump}
      />
    {/if}
    <InteriorLayersPanel
      doc={host.doc}
      activeLayerId={host.activeLayerId}
      onSelect={host.setActiveLayer}
      onToggle={(id, flag, value) => host.commit(setLayerFlag(host.doc, id, flag, value))}
      selectedIds={host.selectedIds}
      onPick={host.pick}
      onRenameShapes={(ids, name) => host.commit(renameShapes(host.doc, ids, name))}
      onRename={(id, name) => host.commit(renameLayer(host.doc, id, name))}
      renamingShapeId={host.renamingShapeId}
      onRenameHandled={host.renameHandled}
    />
  {/snippet}
</MapCanvas>
