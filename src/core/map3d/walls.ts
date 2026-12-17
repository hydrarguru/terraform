import { contourShapes, flatten } from "../geometry/bezier";
import { ringArea, type Point } from "../geometry/trace";
import type { Shape } from "../map/vector";

const EPSILON = 1e-8;

export type Opening3D = { polygon: Point[]; base: number; top: number };
export type WallPiece = { footprint: Point[]; base: number; top: number };
type Cut = { start: number; end: number; base: number; top: number };

export function outlinePoints(shape: Shape): Point[] {
  const coordinates = flatten(shape, 0.25);
  return Array.from({ length: coordinates.length / 2 }, (_, i) => ({
    x: coordinates[i * 2]!,
    y: coordinates[i * 2 + 1]!,
  }));
}

function clip(a: Point, b: Point, polygon: Point[], winding: number): [number, number] | null {
  let start = 0;
  let end = 1;
  for (let i = 0; i < polygon.length; i++) {
    const p = polygon[i]!;
    const q = polygon[(i + 1) % polygon.length]!;
    const side = ({ x, y }: Point) => winding * ((q.x - p.x) * (y - p.y) - (q.y - p.y) * (x - p.x));
    const from = side(a);
    const to = side(b);
    if (from < -EPSILON && to < -EPSILON) return null;
    if (from < -EPSILON) start = Math.max(start, from / (from - to));
    if (to < -EPSILON) end = Math.min(end, from / (from - to));
    if (end - start <= EPSILON) return null;
  }
  return [start, end];
}

function uncutHeights(cuts: Cut[], at: number, height: number) {
  const solids: [number, number][] = [];
  let base = 0;
  for (const cut of cuts) {
    if (at <= cut.start || at >= cut.end) continue;
    if (cut.base > base) solids.push([base, cut.base]);
    base = Math.max(base, cut.top);
  }
  if (base < height) solids.push([base, height]);
  return solids;
}

export function wallPieces(walls: Shape[], openings: Opening3D[], height: number): WallPiece[] {
  const openingsWithWinding = openings
    .map(({ polygon, base, top }) => ({
      polygon,
      winding: Math.sign(ringArea(polygon)),
      base: Math.max(base, 0),
      top: Math.min(top, height),
    }))
    .filter((opening) => opening.winding !== 0 && opening.top > opening.base)
    .sort((a, b) => a.base - b.base);
  const pieces: WallPiece[] = [];
  for (const wall of walls) {
    if (!wall.stroke || wall.strokeWidth <= 0) continue;
    const half = wall.strokeWidth / 2;
    for (const contour of contourShapes(wall)) {
      const points = outlinePoints(contour);
      const segments = contour.closed ? points.length : points.length - 1;
      for (let i = 0; i < segments; i++) {
        const a = points[i]!;
        const b = points[(i + 1) % points.length]!;
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        if (length <= EPSILON) continue;
        const dx = (b.x - a.x) / length;
        const dy = (b.y - a.y) / length;
        const extensionStart = contour.closed || i > 0 ? half : 0;
        const extensionEnd = contour.closed || i + 1 < segments ? half : 0;
        const run = length + extensionStart + extensionEnd;
        const start = { x: a.x - dx * extensionStart, y: a.y - dy * extensionStart };
        const end = { x: b.x + dx * extensionEnd, y: b.y + dy * extensionEnd };
        const cuts: Cut[] = [];
        for (const opening of openingsWithWinding) {
          const interval = clip(start, end, opening.polygon, opening.winding);
          if (interval)
            cuts.push({
              start: interval[0],
              end: interval[1],
              base: opening.base,
              top: opening.top,
            });
        }
        const edges = [0, ...cuts.flatMap((cut) => [cut.start, cut.end]), 1].sort((a, b) => a - b);
        const point = (at: number, side: number): Point => ({
          x: start.x + dx * at * run - dy * side * half,
          y: start.y + dy * at * run + dx * side * half,
        });
        for (let j = 1; j < edges.length; j++) {
          const from = edges[j - 1]!;
          const to = edges[j]!;
          if (to - from <= EPSILON) continue;
          for (const [base, top] of uncutHeights(cuts, (from + to) / 2, height)) {
            pieces.push({
              footprint: [point(from, 1), point(to, 1), point(to, -1), point(from, -1)],
              base,
              top,
            });
          }
        }
      }
    }
  }
  return pieces;
}
