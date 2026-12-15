import { describe, expect, test } from "bun:test";
import { MARKER_TYPES, isMarkerType, nextMarkerType } from "./markerTypes";

describe("markerTypes", () => {
  test("lists the eight types in order without idea", () => {
    expect([...MARKER_TYPES]).toEqual([
      "place",
      "character",
      "faction",
      "event",
      "city",
      "castle",
      "port",
      "ruins",
    ]);
  });

  test("nextMarkerType steps forward and backward", () => {
    expect(nextMarkerType("place", 1)).toBe("character");
    expect(nextMarkerType("castle", -1)).toBe("city");
  });

  test("nextMarkerType wraps in both directions", () => {
    expect(nextMarkerType("ruins", 1)).toBe("place");
    expect(nextMarkerType("place", -1)).toBe("ruins");
  });

  test("isMarkerType rejects unknown values", () => {
    expect(isMarkerType("port")).toBe(true);
    expect(isMarkerType("idea")).toBe(false);
  });
});
