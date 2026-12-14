import { describe, expect, test } from "bun:test";
import {
  CHUNK_SIZE,
  DEFAULT_ROUGHNESS,
  DEFAULT_WARP,
  PRESETS,
  SEA_LEVEL,
  generateChunk,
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
    for (let row = 0; row < CHUNK_SIZE; row++) {
      expect(Math.abs(at(left, CHUNK_SIZE - 1, row) - at(right, 0, row))).toBeLessThan(8);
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
    expect(styled()).toEqual(styled(DEFAULT_ROUGHNESS, DEFAULT_WARP));
  });
});
