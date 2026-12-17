import { expect, test } from "bun:test";
import {
  LINE_KINDS,
  LINE_PRESETS,
  isLineKind,
  lineStyle,
  nextLineKind,
  strokePasses,
} from "./lines";
import { type Shape, corner } from "./vector";

const shape: Shape = {
  id: "line",
  anchors: [corner(0, 0), corner(10, 0)],
  closed: false,
  fill: null,
  stroke: "#123456",
  strokeWidth: 2,
};

test("recognizes all six kinds and rejects unknown values", () => {
  expect(LINE_KINDS).toEqual(["road", "highway", "track", "trail", "river", "border"]);
  for (const kind of LINE_KINDS) expect(isLineKind(kind)).toBe(true);
  expect(isLineKind("railway")).toBe(false);
  expect(isLineKind(undefined)).toBe(false);
});

test("cycles in both directions and wraps at either end", () => {
  expect(nextLineKind("highway", 1)).toBe("track");
  expect(nextLineKind("highway", -1)).toBe("road");
  expect(nextLineKind("border", 1)).toBe("road");
  expect(nextLineKind("road", -1)).toBe("border");
});

test("styles only open, annotated shapes without a terrain role", () => {
  for (const line of LINE_KINDS) {
    expect(lineStyle({ ...shape, line })).toEqual(LINE_PRESETS[line]);
    expect(lineStyle({ ...shape, line })?.strokeWidth).toBeGreaterThan(0);
  }
  expect(lineStyle(shape)).toBeNull();
  expect(lineStyle({ ...shape, line: "road", closed: true })).toBeNull();
  expect(lineStyle({ ...shape, line: "road", role: "contour" })).toBeNull();
});

test("paints road casing under the editable core stroke", () => {
  expect(strokePasses({ ...shape, line: "road" }, 1)).toEqual([
    { color: "#5a4630", width: 3, dash: [] },
    { color: "#123456", width: 2, dash: [] },
  ]);
});

test("scales trail dashes with the stroke width and hides trails at low zoom", () => {
  const trail = { ...shape, line: "trail" as const };
  expect(strokePasses(trail, 1)).toEqual([{ color: "#123456", width: 2, dash: [2, 6] }]);
  expect(strokePasses(trail, 0.1)).toEqual([]);
});

test("keeps ordinary open strokes solid and respects an unset stroke", () => {
  expect(strokePasses(shape, 1)).toEqual([{ color: "#123456", width: 2, dash: [] }]);
  expect(strokePasses({ ...shape, line: "road", stroke: null }, 1)).toEqual([]);
});

test("keeps the casing visible around a one-pixel core at world zoom", () => {
  for (const line of ["road", "highway"] as const) {
    const [casing, core] = strokePasses({ ...shape, line }, 0.1);
    expect(core?.width).toBe(10);
    expect(casing?.width).toBeGreaterThanOrEqual(20);
  }
});

test("keeps the border's gaps wider than its round caps at world zoom", () => {
  const [border] = strokePasses({ ...shape, line: "border" }, 0.1);
  expect(border?.dash).toEqual([80, 30, 15, 30]);
  expect(border?.width).toBe(10);
});

test("keeps tracks and trails in the terrain texture even at coarse texture scales", () => {
  for (const line of ["track", "trail"] as const) {
    const minorPath = { ...shape, line };
    expect(strokePasses(minorPath, 0.1)).toEqual([]);
    const [stroke] = strokePasses(minorPath, 0.1, { showAllKinds: true });
    expect(stroke?.dash).toHaveLength(2);
  }
});
