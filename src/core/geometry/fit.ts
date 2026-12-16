import type { Point } from "./trace";
import { type Anchor, corner } from "../map/vector";

type Curve = [Point, Point, Point, Point];

const MAX_REPARAMETERIZATIONS = 8;

const add = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });
const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
const scale = (a: Point, k: number): Point => ({ x: a.x * k, y: a.y * k });
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function unit(v: Point, fallback: Point): Point {
  const length = Math.hypot(v.x, v.y);
  return length === 0 ? fallback : scale(v, 1 / length);
}

function pointAt([p0, p1, p2, p3]: Curve, t: number): Point {
  const u = 1 - t;
  return add(
    add(scale(p0, u * u * u), scale(p1, 3 * u * u * t)),
    add(scale(p2, 3 * u * t * t), scale(p3, t * t * t)),
  );
}

function firstDerivative([p0, p1, p2, p3]: Curve, t: number): Point {
  const u = 1 - t;
  return add(
    add(scale(sub(p1, p0), 3 * u * u), scale(sub(p2, p1), 6 * u * t)),
    scale(sub(p3, p2), 3 * t * t),
  );
}

function secondDerivative([p0, p1, p2, p3]: Curve, t: number): Point {
  return add(
    scale(add(sub(p2, scale(p1, 2)), p0), 6 * (1 - t)),
    scale(add(sub(p3, scale(p2, 2)), p1), 6 * t),
  );
}

function chordParameters(points: Point[], first: number, last: number): number[] {
  const parameters = [0];
  for (let i = first + 1; i <= last; i++) {
    parameters.push(parameters[parameters.length - 1]! + distance(points[i]!, points[i - 1]!));
  }
  const total = parameters[parameters.length - 1]!;
  return parameters.map((u, i) => (total === 0 ? i / (parameters.length - 1) : u / total));
}

function generateBezier(
  points: Point[],
  first: number,
  last: number,
  u: number[],
  t1: Point,
  t2: Point,
): Curve {
  const p0 = points[first]!;
  const p3 = points[last]!;
  let c00 = 0,
    c01 = 0,
    c11 = 0,
    x0 = 0,
    x1 = 0;
  u.forEach((t, i) => {
    const s = 1 - t;
    const b0 = s * s * s,
      b1 = 3 * t * s * s,
      b2 = 3 * t * t * s,
      b3 = t * t * t;
    const a1 = scale(t1, b1);
    const a2 = scale(t2, b2);
    c00 += dot(a1, a1);
    c01 += dot(a1, a2);
    c11 += dot(a2, a2);
    const rest = sub(points[first + i]!, add(scale(p0, b0 + b1), scale(p3, b2 + b3)));
    x0 += dot(a1, rest);
    x1 += dot(a2, rest);
  });
  const determinant = c00 * c11 - c01 * c01;
  const alphaLeft = determinant === 0 ? 0 : (x0 * c11 - x1 * c01) / determinant;
  const alphaRight = determinant === 0 ? 0 : (c00 * x1 - c01 * x0) / determinant;
  const segment = distance(p0, p3);
  const epsilon = 1e-6 * segment;
  const fallback = segment / 3;
  const left = alphaLeft < epsilon || alphaRight < epsilon ? fallback : alphaLeft;
  const right = alphaLeft < epsilon || alphaRight < epsilon ? fallback : alphaRight;
  return [p0, add(p0, scale(t1, left)), add(p3, scale(t2, right)), p3];
}

function refine(curve: Curve, points: Point[], first: number, u: number[]): number[] {
  return u.map((t, i) => {
    const difference = sub(pointAt(curve, t), points[first + i]!);
    const slope = firstDerivative(curve, t);
    const numerator = dot(difference, slope);
    const denominator = dot(slope, slope) + dot(difference, secondDerivative(curve, t));
    return denominator === 0 ? t : t - numerator / denominator;
  });
}

function worstError(curve: Curve, points: Point[], first: number, last: number, u: number[]) {
  let worst = 0;
  let split = Math.floor((first + last) / 2);
  for (let i = first + 1; i < last; i++) {
    const d = distance(pointAt(curve, u[i - first]!), points[i]!);
    if (d >= worst) {
      worst = d;
      split = i;
    }
  }
  return { worst, split };
}

function fitCubic(
  points: Point[],
  first: number,
  last: number,
  t1: Point,
  t2: Point,
  maxError: number,
  out: Curve[],
) {
  const p0 = points[first]!;
  const p3 = points[last]!;
  if (last - first === 1) {
    const gap = distance(p0, p3) / 3;
    out.push([p0, add(p0, scale(t1, gap)), add(p3, scale(t2, gap)), p3]);
    return;
  }
  let u = chordParameters(points, first, last);
  let curve = generateBezier(points, first, last, u, t1, t2);
  let { worst, split } = worstError(curve, points, first, last, u);
  for (let i = 0; i < MAX_REPARAMETERIZATIONS && worst > maxError; i++) {
    u = refine(curve, points, first, u);
    curve = generateBezier(points, first, last, u, t1, t2);
    ({ worst, split } = worstError(curve, points, first, last, u));
  }
  if (worst <= maxError || split <= first || split >= last) {
    out.push(curve);
    return;
  }
  const center = unit(sub(points[split - 1]!, points[split + 1]!), t1);
  fitCubic(points, first, split, t1, center, maxError, out);
  fitCubic(points, split, last, scale(center, -1), t2, maxError, out);
}

const isFiniteCurve = (curve: Curve) =>
  curve.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y));

export function fitClosedCurve(ring: Point[], maxError: number): Anchor[] {
  const corners = () => ring.map((p) => corner(p.x, p.y));
  if (ring.length < 3) return corners();
  const points = [...ring, ring[0]!];
  const last = ring.length;
  const start = unit(sub(ring[1]!, ring[last - 1]!), { x: 1, y: 0 });
  const curves: Curve[] = [];
  fitCubic(points, 0, last, start, scale(start, -1), maxError, curves);
  if (curves.length === 0 || !curves.every(isFiniteCurve)) return corners();
  return curves.map((curve, i) => {
    const previous = curves[(i + curves.length - 1) % curves.length]!;
    const [p0, c1] = curve;
    return {
      x: p0.x,
      y: p0.y,
      outX: c1.x - p0.x,
      outY: c1.y - p0.y,
      inX: previous[2].x - previous[3].x,
      inY: previous[2].y - previous[3].y,
    };
  });
}
