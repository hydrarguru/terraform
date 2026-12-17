<script lang="ts">
  import { onMount } from "svelte";
  import type { MapDocument } from "../../core/map/vector";
  import type { createScene3d } from "./scene3d";

  let { doc, interior, onExit }: { doc: MapDocument; interior: boolean; onExit: () => void } = $props();

  let container: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let scene = $state.raw<ReturnType<typeof createScene3d>>();
  let failure = $state<string>();

  function fail(message: string) {
    failure = message;
    scene?.dispose();
    scene = undefined;
  }

  $effect(() => {
    if (!scene) return;
    try {
      if (interior) scene.showInterior(doc);
      else scene.showWorld(doc);
    } catch (error) {
      console.error("Could not display the 3D map", error);
      fail("The 3D view could not display this map.");
    }
  });

  onMount(() => {
    let active = true;
    const resize = () => scene?.resize(Math.max(container.clientWidth, 1), Math.max(container.clientHeight, 1));
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    canvas.addEventListener("webglcontextlost", onContextLost);

    void import("./scene3d").then(({ createScene3d }) => {
      if (!active) return;
      const context = canvas.getContext("webgl2", { antialias: true });
      if (!context) {
        fail("WebGL 2 is unavailable. You can continue in 2D.");
        return;
      }
      scene = createScene3d(canvas, context);
      resize();
    }).catch((error) => {
      if (!active) return;
      console.error("Could not start the 3D view", error);
      fail("The 3D view could not start.");
    });

    return () => {
      active = false;
      observer.disconnect();
      canvas.removeEventListener("webglcontextlost", onContextLost);
      scene?.dispose();
    };
  });

  function onContextLost() {
    if (scene) fail("The 3D view lost its graphics context.");
  }
</script>

<div class="scene" bind:this={container}>
  <canvas bind:this={canvas} aria-label="3D map" class:visible={scene}></canvas>
  {#if failure}
    <div class="notice">
      <p role="alert">{failure}</p>
      <button onclick={onExit}>Return to 2D</button>
    </div>
  {:else if !scene}
    <p class="notice" role="status">Loading 3D view…</p>
  {/if}
</div>

<style>
  .scene,
  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  .scene {
    display: grid;
    place-items: center;
    background: var(--color-paper-2);
  }

  canvas {
    visibility: hidden;
    touch-action: none;
    cursor: grab;
  }

  canvas.visible {
    visibility: visible;
  }

  canvas:active {
    cursor: grabbing;
  }

  .notice {
    text-align: center;
  }
</style>
