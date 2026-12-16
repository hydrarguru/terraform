import { describe, expect, test } from "bun:test";
import {
  anchorsInRect,
  nearestShapeCenter,
  pickAnchorPart,
  pickShape,
  selectableIds,
} from "./pick";
import { type MapDocument, type Shape, corner } from "./vector";

const square = (id: string): Shape => ({
  id,
  anchors: [corner(0, 0), corner(10, 0), corner(10, 10), corner(0, 10)],
  closed: true,
  fill: "#fff",
  stroke: null,
  strokeWidth: 1,
});

const doc = (): MapDocument => ({
  layers: [
    { id: "bottom", name: "b", visible: true, locked: false, shapes: [square("low")] },
    { id: "top", name: "t", visible: true, locked: false, shapes: [square("high")] },
  ],
});

describe("pickShape", () => {
  test("the topmost shape wins", () => {
    expect(pickShape(doc(), ["low", "high"], 5, 5, 1)).toBe("high");
  });

  test("hidden and locked layers are skipped", () => {
    const d = doc();
    d.layers[1]!.locked = true;
    expect(pickShape(d, ["low", "high"], 5, 5, 1)).toBe("low");
    d.layers[0]!.visible = false;
    expect(pickShape(d, ["low", "high"], 5, 5, 1)).toBeNull();
  });

  test("returns null when nothing is within tolerance", () => {
    expect(pickShape(doc(), ["low", "high"], 50, 50, 1)).toBeNull();
  });

  test("only candidates are tested", () => {
    expect(pickShape(doc(), ["low"], 5, 5, 1)).toBe("low");
  });
});

describe("pickAnchorPart", () => {
  const shape = (): Shape => ({
    ...square("s"),
    anchors: [
      { x: 0, y: 0, inX: 0, inY: 0, outX: 0.5, outY: 0 },
      { x: 20, y: 0, inX: -6, inY: 0, outX: 6, outY: 0 },
    ],
  });

  test("prefers the anchor over an overlapping handle", () => {
    expect(pickAnchorPart(shape(), 0.2, 0, 2)).toEqual({ index: 0, part: "anchor" });
  });

  test("finds a handle away from its anchor", () => {
    expect(pickAnchorPart(shape(), 26, 0, 2)).toEqual({ index: 1, part: "out" });
    expect(pickAnchorPart(shape(), 14, 0, 2)).toEqual({ index: 1, part: "in" });
  });

  test("zero handles are not pickable and empty space returns null", () => {
    const plain = { ...shape(), anchors: [corner(0, 0), corner(20, 0)] };
    expect(pickAnchorPart(plain, 10, 10, 2)).toBeNull();
    expect(pickAnchorPart(plain, 0.1, 0, 2)).toEqual({ index: 0, part: "anchor" });
  });
});

describe("selectableIds", () => {
  test("keeps only candidates on visible, unlocked layers", () => {
    const d = doc();
    d.layers[1]!.locked = true;
    expect(selectableIds(d, ["low", "high", "ghost"])).toEqual(["low"]);
  });
});

describe("the sea sits behind everything", () => {
  test("land on a lower layer wins over a sea on a higher layer", () => {
    const d = doc();
    d.layers[1]!.shapes = [{ ...square("sea"), role: "sea" }];
    expect(pickShape(d, ["low", "sea"], 5, 5, 1)).toBe("low");
    expect(pickShape(d, ["sea"], 5, 5, 1)).toBe("sea");
  });
});

describe("nearestShapeCenter", () => {
  const far = (id: string): Shape => ({
    ...square(id),
    anchors: [corner(100, 0), corner(110, 0), corner(110, 10), corner(100, 10)],
  });

  test("returns the centre of the closest shape", () => {
    const d = doc();
    d.layers[1]!.shapes = [far("far")];
    expect(nearestShapeCenter(d, { x: 90, y: 5 })).toEqual({ x: 105, y: 5 });
    expect(nearestShapeCenter(d, { x: -20, y: 5 })).toEqual({ x: 5, y: 5 });
  });

  test("ignores the sea and hidden layers", () => {
    const d = doc();
    d.layers[1]!.shapes = [{ ...far("sea"), role: "sea" }];
    d.layers[0]!.visible = false;
    expect(nearestShapeCenter(d, { x: 0, y: 0 })).toBeNull();
  });
});

describe("anchorsInRect", () => {
  const shape: Shape = { ...square("r"), anchors: [corner(0, 0), corner(5, 5), corner(10, 10)] };

  test("returns the indices of anchors inside the rectangle", () => {
    expect(anchorsInRect(shape, { minX: -1, minY: -1, maxX: 6, maxY: 6 })).toEqual([0, 1]);
  });

  test("ignores handles that lie inside while their anchor is outside", () => {
    const handled = { ...shape, anchors: [{ ...corner(20, 20), outX: -18, outY: -18 }] };
    expect(anchorsInRect(handled, { minX: 0, minY: 0, maxX: 5, maxY: 5 })).toEqual([]);
  });

  test("returns nothing when the rectangle is empty of anchors", () => {
    expect(anchorsInRect(shape, { minX: 20, minY: 20, maxX: 30, maxY: 30 })).toEqual([]);
  });
});
