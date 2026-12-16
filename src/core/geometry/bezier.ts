import type { Anchor, Shape } from "../map/vector";

export type Bounds = { minX: number; minY: number; maxX: number; maxY: number };

const MAX_SUBDIVISION_DEPTH = 16;

export function shapeBounds({ anchors }: Shape): Bounds {
  if (anchors.length === 0) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  const include = (x: number, y: number) => {
    bounds.minX = Math.min(bounds.minX, x);
    bounds.minY = Math.min(bounds.minY, y);
    bounds.maxX = Math.max(bounds.maxX, x);
    bounds.maxY = Math.max(bounds.maxY, y);
  };
  for (const anchor of anchors) {
    include(anchor.x, anchor.y);
    include(anchor.x + anchor.inX, anchor.y + anchor.inY);
    include(anchor.x + anchor.outX, anchor.y + anchor.outY);
  }
  return bounds;
}

type Cubic = [number, number, number, number, number, number, number, number];

function distanceFromChord(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const length = Math.hypot(dx, dy);
  if (length === 0) return Math.hypot(px - ax, py - ay);
  return Math.abs((px - ax) * dy - (py - ay) * dx) / length;
}

function pushCubic(curve: Cubic, tolerance: number, out: number[]) {
  const stack: [Cubic, number][] = [[curve, 0]];
  while (stack.length > 0) {
    const [c, depth] = stack.pop()!;
    const [x0, y0, x1, y1, x2, y2, x3, y3] = c;
    const flat =
      Math.max(
        distanceFromChord(x1, y1, x0, y0, x3, y3),
        distanceFromChord(x2, y2, x0, y0, x3, y3),
      ) <= tolerance;
    if (flat || depth >= MAX_SUBDIVISION_DEPTH) {
      out.push(x3, y3);
      continue;
    }
    const x01 = (x0 + x1) / 2,
      y01 = (y0 + y1) / 2;
    const x12 = (x1 + x2) / 2,
      y12 = (y1 + y2) / 2;
    const x23 = (x2 + x3) / 2,
      y23 = (y2 + y3) / 2;
    const xa = (x01 + x12) / 2,
      ya = (y01 + y12) / 2;
    const xb = (x12 + x23) / 2,
      yb = (y12 + y23) / 2;
    const xm = (xa + xb) / 2,
      ym = (ya + yb) / 2;
    stack.push([[xm, ym, xb, yb, x23, y23, x3, y3], depth + 1]);
    stack.push([[x0, y0, x01, y01, xa, ya, xm, ym], depth + 1]);
  }
}

const segmentCurve = (from: Anchor, to: Anchor): Cubic => [
  from.x,
  from.y,
  from.x + from.outX,
  from.y + from.outY,
  to.x + to.inX,
  to.y + to.inY,
  to.x,
  to.y,
];

export function flatten(shape: Shape, tolerance: number): Float64Array {
  const { anchors, closed } = shape;
  if (anchors.length === 0) return new Float64Array(0);
  const out: number[] = [anchors[0]!.x, anchors[0]!.y];
  for (let i = 1; i < anchors.length; i++) {
    pushCubic(segmentCurve(anchors[i - 1]!, anchors[i]!), tolerance, out);
  }
  if (closed && anchors.length > 1) {
    pushCubic(segmentCurve(anchors[anchors.length - 1]!, anchors[0]!), tolerance, out);
    out.length -= 2;
  }
  return Float64Array.from(out);
}

function distanceToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  const t =
    lengthSquared === 0
      ? 0
      : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function nearPolyline(
  points: Float64Array,
  closed: boolean,
  x: number,
  y: number,
  distance: number,
) {
  const count = points.length / 2;
  const segments = closed ? count : count - 1;
  for (let i = 0; i < segments; i++) {
    const next = (i + 1) % count;
    const d = distanceToSegment(
      x,
      y,
      points[i * 2]!,
      points[i * 2 + 1]!,
      points[next * 2]!,
      points[next * 2 + 1]!,
    );
    if (d <= distance) return true;
  }
  return false;
}

export function insidePolygon(points: Float64Array, x: number, y: number) {
  const count = points.length / 2;
  let inside = false;
  for (let i = 0, j = count - 1; i < count; j = i++) {
    const xi = points[i * 2]!,
      yi = points[i * 2 + 1]!;
    const xj = points[j * 2]!,
      yj = points[j * 2 + 1]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export const contourShapes = (shape: Shape): Shape[] => [
  { ...shape, holes: undefined },
  ...(shape.holes ?? []).map((anchors) => ({ ...shape, anchors, closed: true, holes: undefined })),
];

export function hitShape(shape: Shape, x: number, y: number, tolerance: number): boolean {
  if (shape.anchors.length < 2) return false;
  const flatTolerance = Math.max(tolerance / 4, 1e-6);
  const reach = tolerance + (shape.stroke === null ? 0 : shape.strokeWidth / 2);
  const [outer, ...holes] = contourShapes(shape).map((contour) => flatten(contour, flatTolerance));
  if (nearPolyline(outer!, shape.closed, x, y, reach)) return true;
  if (holes.some((hole) => nearPolyline(hole, true, x, y, reach))) return true;
  return (
    shape.closed &&
    shape.fill !== null &&
    insidePolygon(outer!, x, y) &&
    !holes.some((hole) => insidePolygon(hole, x, y))
  );
}
