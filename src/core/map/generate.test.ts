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

describe("topography", () => {
  const base = { preset: "island" as const, seed: 1, origin };
  const contours = (shapes: ReturnType<typeof generateIsland>) =>
    shapes.filter((shape) => shape.role === "contour");

  test("is off by default", () => {
    const off = generateIsland({ ...base, topography: undefined });
    expect(strip(off)).toEqual(strip(generateIsland(base)));
    expect(contours(off)).toHaveLength(0);
  });

  test("adds bands after the land, in the same group, with distinct fills", () => {
    const shapes = generateIsland({ ...base, topography: 4 });
    const bands = contours(shapes);
    expect(bands.length).toBeGreaterThanOrEqual(2);
    const firstBand = shapes.indexOf(bands[0]!);
    expect(shapes.slice(firstBand).every((shape) => shape.role === "contour")).toBe(true);
    expect(new Set(shapes.map((shape) => shape.group)).size).toBe(1);
    expect(new Set(bands.map((shape) => shape.fill)).size).toBeGreaterThanOrEqual(2);
    expect(bands.some((shape) => shape.fill === LAND)).toBe(false);
  });

  test("bands sit inside the coast", () => {
    const shapes = generateIsland({ ...base, topography: 4 });
    const coast = shapeBounds(shapes[0]!);
    for (const band of contours(shapes)) {
      const bounds = shapeBounds(band);
      expect(bounds.minX).toBeGreaterThanOrEqual(coast.minX - 1);
      expect(bounds.maxX).toBeLessThanOrEqual(coast.maxX + 1);
      expect(bounds.minY).toBeGreaterThanOrEqual(coast.minY - 1);
      expect(bounds.maxY).toBeLessThanOrEqual(coast.maxY + 1);
    }
  });

  test("is deterministic and recorded in the terrain spec", () => {
    const a = generateIsland({ ...base, topography: 3 });
    const b = generateIsland({ ...base, topography: 3 });
    expect(strip(a)).toEqual(strip(b));
    expect(a[0]!.terrain!.topography).toBe(3);
  });

  test("the lake preset gets no bands", () => {
    const shapes = generateIsland({ preset: "lake", seed: 3, origin, topography: 4 });
    expect(contours(shapes)).toHaveLength(0);
  });

  test("a nearly flooded map still returns finite shapes", () => {
    const shapes = generateIsland({
      ...base,
      landAmount: -0.15,
      featureSize: 0.5,
      topography: 8,
    });
    for (const shape of shapes)
      for (const anchor of shape.anchors)
        expect(Object.values(anchor).every(Number.isFinite)).toBe(true);
  });
});
