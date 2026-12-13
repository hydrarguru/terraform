import { describe, expect, test } from "bun:test";
import { paint, smooth } from "./brush";

const SIZE = 16;
const flat = (value: number) => new Uint8Array(SIZE * SIZE).fill(value);
const at = (heights: Uint8Array, cx: number, cy: number) => heights[cy * SIZE + cx]!;
const options = { chunkSize: SIZE };

describe("paint", () => {
  test("raises the center cell by delta", () => {
    const result = paint(flat(100), { cx: 8, cy: 8, radius: 4, delta: 20, ...options });
    expect(at(result, 8, 8)).toBe(120);
  });

  test("falls off with distance", () => {
    const result = paint(flat(100), { cx: 8, cy: 8, radius: 4, delta: 20, ...options });
    expect(at(result, 10, 8)).toBeGreaterThan(100);
    expect(at(result, 10, 8)).toBeLessThan(at(result, 8, 8));
  });

  test("does not touch cells outside the radius", () => {
    const result = paint(flat(100), { cx: 8, cy: 8, radius: 4, delta: 20, ...options });
    expect(at(result, 13, 8)).toBe(100);
    expect(at(result, 0, 0)).toBe(100);
  });

  test("clamps to 255 and to 0", () => {
    expect(at(paint(flat(250), { cx: 8, cy: 8, radius: 4, delta: 50, ...options }), 8, 8)).toBe(
      255,
    );
    expect(at(paint(flat(5), { cx: 8, cy: 8, radius: 4, delta: -50, ...options }), 8, 8)).toBe(0);
  });

  test("at a corner with a huge radius writes only in range", () => {
    const result = paint(flat(100), { cx: 0, cy: 0, radius: 100, delta: 10, ...options });
    expect(result.length).toBe(SIZE * SIZE);
    expect(at(result, 0, 0)).toBe(110);
  });

  test("does not mutate its input", () => {
    const input = flat(100);
    paint(input, { cx: 8, cy: 8, radius: 4, delta: 20, ...options });
    expect(input).toEqual(flat(100));
  });
});

describe("smooth", () => {
  test("moves a spike toward its neighbors average", () => {
    const input = flat(100);
    input[8 * SIZE + 8] = 200;
    const result = smooth(input, { cx: 8, cy: 8, radius: 4, ...options });
    expect(at(result, 8, 8)).toBeLessThan(200);
    expect(at(result, 8, 8)).toBeGreaterThan(100);
  });

  test("leaves a flat area unchanged", () => {
    expect(smooth(flat(100), { cx: 8, cy: 8, radius: 4, ...options })).toEqual(flat(100));
  });
});
