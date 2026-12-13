import { describe, expect, test } from "bun:test";
import { addableSlots, isAddableSlot, needsRegenerateConfirm } from "./chunkTools";
import { chunkKey } from "../core/camera";

describe("addableSlots", () => {
  test("returns the origin for an empty map", () => {
    expect(addableSlots([])).toEqual([{ x: 0, y: 0 }]);
  });

  test("returns only empty 4-neighbors without duplicates", () => {
    const slots = addableSlots([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ]);
    const keys = slots.map(chunkKey).sort();
    expect(keys).toEqual(["-1_0", "0_-1", "0_1", "1_-1", "1_1", "2_0"]);
  });

  test("includes negative neighbors", () => {
    expect(addableSlots([{ x: 0, y: 0 }]).some((c) => c.x === -1 && c.y === 0)).toBe(true);
  });
});

describe("isAddableSlot", () => {
  const keys = new Set(["0_0"]);

  test("is true for an empty slot next to a chunk", () => {
    expect(isAddableSlot({ x: 1, y: 0 }, keys)).toBe(true);
  });

  test("is false for diagonal, far or occupied slots", () => {
    expect(isAddableSlot({ x: 1, y: 1 }, keys)).toBe(false);
    expect(isAddableSlot({ x: 5, y: 5 }, keys)).toBe(false);
    expect(isAddableSlot({ x: 0, y: 0 }, keys)).toBe(false);
  });

  test("the origin is addable on an empty map only", () => {
    expect(isAddableSlot({ x: 0, y: 0 }, new Set())).toBe(true);
    expect(isAddableSlot({ x: 1, y: 0 }, new Set())).toBe(false);
  });
});

describe("needsRegenerateConfirm", () => {
  test("is true for painted chunks and false otherwise", () => {
    expect(needsRegenerateConfirm({ painted: true })).toBe(true);
    expect(needsRegenerateConfirm({ painted: false })).toBe(false);
  });
});
