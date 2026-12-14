<script lang="ts">
  import { onMount } from "svelte";

  let {
    progress,
    message,
    ready,
    onDone,
  }: { progress: number; message: string; ready: boolean; onDone: () => void } = $props();

  const MIN_DURATION_MS = 1800;
  const FADE_MS = 400;
  const SIZE = 220;
  const TILT = 0.4;
  const SPIN_PER_MS = 0.0025;
  const MERIDIANS = 12;
  const PARALLELS = [-60, -30, 0, 30, 60];
  const STEPS = 64;

  let canvas: HTMLCanvasElement;
  let fading = $state(false);

  type Vec = { x: number; y: number; z: number };

  const project = (lon: number, lat: number, spin: number): Vec => {
    const x = Math.cos(lat) * Math.sin(lon + spin);
    const z = Math.cos(lat) * Math.cos(lon + spin);
    const y = Math.sin(lat);
    return { x, y: y * Math.cos(TILT) - z * Math.sin(TILT), z: y * Math.sin(TILT) + z * Math.cos(TILT) };
  };

  function drawLine(ctx: CanvasRenderingContext2D, points: Vec[], radius: number) {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1]!;
      const b = points[i]!;
      ctx.globalAlpha = a.z + b.z > 0 ? 0.9 : 0.15;
      ctx.beginPath();
      ctx.moveTo(radius * (1 + a.x), radius * (1 - a.y));
      ctx.lineTo(radius * (1 + b.x), radius * (1 - b.y));
      ctx.stroke();
    }
  }

  function draw(ctx: CanvasRenderingContext2D, spin: number, ink: string) {
    const radius = SIZE / 2 - 2;
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.save();
    ctx.translate(2, 2);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.25;
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(radius, radius, radius, 0, Math.PI * 2);
    ctx.stroke();
    const ring = (point: (t: number) => Vec) =>
      drawLine(ctx, Array.from({ length: STEPS + 1 }, (_, i) => point((i / STEPS) * Math.PI * 2)), radius);
    for (let m = 0; m < MERIDIANS; m++) {
      const lon = (m / MERIDIANS) * Math.PI * 2;
      ring((t) => project(lon, t - Math.PI, spin));
    }
    for (const degrees of PARALLELS) ring((t) => project(t, (degrees * Math.PI) / 180, spin));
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
    const ink = getComputedStyle(canvas).getPropertyValue("--color-accent").trim() || "#6a9a55";
    const start = performance.now();
    let frame = 0;
    let leaving: ReturnType<typeof setTimeout> | undefined;
    const tick = (now: number) => {
      const elapsed = now - start;
      draw(ctx, elapsed * SPIN_PER_MS, ink);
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
