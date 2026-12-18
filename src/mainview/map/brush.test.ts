import { expect, test } from "bun:test";
import { adjustBrush } from "./brush";
const scroll = { deltaX: 0, deltaY: 100, deltaMode: 0, shiftKey: true };
test("Shift adjusts opacity with either wheel axis and preserves size", () => {
  const adjusted = adjustBrush(48, 100, scroll, 700);
  expect(adjusted.diameter).toBe(48);
  expect(adjusted.opacity).toBeLessThan(100);
  expect(adjustBrush(48, 100, { ...scroll, deltaX: 100, deltaY: 0 }, 700)).toEqual(adjusted);
  expect(adjustBrush(48, 1, scroll, 700).opacity).toBe(1);
  expect(adjustBrush(48, 99, { ...scroll, deltaY: -1, deltaMode: 2 }, 700).opacity).toBe(100);
  expect(adjustBrush(48, 50, { ...scroll, deltaY: 1 }, 700).opacity).toBeLessThan(50);
});
test("ordinary wheel resizes only the brush within limits", () => {
  const wheel = { ...scroll, shiftKey: false, deltaMode: 1 };
  expect(adjustBrush(48, 40, wheel, 700)).toEqual({ diameter: 2, opacity: 40 });
  expect(adjustBrush(48, 40, { ...wheel, deltaY: -100 }, 700)).toEqual({
    diameter: 512,
    opacity: 40,
  });
  expect(adjustBrush(48, 40, { ...wheel, deltaY: -1 }, 700).diameter).toBeGreaterThan(48);
});
