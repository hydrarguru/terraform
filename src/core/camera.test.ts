import { describe, expect, test } from "bun:test";
import { MAX_VISIBLE_CHUNKS, chunkKey, clampZoom, parseChunkKey, visibleChunks } from "./camera";

const full = { width: 1920, height: 1080 };

describe("chunk keys", () => {
  test("round-trip negative coordinates", () => {
    expect(chunkKey({ x: -3, y: -7 })).toBe("-3_-7");
    expect(parseChunkKey("-3_-7")).toEqual({ x: -3, y: -7 });
  });

  test("malformed keys are rejected", () => {
    for (const key of ["a_b", "1", "1_2_3", "1.5_2", "", "_"]) {
      expect(parseChunkKey(key)).toBeNull();
    }
  });
});

describe("visibleChunks", () => {
  test("returns the chunks covering the viewport", () => {
    const result = visibleChunks({ x: 0, y: 0, zoom: 1 }, { width: 128, height: 64 }, 64);
    expect(result).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ]);
  });

  test("margin adds a ring of chunks", () => {
    const result = visibleChunks({ x: 0, y: 0, zoom: 1 }, { width: 10, height: 10 }, 64, 1);
    expect(result.length).toBe(9);
  });

  test("negative camera positions include negative chunks", () => {
    const result = visibleChunks({ x: -10, y: -10, zoom: 1 }, { width: 20, height: 20 }, 64);
    expect(result).toContainEqual({ x: -1, y: -1 });
    expect(result).toContainEqual({ x: 0, y: 0 });
  });

  test("count stays bounded at the clamped minimum zoom", () => {
    const zoom = clampZoom(0.0000001, full, 64);
    const result = visibleChunks({ x: 12345.5, y: -999.25, zoom }, full, 64);
    expect(result.length).toBeLessThanOrEqual(MAX_VISIBLE_CHUNKS);
    expect(result.length).toBeGreaterThan(1000);
  });

  test("a camera a million cells away returns a finite bounded list", () => {
    const zoom = clampZoom(0.0000001, full, 64);
    const result = visibleChunks({ x: 1_000_000, y: 1_000_000, zoom }, full, 64);
    expect(result.length).toBeLessThanOrEqual(MAX_VISIBLE_CHUNKS);
    expect(result.every((c) => Number.isFinite(c.x) && Number.isFinite(c.y))).toBe(true);
  });
});

describe("clampZoom", () => {
  test("caps the maximum zoom", () => {
    expect(clampZoom(1000, full, 64)).toBe(32);
  });
});
