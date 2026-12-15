import { describe, expect, test } from "bun:test";
import { shade, toScreen } from "./globe";

describe("globe projection", () => {
  test("a quarter turn brings a side point to the front and hides the opposite side", () => {
    expect(toScreen({ x: -1, y: 0, z: 0 }, Math.PI / 2).z).toBeGreaterThan(0);
    expect(toScreen({ x: 1, y: 0, z: 0 }, Math.PI / 2).z).toBeLessThan(0);
  });

  test("points stay on the sphere", () => {
    const { x, y, z } = toScreen({ x: 0.48, y: 0.6, z: 0.64 }, 1.3);
    expect(x * x + y * y + z * z).toBeCloseTo(1);
  });
});

describe("shade", () => {
  test("keeps the colour at zero", () => {
    expect(shade("#6a9a55", 0)).toBe("rgb(106 154 85)");
  });

  test("lightens toward white for positive amounts", () => {
    expect(shade("#000000", 0.5)).toBe("rgb(128 128 128)");
  });

  test("darkens toward black for negative amounts", () => {
    expect(shade("#ffffff", -1)).toBe("rgb(0 0 0)");
  });
});
