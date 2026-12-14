import { describe, expect, test } from "bun:test";
import { assembleRegions } from "./rings";
import type { Point } from "./trace";

const square = (x: number, y: number, side: number, clockwise: boolean): Point[] => {
  const ring = [
    { x, y },
    { x: x + side, y },
    { x: x + side, y: y + side },
    { x, y: y + side },
  ];
  return clockwise ? ring : ring.reverse();
};

describe("assembleRegions", () => {
  test("attaches a hole to the land around it, and an island in that hole stays separate", () => {
    const land = square(0, 0, 100, true);
    const lake = square(20, 20, 60, false);
    const island = square(40, 40, 10, true);
    const regions = assembleRegions([land, lake, island]);
    expect(regions).toHaveLength(2);
    expect(regions.find((r) => r.outer === land)!.holes).toEqual([lake]);
    expect(regions.find((r) => r.outer === island)!.holes).toEqual([]);
  });

  test("a hole in an island belongs to the island, not the land beneath", () => {
    const land = square(0, 0, 100, true);
    const bay = square(10, 10, 80, false);
    const island = square(20, 20, 40, true);
    const pond = square(30, 30, 10, false);
    const regions = assembleRegions([land, bay, island, pond]);
    expect(regions.find((r) => r.outer === land)!.holes).toEqual([bay]);
    expect(regions.find((r) => r.outer === island)!.holes).toEqual([pond]);
  });
});
