import { describe, expect, test } from "bun:test";
import { MARKER_TYPES } from "../../core/map/markerTypes";
import { markerIconPaths } from "./markerIcons";

describe("markerIconPaths", () => {
  test("every type has at least one path starting with a move command", () => {
    for (const type of MARKER_TYPES) {
      const paths = markerIconPaths(type);
      expect(paths.length).toBeGreaterThan(0);
      for (const d of paths) expect(d.startsWith("M") || d.startsWith("m")).toBe(true);
    }
  });

  test("circles become arc paths", () => {
    expect(markerIconPaths("place").some((d) => d.includes("a3 3"))).toBe(true);
  });

  test("rects become closed paths", () => {
    expect(markerIconPaths("event").some((d) => d.endsWith("Z"))).toBe(true);
  });

  test("types have different icons", () => {
    const keys = MARKER_TYPES.map((type) => markerIconPaths(type).join("|"));
    expect(new Set(keys).size).toBe(MARKER_TYPES.length);
  });
});
