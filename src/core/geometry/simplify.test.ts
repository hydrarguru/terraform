import { describe, expect, test } from "bun:test";
import { flatten } from "./bezier";
import { lodLevel, lodPolyline, lodTolerance, simplifyPolyline } from "./simplify";
import type { Shape } from "../map/vector";

const line = (...values: number[]) => Float64Array.from(values);

describe("simplifyPolyline", () => {
  test("keeps endpoints and drops collinear points", () => {
    expect(Array.from(simplifyPolyline(line(0, 0, 1, 1, 2, 2, 3, 3), 0.01))).toEqual([0, 0, 3, 3]);
  });

  test("keeps a point farther than tolerance from the line", () => {
    expect(Array.from(simplifyPolyline(line(0, 0, 5, 3, 10, 0), 1))).toEqual([0, 0, 5, 3, 10, 0]);
    expect(Array.from(simplifyPolyline(line(0, 0, 5, 0.5, 10, 0), 1))).toEqual([0, 0, 10, 0]);
  });

  test("returns short inputs unchanged", () => {
    expect(Array.from(simplifyPolyline(line(1, 2, 3, 4), 1))).toEqual([1, 2, 3, 4]);
  });
});

describe("level of detail", () => {
  test("lodLevel is null at zoom 1 and above", () => {
    expect(lodLevel(1)).toBeNull();
    expect(lodLevel(8)).toBeNull();
  });

  test("lodLevel is 0 just below 1 and 3 at 1/16", () => {
    expect(lodLevel(0.99)).toBe(0);
    expect(lodLevel(1 / 16)).toBe(3);
  });

  test("lodLevel stays finite for extreme zooms", () => {
    expect(lodLevel(0)).toBe(23);
    expect(lodLevel(1e-300)).toBe(23);
  });

  test("tolerance doubles per level starting at 0.5", () => {
    expect(lodTolerance(0)).toBe(0.5);
    expect(lodTolerance(3)).toBe(4);
  });

  test("a circle has fewer points at higher levels and stays within tolerance of the full path", () => {
    const k = 0.5523 * 100;
    const circle: Shape = {
      id: "c",
      closed: true,
      fill: "#fff",
      stroke: null,
      strokeWidth: 1,
      anchors: [
        { x: 100, y: 0, inX: 0, inY: -k, outX: 0, outY: k },
        { x: 0, y: 100, inX: k, inY: 0, outX: -k, outY: 0 },
        { x: -100, y: 0, inX: 0, inY: k, outX: 0, outY: -k },
        { x: 0, y: -100, inX: -k, inY: 0, outX: k, outY: 0 },
      ],
    };
    const low = lodPolyline(circle, 0).length;
    const high = lodPolyline(circle, 5).length;
    expect(high).toBeLessThan(low);
    for (let i = 0; i < high; i += 2) {
      const radius = Math.hypot(lodPolyline(circle, 5)[i]!, lodPolyline(circle, 5)[i + 1]!);
      expect(Math.abs(radius - 100)).toBeLessThanOrEqual(lodTolerance(5) + 0.1);
    }
    expect(flatten(circle, 0.1).length).toBeGreaterThanOrEqual(low);
  });
});
