import { describe, expect, test } from "bun:test";
import { flatten, hitShape, shapeBounds } from "./bezier";
import { type Anchor, type Shape, corner } from "../map/vector";

const shape = (anchors: Anchor[], closed: boolean, extra: Partial<Shape> = {}): Shape => ({
  id: "s",
  anchors,
  closed,
  fill: "#fff",
  stroke: "#000",
  strokeWidth: 2,
  ...extra,
});

const square = (closed = true, extra: Partial<Shape> = {}) =>
  shape([corner(0, 0), corner(10, 0), corner(10, 10), corner(0, 10)], closed, extra);

const arc = (): Shape =>
  shape(
    [
      { x: 0, y: 0, inX: 0, inY: 0, outX: 0, outY: 20 },
      { x: 20, y: 0, inX: 0, inY: 20, outX: 0, outY: 0 },
    ],
    false,
  );

const cubicAt = (a: Anchor, b: Anchor, t: number) => {
  const u = 1 - t;
  const p = [a.x, a.x + a.outX, b.x + b.inX, b.x];
  const q = [a.y, a.y + a.outY, b.y + b.inY, b.y];
  const mix = (v: number[]) =>
    u * u * u * v[0]! + 3 * u * u * t * v[1]! + 3 * u * t * t * v[2]! + t * t * t * v[3]!;
  return { x: mix(p), y: mix(q) };
};

describe("shapeBounds", () => {
  test("covers anchors and handles", () => {
    expect(shapeBounds(arc())).toEqual({ minX: 0, minY: 0, maxX: 20, maxY: 20 });
  });

  test("a single anchor has point bounds and no anchors has zero bounds", () => {
    expect(shapeBounds(shape([corner(3, 4)], false))).toEqual({
      minX: 3,
      minY: 4,
      maxX: 3,
      maxY: 4,
    });
    expect(shapeBounds(shape([], false))).toEqual({ minX: 0, minY: 0, maxX: 0, maxY: 0 });
  });
});

describe("flatten", () => {
  test("a straight corner shape returns exactly its anchors", () => {
    expect(Array.from(flatten(square(), 0.1))).toEqual([0, 0, 10, 0, 10, 10, 0, 10]);
  });

  test("a smooth segment stays within tolerance of the true curve", () => {
    const tolerance = 0.2;
    const points = flatten(arc(), tolerance);
    expect(points.length).toBeGreaterThan(8);
    const [a, b] = arc().anchors as [Anchor, Anchor];
    for (let i = 0; i <= 1000; i++) {
      const target = cubicAt(a, b, i / 1000);
      let nearest = Infinity;
      for (let k = 0; k + 3 < points.length; k += 2) {
        nearest = Math.min(
          nearest,
          distanceToSegment(
            target.x,
            target.y,
            points[k]!,
            points[k + 1]!,
            points[k + 2]!,
            points[k + 3]!,
          ),
        );
      }
      expect(nearest).toBeLessThanOrEqual(tolerance);
    }
  });
});

function distanceToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

describe("hitShape", () => {
  test("a point inside a filled closed shape hits and outside misses", () => {
    expect(hitShape(square(), 5, 5, 1)).toBe(true);
    expect(hitShape(square(), 20, 5, 1)).toBe(false);
  });

  test("a point near an open stroke hits within tolerance and misses beyond", () => {
    const line = shape([corner(0, 0), corner(10, 0)], false);
    expect(hitShape(line, 5, 2, 1.5)).toBe(true);
    expect(hitShape(line, 5, 4, 1.5)).toBe(false);
  });

  test("with no fill only the stroke is hit", () => {
    const hollow = square(true, { fill: null });
    expect(hitShape(hollow, 5, 5, 1)).toBe(false);
    expect(hitShape(hollow, 5, 0.5, 1)).toBe(true);
  });

  test("shapes with fewer than two anchors are never hit", () => {
    expect(hitShape(shape([corner(1, 1)], false), 1, 1, 5)).toBe(false);
    expect(hitShape(shape([], true), 0, 0, 5)).toBe(false);
  });
});

describe("hitShape with holes", () => {
  const holed: Shape = {
    id: "h",
    anchors: [corner(0, 0), corner(100, 0), corner(100, 100), corner(0, 100)],
    holes: [[corner(30, 30), corner(70, 30), corner(70, 70), corner(30, 70)]],
    closed: true,
    fill: "#fff",
    stroke: null,
    strokeWidth: 1,
  };

  test("land is hit but the hole is not", () => {
    expect(hitShape(holed, 10, 10, 1)).toBe(true);
    expect(hitShape(holed, 50, 50, 1)).toBe(false);
  });
});
