import { describe, expect, test } from "bun:test";
import { nextZoom } from "./zoom";

describe("nextZoom", () => {
  test("steps in and out by 10%", () => {
    expect(nextZoom(1, 1)).toBe(1.1);
    expect(nextZoom(1.1, -1)).toBe(1);
  });

  test("resets to 100% on step 0", () => {
    expect(nextZoom(1.7, 0)).toBe(1);
  });

  test("stays between 50% and 200%", () => {
    expect(nextZoom(2, 1)).toBe(2);
    expect(nextZoom(0.5, -1)).toBe(0.5);
  });
});
