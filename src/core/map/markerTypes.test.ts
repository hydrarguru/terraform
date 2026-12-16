import { describe, expect, test } from "bun:test";
import { ENTRY_TYPES } from "../entries/entry";
import { MARKER_TYPES, isMarkerType, nextMarkerType } from "./markerTypes";

describe("markerTypes", () => {
  test("lists the sixteen entry types, then the interior types, without idea", () => {
    expect([...MARKER_TYPES]).toEqual([
      "place",
      "character",
      "faction",
      "event",
      "city",
      "castle",
      "port",
      "ruins",
      "village",
      "temple",
      "tavern",
      "dungeon",
      "battle",
      "mountain",
      "forest",
      "camp",
      "door",
      "stairs",
      "hearth",
      "bar",
    ]);
  });

  test("interior types are not entry types", () => {
    for (const type of ["door", "stairs", "hearth", "bar"])
      expect(ENTRY_TYPES).not.toContain(type as never);
    expect(ENTRY_TYPES).toContain("camp");
  });

  test("nextMarkerType steps forward and backward", () => {
    expect(nextMarkerType("place", 1)).toBe("character");
    expect(nextMarkerType("castle", -1)).toBe("city");
  });

  test("nextMarkerType wraps in both directions", () => {
    expect(nextMarkerType("bar", 1)).toBe("place");
    expect(nextMarkerType("place", -1)).toBe("bar");
  });

  test("isMarkerType rejects unknown values", () => {
    expect(isMarkerType("port")).toBe(true);
    expect(isMarkerType("idea")).toBe(false);
  });
});
