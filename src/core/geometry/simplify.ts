import { flatten } from "./bezier";
import type { Shape } from "../map/vector";

const MAX_LEVEL = 23;
const BASE_TOLERANCE = 0.5;

function distanceToChord(points: Float64Array, index: number, from: number, to: number) {
  const ax = points[from * 2]!,
    ay = points[from * 2 + 1]!;
  const bx = points[to * 2]!,
    by = points[to * 2 + 1]!;
  const px = points[index * 2]!,
    py = points[index * 2 + 1]!;
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  const t =
    lengthSquared === 0
      ? 0
      : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function simplifyPolyline(points: Float64Array, tolerance: number): Float64Array {
  const count = points.length / 2;
  if (count <= 2) return points;
  const keep = new Uint8Array(count);
  keep[0] = keep[count - 1] = 1;
  const stack: [number, number][] = [[0, count - 1]];
  while (stack.length > 0) {
    const [from, to] = stack.pop()!;
    let farthest = -1;
    let farthestDistance = tolerance;
    for (let i = from + 1; i < to; i++) {
      const distance = distanceToChord(points, i, from, to);
      if (distance > farthestDistance) {
        farthest = i;
        farthestDistance = distance;
      }
    }
    if (farthest === -1) continue;
    keep[farthest] = 1;
    stack.push([from, farthest], [farthest, to]);
  }
  const out: number[] = [];
  for (let i = 0; i < count; i++) if (keep[i]) out.push(points[i * 2]!, points[i * 2 + 1]!);
  return Float64Array.from(out);
}

export function lodLevel(zoom: number): number | null {
  if (zoom >= 1) return null;
  if (!(zoom > 0)) return MAX_LEVEL;
  return Math.max(0, Math.min(MAX_LEVEL, Math.ceil(Math.log2(1 / zoom)) - 1));
}

export const lodTolerance = (level: number) => BASE_TOLERANCE * 2 ** level;

export function lodPolyline(shape: Shape, level: number): Float64Array {
  const tolerance = lodTolerance(level);
  return simplifyPolyline(flatten(shape, tolerance / 2), tolerance);
}
