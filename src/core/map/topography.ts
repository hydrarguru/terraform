import { assembleRegions } from "../geometry/rings";
import { ringArea, traceContours } from "../geometry/trace";
import { BAND_STROKE, bandFill } from "./generate";
import { rasterise, regionShape } from "./merge";
import { type Shape, newId } from "./vector";

const MIN_RING_AREA_CELLS = 4;
const FAR = 1e20;
const MAX_HEIGHT = 255;

function squaredDistances1d(line: Float64Array, length: number): Float64Array {
  const parabola = new Int32Array(length);
  const boundary = new Float64Array(length + 1);
  const result = new Float64Array(length);
  let k = 0;
  boundary[0] = -FAR;
  boundary[1] = FAR;
  for (let q = 1; q < length; q++) {
    let crossing = 0;
    for (;;) {
      const v = parabola[k]!;
      crossing = (line[q]! + q * q - (line[v]! + v * v)) / (2 * q - 2 * v);
      if (crossing <= boundary[k]!) k--;
      else break;
    }
    k++;
    parabola[k] = q;
    boundary[k] = crossing;
    boundary[k + 1] = FAR;
  }
  k = 0;
  for (let q = 0; q < length; q++) {
    while (boundary[k + 1]! < q) k++;
    result[q] = (q - parabola[k]!) ** 2 + line[parabola[k]!]!;
  }
  return result;
}

export function distanceFromOutside(mask: Uint8Array, size: number): Float64Array {
  const grid = Float64Array.from(mask, (inside) => (inside ? FAR : 0));
  const line = new Float64Array(size);
  const pass = (read: (i: number, j: number) => number) => (i: number) => {
    for (let j = 0; j < size; j++) line[j] = grid[read(i, j)]!;
    const out = squaredDistances1d(line, size);
    for (let j = 0; j < size; j++) grid[read(i, j)] = out[j]!;
  };
  const column = pass((x, y) => y * size + x);
  const row = pass((y, x) => y * size + x);
  for (let x = 0; x < size; x++) column(x);
  for (let y = 0; y < size; y++) row(y);
  return grid.map(Math.sqrt);
}

export function bandsFor(lands: Shape[], levels: number): Shape[] {
  const raster = rasterise(lands);
  const distance = distanceFromOutside(raster.mask, raster.size);
  const deepest = distance.reduce((max, d) => Math.max(max, d), 0);
  if (deepest <= 1) return [];
  const heights = Uint8Array.from(distance, (d) => Math.round((d * MAX_HEIGHT) / deepest));
  return Array.from({ length: levels }, (_, i) =>
    assembleRegions(
      traceContours(heights, raster.size, (MAX_HEIGHT * (i + 1)) / (levels + 1)).filter(
        (ring) => Math.abs(ringArea(ring)) >= MIN_RING_AREA_CELLS,
      ),
    ).map((region) => ({
      id: newId(),
      ...regionShape(region, raster),
      fill: bandFill(i, levels),
      stroke: BAND_STROKE,
      strokeWidth: 0.5,
      role: "contour" as const,
    })),
  ).flat();
}
