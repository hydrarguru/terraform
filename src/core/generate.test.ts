import { describe, expect, test } from "bun:test";
import { shapeBounds } from "./bezier";
import { generateIsland } from "./generate";

const LAND = "#6a9a55";
const WATER = "#2c62a8";
const origin = { x: 1000, y: 2000 };
const strip = (shapes: ReturnType<typeof generateIsland>) =>
  shapes.map(({ id: _id, ...rest }) => rest);

describe("generateIsland", () => {
  test("island preset returns at least one land shape", () => {
    const shapes = generateIsland({ preset: "island", seed: 1, origin });
    expect(shapes.length).toBeGreaterThanOrEqual(1);
    expect(shapes[0]!.fill).toBe(LAND);
    expect(shapes[0]!.closed).toBe(true);
  });

  test("output is deterministic apart from ids", () => {
    const a = generateIsland({ preset: "archipelago", seed: 7, origin });
    const b = generateIsland({ preset: "archipelago", seed: 7, origin });
    expect(strip(a)).toEqual(strip(b));
  });

  test("the island is centred near the origin", () => {
    const [shape] = generateIsland({ preset: "island", seed: 2, origin });
    const bounds = shapeBounds(shape!);
    const extent = bounds.maxX - bounds.minX;
    expect(Math.abs((bounds.minX + bounds.maxX) / 2 - origin.x)).toBeLessThan(extent * 0.25);
    expect(Math.abs((bounds.minY + bounds.maxY) / 2 - origin.y)).toBeLessThan(extent * 0.25);
  });

  test("the lake preset returns land followed by a water-coloured hole shape", () => {
    const shapes = generateIsland({ preset: "lake", seed: 3, origin });
    const water = shapes.findIndex((s) => s.fill === WATER);
    expect(water).toBeGreaterThan(0);
    expect(shapes[water - 1]!.fill).toBe(LAND);
    expect(shapes.slice(water).every((s) => s.fill === WATER)).toBe(true);
  });

  test("every anchor coordinate is finite", () => {
    for (const preset of ["island", "archipelago", "continent", "lake"] as const) {
      for (const shape of generateIsland({ preset, seed: 5, origin })) {
        for (const anchor of shape.anchors)
          expect(Object.values(anchor).every(Number.isFinite)).toBe(true);
      }
    }
  });
});
