import { describe, expect, test } from "bun:test";
import {
  CHUNK_SIZE,
  DEFAULT_STYLE,
  METHODS,
  PRESETS,
  SEA_LEVEL,
  generateChunk,
  type TerrainStyle,
} from "./terrain";

const chunk = (preset: (typeof PRESETS)[number], seed = 1, x = 0, y = 0) =>
  generateChunk({ x, y, seed, preset });

const at = (heights: Uint8Array, cx: number, cy: number) => heights[cy * CHUNK_SIZE + cx]!;

describe("generateChunk", () => {
  test("same params give identical heights", () => {
    expect(chunk("island")).toEqual(chunk("island"));
  });

  test("different seed changes heights", () => {
    const a = chunk("continent", 1);
    const b = chunk("continent", 2);
    expect(a.some((value, i) => value !== b[i])).toBe(true);
  });

  test("heights length is chunkSize squared", () => {
    expect(generateChunk({ x: 0, y: 0, seed: 1, preset: "island", chunkSize: 16 }).length).toBe(
      256,
    );
  });

  test("continent chunks match along a shared border", () => {
    const left = chunk("continent", 3, 0, 0);
    const right = chunk("continent", 3, 1, 0);
    let steepestInterior = 0;
    for (let row = 0; row < CHUNK_SIZE; row++) {
      for (let column = 1; column < CHUNK_SIZE; column++) {
        steepestInterior = Math.max(
          steepestInterior,
          Math.abs(at(left, column, row) - at(left, column - 1, row)),
        );
      }
    }
    for (let row = 0; row < CHUNK_SIZE; row++) {
      const seam = Math.abs(at(left, CHUNK_SIZE - 1, row) - at(right, 0, row));
      expect(seam).toBeLessThanOrEqual(steepestInterior);
    }
  });

  test("island edge cells are below sea level", () => {
    for (let seed = 1; seed <= 5; seed++) {
      const heights = chunk("island", seed);
      for (let i = 0; i < CHUNK_SIZE; i++) {
        for (const value of [
          at(heights, i, 0),
          at(heights, i, CHUNK_SIZE - 1),
          at(heights, 0, i),
          at(heights, CHUNK_SIZE - 1, i),
        ]) {
          expect(value).toBeLessThan(SEA_LEVEL);
        }
      }
    }
  });

  test("island center is above sea level", () => {
    for (let seed = 1; seed <= 5; seed++) {
      expect(at(chunk("island", seed), CHUNK_SIZE / 2, CHUNK_SIZE / 2)).toBeGreaterThan(SEA_LEVEL);
    }
  });

  test("lake center is above sea level, so the water body is traced from it", () => {
    for (let seed = 1; seed <= 5; seed++) {
      expect(at(chunk("lake", seed), CHUNK_SIZE / 2, CHUNK_SIZE / 2)).toBeGreaterThan(SEA_LEVEL);
    }
  });

  test("archipelago has both land and sea cells", () => {
    const heights = chunk("archipelago");
    expect(heights.some((v) => v > SEA_LEVEL)).toBe(true);
    expect(heights.some((v) => v < SEA_LEVEL)).toBe(true);
  });
});

describe("generateChunk style", () => {
  const styled = (roughness?: number, warp?: number) =>
    generateChunk({ x: 0, y: 0, seed: 4, preset: "continent", roughness, warp });
  const differs = (a: Uint8Array, b: Uint8Array) => a.some((value, i) => value !== b[i]);

  test("higher roughness changes heights", () => {
    expect(differs(styled(0.3), styled(0.7))).toBe(true);
  });

  test("warp changes heights", () => {
    expect(differs(styled(undefined, 0), styled(undefined, 0.6))).toBe(true);
  });

  test("omitted style equals the defaults", () => {
    expect(styled()).toEqual(styled(DEFAULT_STYLE.roughness, DEFAULT_STYLE.warp));
  });
});

describe("generateChunk methods and sliders", () => {
  const SIZE = 128;
  const make = (style: Partial<TerrainStyle>, preset: (typeof PRESETS)[number] = "island") =>
    generateChunk({ x: 0, y: 0, seed: 5, preset, chunkSize: SIZE, ...style });
  const landCells = (heights: Uint8Array) => heights.filter((value) => value >= SEA_LEVEL).length;
  const differs = (a: Uint8Array, b: Uint8Array) => a.some((value, i) => value !== b[i]);

  for (const method of METHODS) {
    test(`${method} is deterministic and produces land and water`, () => {
      const heights = make({ method });
      expect(make({ method })).toEqual(heights);
      expect(landCells(heights)).toBeGreaterThan(0);
      expect(landCells(heights)).toBeLessThan(heights.length);
    });

    test(`${method} responds to seed`, () => {
      expect(
        differs(
          make({ method }),
          generateChunk({ x: 0, y: 0, seed: 6, preset: "island", chunkSize: SIZE, method }),
        ),
      ).toBe(true);
    });

    test(`${method} responds to feature size`, () => {
      expect(differs(make({ method, featureSize: 0.6 }), make({ method, featureSize: 1.6 }))).toBe(
        true,
      );
    });

    test(`${method} keeps island borders below sea level at max land amount`, () => {
      const heights = make({ method, landAmount: 0.15 });
      for (let i = 0; i < SIZE; i++) {
        for (const index of [i, (SIZE - 1) * SIZE + i, i * SIZE, i * SIZE + SIZE - 1]) {
          expect(heights[index]!).toBeLessThan(SEA_LEVEL);
        }
      }
    });
  }

  test("methods produce different terrain", () => {
    expect(differs(make({ method: "noise" }), make({ method: "voronoi" }))).toBe(true);
    expect(differs(make({ method: "noise" }), make({ method: "cellular" }))).toBe(true);
    expect(differs(make({ method: "voronoi" }), make({ method: "cellular" }))).toBe(true);
  });

  test("land amount moves the amount of land", () => {
    expect(landCells(make({ landAmount: 0.12 }))).toBeGreaterThan(
      landCells(make({ landAmount: 0 })),
    );
    expect(landCells(make({ landAmount: -0.12 }))).toBeLessThan(landCells(make({ landAmount: 0 })));
  });

  test("clustering makes land density vary more across a large archipelago", () => {
    const BLOCKS = 4;
    const densityVariance = (clustering: number) => {
      const size = 512;
      const heights = generateChunk({
        x: 0,
        y: 0,
        seed: 3,
        preset: "archipelago",
        chunkSize: size,
        clustering,
      });
      const block = size / BLOCKS;
      const densities: number[] = [];
      for (let by = 0; by < BLOCKS; by++) {
        for (let bx = 0; bx < BLOCKS; bx++) {
          let land = 0;
          for (let y = by * block; y < (by + 1) * block; y++) {
            for (let x = bx * block; x < (bx + 1) * block; x++) {
              if (heights[y * size + x]! >= SEA_LEVEL) land++;
            }
          }
          densities.push(land / (block * block));
        }
      }
      const mean = densities.reduce((sum, value) => sum + value, 0) / densities.length;
      return densities.reduce((sum, value) => sum + (value - mean) ** 2, 0) / densities.length;
    };
    expect(densityVariance(1)).toBeGreaterThan(densityVariance(0));
  });
});
