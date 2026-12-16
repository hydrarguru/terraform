import { describe, expect, test } from "bun:test";
import { shapeBounds } from "../geometry/bezier";
import { bandsFor } from "./topography";
import { type Shape, corner } from "./vector";

const square = (side: number): Shape => ({
  id: "land",
  anchors: [corner(0, 0), corner(side, 0), corner(side, side), corner(0, side)],
  closed: true,
  fill: "#6a9a55",
  stroke: "#2d4a28",
  strokeWidth: 1,
});

const area = (shape: Shape) => {
  const b = shapeBounds(shape);
  return (b.maxX - b.minX) * (b.maxY - b.minY);
};

describe("bandsFor", () => {
  const land = square(400);
  const bands = bandsFor([land], 4);

  test("makes one nested band per level, each smaller than the last", () => {
    expect(bands).toHaveLength(4);
    expect(bands.every((band) => band.role === "contour")).toBe(true);
    for (let i = 1; i < bands.length; i++)
      expect(area(bands[i]!)).toBeLessThan(area(bands[i - 1]!));
  });

  test("every band lies inside the land and fills differ per level", () => {
    const outer = shapeBounds(land);
    for (const band of bands) {
      const b = shapeBounds(band);
      expect(b.minX).toBeGreaterThan(outer.minX);
      expect(b.maxX).toBeLessThan(outer.maxX);
    }
    expect(new Set(bands.map((band) => band.fill)).size).toBe(4);
  });

  test("a degenerate shape gets no bands", () => {
    expect(bandsFor([square(0)], 4)).toEqual([]);
  });
});
