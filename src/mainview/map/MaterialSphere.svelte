<script lang="ts">
  import { api } from "../state/api";
  let {id, size = 52, onReady}: {id:string; size?:number; onReady?:(image:HTMLImageElement)=>void} = $props();
  function preview(canvas: HTMLCanvasElement, id: string) {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      void drawSphere(canvas, id).catch(() => canvas.hidden = true);
    });
    observer.observe(canvas);
    return { destroy: () => observer.disconnect() };
  }

  async function drawSphere(canvas: HTMLCanvasElement, id: string) {
    const image = new Image();
    image.src = (await api.readPatchMaterial({ id })).tile;
    await image.decode();
    const ctx = canvas.getContext("2d")!;
    const size = canvas.width;
    ctx.drawImage(image, 0, 0, size, size);
    const texture = ctx.getImageData(0, 0, size, size).data;
    const sphere = ctx.createImageData(size, size);
    for (let row = 0; row < size; row++) {
      const y = (2 * row + 1) / size - 1;
      for (let col = 0; col < size; col++) {
        const x = (2 * col + 1) / size - 1;
        if (x*x + y*y >= 1) continue;
        const z = Math.sqrt(1 - x*x - y*y);
        const u = Math.floor(size * (0.5 + Math.atan2(x,z) / Math.PI));
        const v = Math.floor(size * (0.5 + Math.asin(y) / Math.PI));
        const light = 0.35 + 0.85 * Math.max(0, -0.4*x - 0.55*y + 0.73*z);
        const pixel = 4 * (row * size + col);
        for (let c = 0; c < 3; c++) {
          sphere.data[pixel+c] = texture[4*(v*size+u)+c]! * light;
        }
        sphere.data[pixel+3] = 255;
      }
    }
    ctx.putImageData(sphere, 0, 0);
    onReady?.(image);
  }
</script>

<canvas width="112" height="112" style:width={size+"px"} style:height={size+"px"} use:preview={id}></canvas>

<style>
  canvas { display:block; pointer-events:none; filter: drop-shadow(0 2px 2px #0003); }
</style>
