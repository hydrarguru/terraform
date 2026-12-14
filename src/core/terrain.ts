export const CHUNK_SIZE = 64;
export const SEA_LEVEL = 128;
export const PRESETS = [
  "island",
  "archipelago",
  "continent",
  "lake",
  "atoll",
  "peninsula",
  "bay",
] as const;
export type Preset = (typeof PRESETS)[number];

const OCTAVES = 4;
export const DEFAULT_ROUGHNESS = 0.5;
export const DEFAULT_WARP = 0;

function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

const GRADIENTS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [Math.SQRT1_2, Math.SQRT1_2],
  [-Math.SQRT1_2, Math.SQRT1_2],
  [Math.SQRT1_2, -Math.SQRT1_2],
  [-Math.SQRT1_2, -Math.SQRT1_2],
] as const;

function corner(ix: number, iy: number, x: number, y: number, seed: number): number {
  const [gx, gy] = GRADIENTS[Math.floor(hash(ix, iy, seed) * GRADIENTS.length) % GRADIENTS.length]!;
  return gx * (x - ix) + gy * (y - iy);
}

function gradientNoise(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = smooth(x - x0);
  const ty = smooth(y - y0);
  const top = corner(x0, y0, x, y, seed) * (1 - tx) + corner(x0 + 1, y0, x, y, seed) * tx;
  const bottom =
    corner(x0, y0 + 1, x, y, seed) * (1 - tx) + corner(x0 + 1, y0 + 1, x, y, seed) * tx;
  return Math.max(0, Math.min(1, 0.5 + (top * (1 - ty) + bottom * ty) * 1.5));
}

function fractalNoise(
  x: number,
  y: number,
  seed: number,
  scale: number,
  roughness: number,
  warp: number,
): number {
  const warpedX = x + (gradientNoise(x / scale, y / scale, seed + 7919) - 0.5) * 2 * warp * scale;
  const warpedY = y + (gradientNoise(x / scale, y / scale, seed + 6007) - 0.5) * 2 * warp * scale;
  let sum = 0;
  let amplitudeSum = 0;
  let amplitude = 1;
  let frequency = 1 / scale;
  for (let octave = 0; octave < OCTAVES; octave++) {
    sum += amplitude * gradientNoise(warpedX * frequency, warpedY * frequency, seed + octave * 101);
    amplitudeSum += amplitude;
    amplitude *= roughness;
    frequency *= 2;
  }
  return sum / amplitudeSum;
}

type Shape = (noise: number, distance: number, dx: number, dy: number) => number;

const SHAPES: Record<Preset, { scale: number; shape: Shape }> = {
  island: { scale: 40, shape: (n, d) => (0.5 + 0.5 * n) * Math.max(0, 1 - d * d) },
  archipelago: { scale: 18, shape: (n, d) => n * (1.2 - 0.6 * d * d) },
  continent: { scale: 100, shape: (n) => n },
  lake: { scale: 25, shape: (n, d) => (0.45 + 0.55 * n) * Math.max(0, 1 - d * d) },
  atoll: { scale: 30, shape: (n, d) => 0.35 * n + 0.75 * Math.max(0, 1 - Math.abs(d - 0.6) * 3) },
  peninsula: {
    scale: 40,
    shape: (n, _d, dx, dy) => 0.45 * n + 0.6 * ((1 - dy) / 2) * (1.2 - Math.abs(dx)),
  },
  bay: {
    scale: 40,
    shape: (n, d, dx, dy) =>
      0.45 * n + 0.55 * (1 - 0.3 * d) - 0.6 * Math.max(0, dy) * Math.max(0, 1 - Math.abs(dx) * 2),
  },
};

export function generateChunk(params: {
  x: number;
  y: number;
  seed: number;
  preset: Preset;
  chunkSize?: number;
  roughness?: number;
  warp?: number;
}): Uint8Array {
  const {
    x,
    y,
    seed,
    preset,
    chunkSize = CHUNK_SIZE,
    roughness = DEFAULT_ROUGHNESS,
    warp = DEFAULT_WARP,
  } = params;
  const { scale, shape } = SHAPES[preset];
  const heights = new Uint8Array(chunkSize * chunkSize);
  const half = chunkSize / 2;
  for (let cy = 0; cy < chunkSize; cy++) {
    for (let cx = 0; cx < chunkSize; cx++) {
      const noise = fractalNoise(
        x * chunkSize + cx,
        y * chunkSize + cy,
        seed,
        scale,
        roughness,
        warp,
      );
      const dx = (cx - (chunkSize - 1) / 2) / half;
      const dy = (cy - (chunkSize - 1) / 2) / half;
      const value = shape(noise, Math.hypot(dx, dy), dx, dy);
      heights[cy * chunkSize + cx] = Math.max(0, Math.min(255, Math.round(value * 255)));
    }
  }
  return heights;
}
