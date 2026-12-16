import { describe, expect, test } from "bun:test";
import { shapeBounds } from "../geometry/bezier";
import { createSea } from "./sea";
import { type MapDocument, type Shape, corner, emptyDocument } from "./vector";

const land = (x: number, y: number, side: number): Shape => ({
  id: `${x},${y}`,
  anchors: [corner(x, y), corner(x + side, y), corner(x + side, y + side), corner(x, y + side)],
  closed: true,
  fill: "#6a9a55",
  stroke: null,
  strokeWidth: 1,
});

const fallback = { minX: 0, minY: 0, maxX: 100, maxY: 100 };

describe("createSea", () => {
  test("covers every shape with a margin and is marked as sea", () => {
    const doc: MapDocument = emptyDocument();
    doc.layers[0]!.shapes = [land(0, 0, 100), land(300, 200, 100)];
    const sea = createSea(doc, fallback);
    const bounds = shapeBounds(sea);
    expect(sea.role).toBe("sea");
    expect(sea.stroke).toBeNull();
    expect(bounds.minX).toBeLessThan(0);
    expect(bounds.minY).toBeLessThan(0);
    expect(bounds.maxX).toBeGreaterThan(400);
    expect(bounds.maxY).toBeGreaterThan(300);
  });

  test("ignores an existing sea when sizing", () => {
    const doc: MapDocument = emptyDocument();
    const old = createSea(
      { layers: [{ ...doc.layers[0]!, shapes: [land(0, 0, 1000)] }] },
      fallback,
    );
    doc.layers[0]!.shapes = [old, land(0, 0, 100)];
    expect(shapeBounds(createSea(doc, fallback)).maxX).toBeLessThan(200);
  });

  test("uses the fallback area on an empty map", () => {
    const bounds = shapeBounds(createSea(emptyDocument(), fallback));
    expect(bounds.minX).toBeLessThan(0);
    expect(bounds.maxX).toBeGreaterThan(100);
  });

  test("can wrap only the given shapes", () => {
    const doc: MapDocument = emptyDocument();
    const near = land(0, 0, 100);
    doc.layers[0]!.shapes = [near, land(5000, 5000, 100)];
    const bounds = shapeBounds(createSea(doc, fallback, [near]));
    expect(bounds.maxX).toBeLessThan(500);
    expect(bounds.maxY).toBeLessThan(500);
  });
});
