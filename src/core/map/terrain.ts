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
export const METHODS = ["noise", "voronoi", "cellular"] as const;
export type Method = (typeof METHODS)[number];
export type TerrainStyle = {
  method: Method;
  roughness: number;
  warp: number;
  featureSize: number;
  landAmount: number;
  clustering: number;
};
export const DEFAULT_STYLE: TerrainStyle = {
  method: "noise",
  roughness: 0.5,
  warp: 0,
  featureSize: 1,
  landAmount: 0,
  clustering: 0.6,
};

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

const CLUSTER_STRENGTH = 0.8;
const CLUSTER_SCALE_DIVISOR = 2.5;
const BORDER_FADE = 0.1;
const CELLULAR_STEPS = 4;
const CELLULAR_NEIGHBOUR_THRESHOLD = 5;
const CELLULAR_CELLS_PER_FEATURE = 3;
const VORONOI_EDGE_SOFTNESS = 0.25;
const DETAIL_SHARE = 0.6;

type Field = (x: number, y: number) => number;

function warpOffset(x: number, y: number, seed: number, scale: number, warp: number): number {
  return (gradientNoise(x / scale, y / scale, seed) - 0.5) * 2 * warp * scale;
}

function fractalNoise(
  x: number,
  y: number,
  seed: number,
  scale: number,
  roughness: number,
): number {
  let sum = 0;
  let amplitudeSum = 0;
  let amplitude = 1;
  let frequency = 1 / scale;
  for (let octave = 0; octave < OCTAVES; octave++) {
    sum += amplitude * gradientNoise(x * frequency, y * frequency, seed + octave * 101);
    amplitudeSum += amplitude;
    amplitude *= roughness;
    frequency *= 2;
  }
  return sum / amplitudeSum;
}

function voronoiValue(x: number, y: number, seed: number, cell: number): number {
  const gx = x / cell;
  const gy = y / cell;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  let nearest = Infinity;
  let second = Infinity;
  let value = 0;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const cx = ix + i;
      const cy = iy + j;
      const distance = Math.hypot(
        cx + hash(cx, cy, seed + 1) - gx,
        cy + hash(cx, cy, seed + 2) - gy,
      );
      if (distance < nearest) {
        second = nearest;
        nearest = distance;
        value = hash(cx, cy, seed + 3);
      } else if (distance < second) {
        second = distance;
      }
    }
  }
  const edge = Math.min(1, (second - nearest) / VORONOI_EDGE_SOFTNESS);
  return value * (0.5 + 0.5 * smooth(edge));
}

// shortcut: the automaton runs over one chunk only, so neighbouring chunks do not line up; upgrade if chunked terrain is ever stitched
function cellularField(params: {
  originX: number;
  originY: number;
  size: number;
  step: number;
  seed: number;
}): Field {
  const { originX, originY, size, step, seed } = params;
  const gridX = Math.floor(originX / step) - 1;
  const gridY = Math.floor(originY / step) - 1;
  const cols = Math.ceil(size / step) + 4;
  let cells = new Uint8Array(cols * cols);
  for (let j = 0; j < cols; j++) {
    for (let i = 0; i < cols; i++)
      cells[j * cols + i] = hash(gridX + i, gridY + j, seed) < 0.5 ? 1 : 0;
  }
  for (let pass = 0; pass < CELLULAR_STEPS; pass++) {
    const next = new Uint8Array(cols * cols);
    for (let j = 0; j < cols; j++) {
      for (let i = 0; i < cols; i++) {
        let alive = 0;
        for (let dj = -1; dj <= 1; dj++) {
          for (let di = -1; di <= 1; di++) {
            const ni = i + di;
            const nj = j + dj;
            if (ni >= 0 && nj >= 0 && ni < cols && nj < cols) alive += cells[nj * cols + ni]!;
          }
        }
        next[j * cols + i] = alive >= CELLULAR_NEIGHBOUR_THRESHOLD ? 1 : 0;
      }
    }
    cells = next;
  }
  const at = (i: number, j: number) =>
    cells[Math.max(0, Math.min(cols - 1, j)) * cols + Math.max(0, Math.min(cols - 1, i))]!;
  return (x, y) => {
    const fx = x / step - gridX;
    const fy = y / step - gridY;
    const i = Math.floor(fx);
    const j = Math.floor(fy);
    const tx = smooth(fx - i);
    const ty = smooth(fy - j);
    return (
      (at(i, j) * (1 - tx) + at(i + 1, j) * tx) * (1 - ty) +
      (at(i, j + 1) * (1 - tx) + at(i + 1, j + 1) * tx) * ty
    );
  };
}

function baseField(params: {
  method: Method;
  seed: number;
  scale: number;
  roughness: number;
  originX: number;
  originY: number;
  size: number;
}): Field {
  const { method, seed, scale, roughness } = params;
  if (method === "noise") return (x, y) => fractalNoise(x, y, seed, scale, roughness);
  const detail = roughness * DETAIL_SHARE;
  const coarse: Field =
    method === "voronoi"
      ? (x, y) => voronoiValue(x, y, seed, scale)
      : cellularField({
          originX: params.originX,
          originY: params.originY,
          size: params.size,
          step: Math.max(1, scale / CELLULAR_CELLS_PER_FEATURE),
          seed,
        });
  return (x, y) =>
    coarse(x, y) * (1 - detail) +
    fractalNoise(x, y, seed + 31, scale / 2, DEFAULT_STYLE.roughness) * detail;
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

export function generateChunk(
  params: {
    x: number;
    y: number;
    seed: number;
    preset: Preset;
    chunkSize?: number;
  } & Partial<TerrainStyle>,
): Uint8Array {
  const {
    x,
    y,
    seed,
    preset,
    chunkSize = CHUNK_SIZE,
    method = DEFAULT_STYLE.method,
    roughness = DEFAULT_STYLE.roughness,
    warp = DEFAULT_STYLE.warp,
    featureSize = DEFAULT_STYLE.featureSize,
    landAmount = DEFAULT_STYLE.landAmount,
    clustering = DEFAULT_STYLE.clustering,
  } = params;
  const { scale: presetScale, shape } = SHAPES[preset];
  const scale = presetScale * featureSize;
  const originX = x * chunkSize;
  const originY = y * chunkSize;
  const field = baseField({ method, seed, scale, roughness, originX, originY, size: chunkSize });
  const clusterScale = chunkSize / CLUSTER_SCALE_DIVISOR;
  const heights = new Uint8Array(chunkSize * chunkSize);
  const half = chunkSize / 2;
  const fadeCells = chunkSize * BORDER_FADE;
  for (let cy = 0; cy < chunkSize; cy++) {
    for (let cx = 0; cx < chunkSize; cx++) {
      const px = originX + cx;
      const py = originY + cy;
      const wx = px + warpOffset(px, py, seed + 7919, scale, warp);
      const wy = py + warpOffset(px, py, seed + 6007, scale, warp);
      const cluster =
        clustering > 0
          ? clustering *
            CLUSTER_STRENGTH *
            (gradientNoise(px / clusterScale, py / clusterScale, seed + 4421) - 0.5)
          : 0;
      const dx = (cx - (chunkSize - 1) / 2) / half;
      const dy = (cy - (chunkSize - 1) / 2) / half;
      const borderDistance = Math.min(cx, cy, chunkSize - 1 - cx, chunkSize - 1 - cy);
      const lift = landAmount * Math.min(1, borderDistance / fadeCells);
      const value = shape(field(wx, wy) + cluster, Math.hypot(dx, dy), dx, dy) + lift;
      heights[cy * chunkSize + cx] = Math.max(0, Math.min(255, Math.round(value * 255)));
    }
  }
  return heights;
}
