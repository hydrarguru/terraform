<script lang="ts">
  import MaterialSphere from "./MaterialSphere.svelte";
  import { onMount, onDestroy } from "svelte";
  import type { SavedPatchMaterial } from "../../shared/patchMaterials";
  import { api } from "../state/api";

  let { onStart, onMove, onEnd, onPick, cursor }: {
    onPick?: (image: HTMLImageElement, title: string) => void;
    onStart: (image: HTMLImageElement) => void;
    onMove: (event: PointerEvent) => void;
    onEnd: (event?: PointerEvent) => void;
    cursor?: string;
  } = $props();
  onDestroy(() => { if (drag) onEnd(); });
  let materials = $state.raw<SavedPatchMaterial[]>([]);
  let failed = $state(false);

  onMount(() => {
    void api.listPatchMaterials({}).then(
      library => (materials = library),
      () => (failed = true),
    );
  });

  const images = new Map<string, HTMLImageElement>();
  let drag = $state<{ pointer: number; id: string; x: number; y: number } | null>(null);

  function startDrag(event: PointerEvent, id: string) {
    const image = images.get(id);
    if (event.button !== 0 || drag || !image) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    onStart(image);
    drag = { pointer: event.pointerId, id, x: event.clientX, y: event.clientY };
  }

  function moveDrag(event: PointerEvent) {
    if (drag?.pointer !== event.pointerId) return;
    drag.x = event.clientX;
    drag.y = event.clientY;
    onMove(event);
  }

  function endDrag(event: PointerEvent) {
    if (drag?.pointer !== event.pointerId) return;
    drag = null;
    onEnd(event.type === "pointerup" ? event : undefined);
  }

</script>

{#if materials.length || failed}
  <aside aria-label="Materials" class:custom-cursor={cursor !== undefined} style:cursor={cursor}>
    <h3>Materials <span>{materials.length}</span></h3>
    {#if failed}
      <p role="alert">Could not read the offline material library.</p>
    {:else}
      <ul>
        {#each materials as material (material.id)}
          {#if onPick}
            <li><button title={material.title} onclick={()=>{
              const image = images.get(material.id);
              if (image) onPick?.(image,material.title);
            }}>
              <MaterialSphere id={material.id} onReady={(image) => images.set(material.id, image)} />
              <span>{material.title}</span>
            </button></li>
          {:else}
          <li title={material.title}
            onpointerdown={(event) => startDrag(event, material.id)}
            onpointermove={moveDrag} onpointerup={endDrag} onlostpointercapture={endDrag}>
            <div class="sphere"
              class:dragging={drag?.id === material.id}
              style:left={drag?.x + "px"} style:top={drag?.y + "px"}><MaterialSphere id={material.id} onReady={(image) => images.set(material.id, image)} /></div>
            <div>{material.title}</div>
          </li>
          {/if}
        {/each}
      </ul>
    {/if}
  </aside>
{/if}

<style>
  button { display:grid; justify-items:center; width:100%; height:auto; padding:0; background:none; border:none; }
  button span { max-width:100%; overflow:hidden; text-overflow:ellipsis; }
  aside {
    pointer-events: auto;
    max-height: 30%;
    overflow: auto;
    padding: var(--space-xs);
    border: var(--rule-hair) solid var(--color-rule);
    border-radius: var(--radius-card);
    background: var(--color-paper);
    font-size: var(--text-sm);
  }
  h3, p, li { margin: 0; padding: 4px; font-size: inherit; }
  span, p { opacity: 0.7; font-size: var(--text-xs); }
  ul { display:grid; grid-template-columns: repeat(3,minmax(0,1fr)); list-style: none; padding: 0; margin: 0; }
   .sphere { width:52px; margin:auto; pointer-events:none; }
  .sphere.dragging { position:fixed; transform:translate(12px, 12px); opacity:0.5; z-index:10; }
  li div:not(.sphere) { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  li { text-align:center; min-height:72px; font-size:var(--text-xs); touch-action:none; cursor: grab; border-radius: 6px; overflow-wrap: anywhere; }
  .custom-cursor li, .custom-cursor button { cursor: inherit; }
  li:hover { background: var(--color-paper-3); }
</style>
