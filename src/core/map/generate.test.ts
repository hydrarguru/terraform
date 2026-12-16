import { describe, expect, test } from "bun:test";
import { shapeBounds } from "../geometry/bezier";
import { generateIsland } from "./generate";
import { PRESETS } from "./terrain";

const LAND = "#6a9a55";
const WATER = "#2c62a8";
const origin = { x: 1000, y: 2000 };
const strip = (shapes: ReturnType<typeof generateIsland>) =>
  shapes.map(({ id: _id, group, terrain, ...rest }) => ({
    ...rest,
    group: group && "",
    terrain,
  }));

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

  test("the lake preset makes water shapes to place on land, not land", () => {
    const shapes = generateIsland({ preset: "lake", seed: 3, origin });
    expect(shapes.length).toBeGreaterThan(0);
    expect(shapes.every((s) => s.role === "lake" && s.fill === WATER)).toBe(true);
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

describe("presets", () => {
  test.each(PRESETS)("%s preset produces land", (preset) => {
    const shapes = generateIsland({ preset, seed: 7, origin });
    expect(shapes.some((shape) => shape.fill === (preset === "lake" ? WATER : LAND))).toBe(true);
  });
});

describe("terrain grouping", () => {
  test("every generated shape shares one group and remembers its parameters", () => {
    const shapes = generateIsland({ preset: "bay", seed: 9, origin });
    const groups = new Set(shapes.map((shape) => shape.group));
    expect(groups.size).toBe(1);
    expect(shapes[0]!.terrain).toMatchObject({ preset: "bay", seed: 9, origin });
  });
});
