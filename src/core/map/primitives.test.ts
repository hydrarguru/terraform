import { describe, expect, test } from "bun:test";
import { PRIMITIVE_KINDS, nextPrimitiveKind, primitiveAnchors } from "./primitives";

const from = { x: 0, y: 0 };
const to = { x: 10, y: 20 };

describe("primitiveAnchors", () => {
  test("square has the four corners of the dragged box", () => {
    const anchors = primitiveAnchors("square", from, to);
    expect(anchors.map((a) => [a.x, a.y])).toEqual([
      [0, 0],
      [10, 0],
      [10, 20],
      [0, 20],
    ]);
  });

  test("triangle has an apex at the top middle and a base along the bottom", () => {
    const anchors = primitiveAnchors("triangle", from, to);
    expect(anchors.map((a) => [a.x, a.y])).toEqual([
      [5, 0],
      [10, 20],
      [0, 20],
    ]);
  });

  test("circle has four smooth anchors on the box edges", () => {
    const anchors = primitiveAnchors("circle", from, to);
    expect(anchors.map((a) => [a.x, a.y])).toEqual([
      [5, 0],
      [10, 10],
      [5, 20],
      [0, 10],
    ]);
    expect(anchors.every((a) => a.outX !== 0 || a.outY !== 0)).toBe(true);
  });

  test("dragging up and left gives the same box as dragging down and right", () => {
    expect(primitiveAnchors("square", to, from)).toEqual(primitiveAnchors("square", from, to));
  });
});

describe("nextPrimitiveKind", () => {
  test("cycles forwards and backwards through every kind", () => {
    expect(nextPrimitiveKind("circle", 1)).toBe(PRIMITIVE_KINDS[1]);
    expect(nextPrimitiveKind("circle", -1)).toBe(PRIMITIVE_KINDS[PRIMITIVE_KINDS.length - 1]);
  });
});
