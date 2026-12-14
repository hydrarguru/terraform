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

function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

const smooth = (t: number) => t * t * (3 - 2 * t);

function valueNoise(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = smooth(x - x0);
  const ty = smooth(y - y0);
  const top = hash(x0, y0, seed) * (1 - tx) + hash(x0 + 1, y0, seed) * tx;
  const bottom = hash(x0, y0 + 1, seed) * (1 - tx) + hash(x0 + 1, y0 + 1, seed) * tx;
  return top * (1 - ty) + bottom * ty;
}

function fractalNoise(x: number, y: number, seed: number, scale: number): number {
  let sum = 0;
  let amplitudeSum = 0;
  let amplitude = 1;
  let frequency = 1 / scale;
  for (let octave = 0; octave < OCTAVES; octave++) {
    sum += amplitude * valueNoise(x * frequency, y * frequency, seed + octave * 101);
    amplitudeSum += amplitude;
    amplitude /= 2;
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
}): Uint8Array {
  const { x, y, seed, preset, chunkSize = CHUNK_SIZE } = params;
  const { scale, shape } = SHAPES[preset];
  const heights = new Uint8Array(chunkSize * chunkSize);
  const half = chunkSize / 2;
  for (let cy = 0; cy < chunkSize; cy++) {
    for (let cx = 0; cx < chunkSize; cx++) {
      const noise = fractalNoise(x * chunkSize + cx, y * chunkSize + cy, seed, scale);
      const dx = (cx - (chunkSize - 1) / 2) / half;
      const dy = (cy - (chunkSize - 1) / 2) / half;
      const value = shape(noise, Math.hypot(dx, dy), dx, dy);
      heights[cy * chunkSize + cx] = Math.max(0, Math.min(255, Math.round(value * 255)));
    }
  }
  return heights;
}
