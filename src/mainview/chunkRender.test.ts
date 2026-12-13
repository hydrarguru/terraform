import { describe, expect, test } from "bun:test";
import { heightColor, heightsToRgba, thumbnailRgba } from "./chunkRender";

describe("chunkRender", () => {
  test("heightColor is bluish below sea level and not above", () => {
    const [r, , b] = heightColor(40, 128);
    expect(b).toBeGreaterThan(r);
    const [landR, , landB] = heightColor(170, 128);
    expect(landR).toBeGreaterThan(landB);
  });

  test("heightsToRgba has four bytes per cell and opaque alpha", () => {
    const rgba = heightsToRgba(new Uint8Array(16).fill(200), 128);
    expect(rgba.length).toBe(64);
    expect(rgba.filter((_, i) => i % 4 === 3).every((a) => a === 255)).toBe(true);
  });

  test("thumbnailRgba is 8 by 8 and a uniform chunk gives a uniform thumbnail", () => {
    const rgba = thumbnailRgba(new Uint8Array(64 * 64).fill(200), 64, 128);
    expect(rgba.length).toBe(8 * 8 * 4);
    expect(new Set(Array.from(rgba)).size).toBeLessThanOrEqual(4);
  });
});
