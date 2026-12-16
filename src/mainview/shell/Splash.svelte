<script lang="ts">
  import { onMount } from "svelte";
  import { LAND_FILL, WATER_FILL } from "../../core/map/generate";
  import { type Vec, isLand, shade, toScreen } from "./globe";

  let {
    progress,
    message,
    ready,
    onDone,
  }: { progress: number; message: string; ready: boolean; onDone: () => void } = $props();

  const MIN_DURATION_MS = 1800;
  const FADE_MS = 400;
  const SIZE = 220;
  const MARGIN = 2;
  const RADIUS = SIZE / 2 - MARGIN;
  const SPIN_PER_MS = 0.0025;
  const DOTS = 2600;
  const DOT_SIZE = 2.2;
  const RIM_DARKEN = 0.4;

  let canvas: HTMLCanvasElement;
  let fading = $state(false);

  const fibonacciSphere = (count: number): Vec[] =>
    Array.from({ length: count }, (_, i) => {
      const y = 1 - (2 * (i + 0.5)) / count;
      const ring = Math.sqrt(1 - y * y);
      const theta = i * Math.PI * (3 - Math.sqrt(5));
      return { x: Math.cos(theta) * ring, y, z: Math.sin(theta) * ring };
    });

  const land = fibonacciSphere(DOTS).filter(isLand);

  function drawOcean(ctx: CanvasRenderingContext2D) {
    const light = ctx.createRadialGradient(RADIUS * 0.6, RADIUS * 0.5, 0, RADIUS, RADIUS, RADIUS);
    light.addColorStop(0, shade(WATER_FILL, 0.25));
    light.addColorStop(0.5, WATER_FILL);
    light.addColorStop(1, shade(WATER_FILL, -RIM_DARKEN));
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.arc(RADIUS, RADIUS, RADIUS, 0, Math.PI * 2);
    ctx.fill();
  }

  function draw(ctx: CanvasRenderingContext2D, spin: number) {
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.save();
    ctx.translate(MARGIN, MARGIN);
    drawOcean(ctx);
    for (const point of land) {
      const p = toScreen(point, spin);
      if (p.z <= 0) continue;
      ctx.fillStyle = shade(LAND_FILL, -(1 - p.z) * RIM_DARKEN);
      ctx.fillRect(RADIUS * (1 + p.x) - DOT_SIZE / 2, RADIUS * (1 - p.y) - DOT_SIZE / 2, DOT_SIZE, DOT_SIZE);
    }
    ctx.restore();
  }

  onMount(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      onDone();
      return;
    }
    const ratio = window.devicePixelRatio || 1;
    canvas.width = canvas.height = Math.round(SIZE * ratio);
    const ctx = canvas.getContext("2d")!;
    ctx.scale(ratio, ratio);
    const start = performance.now();
    let frame = 0;
    let leaving: ReturnType<typeof setTimeout> | undefined;
    const tick = (now: number) => {
      const elapsed = now - start;
      draw(ctx, elapsed * SPIN_PER_MS);
      if (!leaving && ready && elapsed >= MIN_DURATION_MS) {
        fading = true;
        leaving = setTimeout(onDone, FADE_MS);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(leaving);
    };
  });
</script>

<div class="splash" class:fading style:--fade="{FADE_MS}ms" role="presentation">
  <canvas bind:this={canvas} style:width="{SIZE}px" style:height="{SIZE}px"></canvas>
  <h1>Terraform</h1>
  <div
    class="bar"
    role="progressbar"
    aria-label="Loading"
    aria-valuemin="0"
    aria-valuemax="100"
    aria-valuenow={Math.round(progress * 100)}
  >
    <div class="fill" style:width="{progress * 100}%"></div>
  </div>
  <p class="status" aria-live="polite">{message}</p>
</div>

<style>
  .splash {
    position: fixed;
    inset: 0;
    z-index: 100;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 1rem;
    background: var(--color-paper);
    transition: opacity var(--fade) ease-out;
  }

  .splash.fading {
    opacity: 0;
  }

  .bar {
    width: 220px;
    height: 4px;
    overflow: hidden;
    border-radius: var(--radius-pill);
    background: var(--color-paper-3);
  }

  .fill {
    height: 100%;
    background: var(--color-accent);
    transition: width 400ms var(--ease-out);
  }

  .status {
    margin: 0;
    font-size: var(--text-xs);
    color: var(--color-muted);
  }

  h1 {
    margin: 0;
    font-size: var(--text-md);
    letter-spacing: 0.08em;
    color: var(--color-muted);
  }
</style>
