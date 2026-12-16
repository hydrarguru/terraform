import { assembleRegions } from "../geometry/rings";
import { ringArea, traceContours } from "../geometry/trace";
import { BAND_STROKE, bandFill } from "./generate";
import { rasterise, regionShape } from "./merge";
import { type Shape, newId } from "./vector";

const MIN_RING_AREA_CELLS = 4;
const STRAIGHT = 3;
const DIAGONAL = 4;
const FAR = 65535;
const MAX_HEIGHT = 255;

function distanceFromOutside(mask: Uint8Array, size: number): Uint16Array {
  const distance = new Uint16Array(mask.length);
  distance.forEach((_, i) => (distance[i] = mask[i] ? FAR : 0));
  const at = (x: number, y: number) =>
    x < 0 || y < 0 || x >= size || y >= size ? FAR : distance[y * size + x]!;
  const relax = (x: number, y: number, neighbours: [number, number, number][]) => {
    const i = y * size + x;
    for (const [dx, dy, cost] of neighbours)
      distance[i] = Math.min(distance[i]!, Math.min(FAR, at(x + dx, y + dy) + cost));
  };
  const forward: [number, number, number][] = [
    [-1, 0, STRAIGHT],
    [0, -1, STRAIGHT],
    [-1, -1, DIAGONAL],
    [1, -1, DIAGONAL],
  ];
  const backward: [number, number, number][] = [
    [1, 0, STRAIGHT],
    [0, 1, STRAIGHT],
    [1, 1, DIAGONAL],
    [-1, 1, DIAGONAL],
  ];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) relax(x, y, forward);
  for (let y = size - 1; y >= 0; y--) for (let x = size - 1; x >= 0; x--) relax(x, y, backward);
  return distance;
}

export function bandsFor(lands: Shape[], levels: number): Shape[] {
  const raster = rasterise(lands);
  const distance = distanceFromOutside(raster.mask, raster.size);
  const deepest = distance.reduce((max, d) => Math.max(max, d), 0);
  if (deepest <= STRAIGHT) return [];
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
