import { describe, expect, test } from "bun:test";
import { gridLines } from "./grid";

const view = { minX: 10, minY: 5, maxX: 70, maxY: 40 };

describe("gridLines", () => {
  test("returns spacing multiples inside the view", () => {
    expect(gridLines(view, 32, 1)).toEqual({ xs: [32, 64], ys: [32] });
  });

  test("returns nothing when lines would sit closer than the minimum on screen", () => {
    expect(gridLines(view, 32, 0.1)).toEqual({ xs: [], ys: [] });
  });
});
