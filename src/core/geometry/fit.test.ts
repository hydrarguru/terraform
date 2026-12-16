import { describe, expect, test } from "bun:test";
import { flatten } from "./bezier";
import { fitClosedCurve } from "./fit";
import type { Point } from "./trace";
import { type Shape, corner } from "../map/vector";

const toShape = (anchors: ReturnType<typeof fitClosedCurve>): Shape => ({
  id: "f",
  anchors,
  closed: true,
  fill: null,
  stroke: null,
  strokeWidth: 1,
});

function distanceToPolygon(points: Float64Array, x: number, y: number) {
  const count = points.length / 2;
  let best = Infinity;
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    const ax = points[i * 2]!,
      ay = points[i * 2 + 1]!,
      bx = points[j * 2]!,
      by = points[j * 2 + 1]!;
    const dx = bx - ax,
      dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
  }
  return best;
}

const maxDeviation = (points: Point[], anchors: ReturnType<typeof fitClosedCurve>) => {
  const curve = flatten(toShape(anchors), 0.02);
  return Math.max(...points.map((p) => distanceToPolygon(curve, p.x, p.y)));
};

describe("fitClosedCurve", () => {
  test("a circle of 200 points fits with at most 12 anchors within the error", () => {
    const circle = Array.from({ length: 200 }, (_, i) => ({
      x: 50 * Math.cos((i / 200) * Math.PI * 2),
      y: 50 * Math.sin((i / 200) * Math.PI * 2),
    }));
    const anchors = fitClosedCurve(circle, 0.5);
    expect(anchors.length).toBeLessThanOrEqual(12);
    expect(maxDeviation(circle, anchors)).toBeLessThanOrEqual(0.7);
  });

  test("a square outline stays within the error", () => {
    const square: Point[] = [];
    for (let i = 0; i < 10; i++) square.push({ x: i * 4, y: 0 });
    for (let i = 0; i < 10; i++) square.push({ x: 40, y: i * 4 });
    for (let i = 0; i < 10; i++) square.push({ x: 40 - i * 4, y: 40 });
    for (let i = 0; i < 10; i++) square.push({ x: 0, y: 40 - i * 4 });
    const anchors = fitClosedCurve(square, 0.5);
    expect(maxDeviation(square, anchors)).toBeLessThanOrEqual(0.7);
  });

  test("fewer than 3 points returns corner anchors unchanged", () => {
    expect(
      fitClosedCurve(
        [
          { x: 1, y: 2 },
          { x: 3, y: 4 },
        ],
        0.5,
      ),
    ).toEqual([corner(1, 2), corner(3, 4)]);
    expect(fitClosedCurve([], 0.5)).toEqual([]);
  });

  test("all anchor values are finite for repeated points", () => {
    const repeated = [
      { x: 0, y: 0 },
      { x: 0, y: 0 },
      { x: 5, y: 0 },
      { x: 5, y: 5 },
    ];
    for (const a of fitClosedCurve(repeated, 0.5)) {
      expect(Object.values(a).every(Number.isFinite)).toBe(true);
    }
  });
});
