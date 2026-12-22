<script lang="ts">
  import Furniture3D from "./Furniture3D.svelte";
  import { onMount } from "svelte";
  import type { MapDocument } from "../../core/map/vector";
  import type { createScene3d } from "./scene3d";

  let { doc, interior, gripping = $bindable(), onExit, onCommit, onSelect }: { gripping: boolean; onCommit: (doc: MapDocument) => void; onSelect: (ids: string[]) => void; doc: MapDocument; interior: boolean; onExit: () => void } = $props();

  let editor = $state.raw<ReturnType<typeof Furniture3D>>();

  export function cancelEdit() {
    return editor?.cancelEdit() ?? false;
  }

  let container: HTMLDivElement;
  let canvas = $state<HTMLCanvasElement>()!;
  let scene = $state.raw<ReturnType<typeof createScene3d>>();
  let failure = $state<string>();
  let freeMove = $state(false);
  const pressedKeys = new Set<string>();
  let movementFrame = 0;
  let previousFrameTime = 0;

  export function pick(event: PointerEvent, world: (x: number, y: number) => string | null) {
    if (document.elementFromPoint(event.clientX, event.clientY) !== canvas) return null;
    return scene?.pick(event.clientX, event.clientY, world) ?? null;
  }

  function fail(message: string) {
    failure = message;
    scene?.dispose();
    scene = undefined;
  }

  $effect(() => {
    if (!scene) return;
    const controller = new AbortController();
    function onError(error: unknown) {
      if (controller.signal.aborted) return;
      console.error("Could not display the 3D map", error);
      fail("The 3D view could not display this map.");
    }
    try {
      if (interior) void scene.showInterior(doc, controller.signal).catch(onError);
      else scene.showWorld(doc);
    } catch (error) {
      onError(error);
    }
    return () => controller.abort();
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
      stopMovement();
      observer.disconnect();
      canvas.removeEventListener("webglcontextlost", onContextLost);
      scene?.dispose();
    };
  });

  function onContextLost() {
    if (scene) fail("The 3D view lost its graphics context.");
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.metaKey || event.ctrlKey || event.altKey || /input|textarea|select/i.test((event.target as HTMLElement)?.tagName ?? "")) return;
    const key = event.key.toLowerCase();
    if (key === "v") {
      event.preventDefault();
      toggleFreeMove();
      return;
    }
    if (!freeMove) return;
    const directions: Record<string, [number, number]> = { w: [1, 0], s: [-1, 0], a: [0, -1], d: [0, 1] };
    const direction = directions[key];
    if (!direction) return;
    event.preventDefault();
    pressedKeys.add(key);
    if (!movementFrame) movementFrame = requestAnimationFrame(moveFrame);
  }

  function toggleFreeMove() {
    freeMove = !freeMove;
    if (freeMove) canvas.focus();
    else stopMovement();
  }

  function onKeyUp(event: KeyboardEvent) {
    pressedKeys.delete(event.key.toLowerCase());
    if (!pressedKeys.size) stopMovement();
  }

  function moveFrame(time: number) {
    movementFrame = 0;
    if (!freeMove || !pressedKeys.size || !scene) return;
    const elapsedSeconds = previousFrameTime ? Math.min((time - previousFrameTime) / 1000, 0.05) : 0;
    previousFrameTime = time;
    const forward = Number(pressedKeys.has("w")) - Number(pressedKeys.has("s"));
    const right = Number(pressedKeys.has("d")) - Number(pressedKeys.has("a"));
    scene.move(forward, right, elapsedSeconds);
    movementFrame = requestAnimationFrame(moveFrame);
  }

  function stopMovement() {
    pressedKeys.clear();
    previousFrameTime = 0;
    cancelAnimationFrame(movementFrame);
    movementFrame = 0;
  }

  function onWindowBlur() {
    stopMovement();
    gripping = false;
  }
</script>

<svelte:window
  onkeyup={onKeyUp}
  onblur={onWindowBlur}
  onpointerupcapture={() => (gripping = false)}
  onpointercancelcapture={() => (gripping = false)}
/>
<div class="scene" bind:this={container}>
  <canvas bind:this={canvas} tabindex="0" aria-label="3D map" class:visible={scene} onkeydown={onKeyDown} onpointerdowncapture={() => (gripping = true)}></canvas>
  {#if scene}
    {#if interior}
      <Furniture3D bind:this={editor} {scene} {doc} {canvas} {onCommit} {onSelect} {freeMove} />
    {/if}
    <div class="navigation" role="toolbar" aria-label="3D navigation">
      <button
        type="button"
        class:active={freeMove}
        aria-pressed={freeMove}
        onclick={toggleFreeMove}
      >
        Move (V)
      </button>
      <span>{freeMove ? "WASD to move · drag to look · scroll to zoom" : "Drag to orbit · scroll to zoom"}</span>
    </div>
  {/if}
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
    container-type: inline-size;
    place-items: center;
    background: var(--color-paper-2);
  }

  canvas {
    visibility: hidden;
    touch-action: none;
    cursor: grab;
    --cursor: var(--cursor-hand);
    outline: none;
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

  .navigation {
    position: absolute;
    top: var(--space-sm);
    left: 0;
    right: 0;
    width: fit-content;
    margin-inline: auto;
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 4px;
    border: var(--rule-hair) solid var(--color-rule);
    border-radius: 999px;
    background: var(--color-paper);
    color: var(--color-ink-2);
    box-shadow: var(--shadow-card);
    font-size: var(--text-sm);
    white-space: nowrap;
  }

  @container (max-width: 570px) {
    .navigation {
      left: auto;
      right: var(--space-sm);
    }

    .navigation span {
      display: none;
    }
  }

  .navigation button {
    min-height: 32px;
    border-color: transparent;
    border-radius: 999px;
    padding: 0 var(--space-md);
    background: transparent;
    color: var(--color-ink);
    cursor: pointer;
    font: inherit;
  }

  .navigation button.active {
    background: var(--color-accent-soft);
    color: var(--color-accent-soft-ink);
  }
</style>
