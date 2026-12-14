import { describe, expect, test } from "bun:test";
import { ringArea, traceContours } from "./trace";

const grid = (size: number, fill: (x: number, y: number) => number) =>
  Uint8Array.from({ length: size * size }, (_, i) => fill(i % size, Math.floor(i / size)));

describe("traceContours", () => {
  test("a single above-level cell traces one closed positive ring around it", () => {
    const rings = traceContours(
      grid(3, (x, y) => (x === 1 && y === 1 ? 200 : 0)),
      3,
      128,
    );
    expect(rings.length).toBe(1);
    expect(ringArea(rings[0]!)).toBeGreaterThan(0);
    for (const point of rings[0]!) expect(Math.hypot(point.x - 1, point.y - 1)).toBeLessThan(1);
  });

  test("an all-below grid returns no rings", () => {
    expect(
      traceContours(
        grid(4, () => 10),
        4,
        128,
      ),
    ).toEqual([]);
  });

  test("an all-above grid returns one ring along the grid border", () => {
    const rings = traceContours(
      grid(4, () => 200),
      4,
      128,
    );
    expect(rings.length).toBe(1);
    for (const { x, y } of rings[0]!) {
      expect(x).toBeGreaterThanOrEqual(-1);
      expect(x).toBeLessThanOrEqual(4);
      expect(y).toBeGreaterThanOrEqual(-1);
      expect(y).toBeLessThanOrEqual(4);
    }
  });

  test("land around a hole yields a positive and a negative ring", () => {
    const rings = traceContours(
      grid(5, (x, y) => (x === 2 && y === 2 ? 0 : 200)),
      5,
      128,
    );
    expect(rings.length).toBe(2);
    const areas = rings.map(ringArea).sort((a, b) => a - b);
    expect(areas[0]!).toBeLessThan(0);
    expect(areas[1]!).toBeGreaterThan(0);
  });

  test("rings have no repeated last point and at least 3 points", () => {
    const rings = traceContours(
      grid(5, (x, y) => (x >= 1 && x <= 3 && y >= 1 && y <= 3 ? 200 : 0)),
      5,
      128,
    );
    for (const ring of rings) {
      expect(ring.length).toBeGreaterThanOrEqual(3);
      const first = ring[0]!;
      const last = ring[ring.length - 1]!;
      expect(first.x === last.x && first.y === last.y).toBe(false);
    }
  });

  test("a checkerboard saddle still produces closed rings", () => {
    const rings = traceContours(
      grid(4, (x, y) => ((x + y) % 2 === 0 ? 200 : 0)),
      4,
      128,
    );
    expect(rings.length).toBeGreaterThan(0);
    for (const ring of rings) expect(ring.length).toBeGreaterThanOrEqual(3);
  });
});
