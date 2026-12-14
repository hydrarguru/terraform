import { describe, expect, test } from "bun:test";
import {
  addLayer,
  addShape,
  deleteAnchor,
  findShape,
  moveAnchorPart,
  moveShape,
  removeLayer,
  removeShape,
  renameLayer,
  reorderLayer,
  setLayerFlag,
  updateShape,
} from "./ops";
import { type Shape, corner } from "./vector";
import type { MapDocument } from "./vector";

const shape = (id: string, closed = false): Shape => ({
  id,
  anchors: [corner(0, 0), corner(10, 0), corner(10, 10)],
  closed,
  fill: "#fff",
  stroke: "#000",
  strokeWidth: 1,
});

const doc = (): MapDocument => ({
  layers: [
    { id: "L1", name: "One", visible: true, locked: false, shapes: [shape("a"), shape("b")] },
    { id: "L2", name: "Two", visible: true, locked: false, shapes: [shape("c")] },
  ],
});

describe("shape ops", () => {
  test("addShape then removeShape restores an equal document", () => {
    const original = doc();
    const added = addShape(original, "L1", shape("z"));
    expect(findShape(added, "z")?.layer.id).toBe("L1");
    expect(removeShape(added, "z")).toEqual(original);
  });

  test("updateShape keeps the identity of every other shape and layer", () => {
    const original = doc();
    const updated = updateShape(original, "a", (s) => ({ ...s, fill: "#f00" }));
    expect(updated.layers[0]!.shapes[0]!.fill).toBe("#f00");
    expect(updated.layers[0]!.shapes[1]).toBe(original.layers[0]!.shapes[1]!);
    expect(updated.layers[1]).toBe(original.layers[1]!);
  });

  test("findShape returns null for unknown ids", () => {
    expect(findShape(doc(), "nope")).toBeNull();
  });

  test("moveShape translates every anchor and leaves handles alone", () => {
    const base = { ...shape("m"), anchors: [{ ...corner(1, 1), outX: 3, outY: 4 }, corner(5, 5)] };
    const moved = moveShape(base, 10, -1);
    expect(moved.anchors[0]).toEqual({ ...corner(11, 0), outX: 3, outY: 4 });
    expect(moved.anchors[1]).toEqual(corner(15, 4));
  });
});

describe("moveAnchorPart", () => {
  const symmetric = (): Shape => ({
    ...shape("s"),
    anchors: [{ x: 0, y: 0, inX: -2, inY: 0, outX: 2, outY: 0 }, corner(10, 0)],
  });

  test("moving the anchor keeps handle offsets", () => {
    const moved = moveAnchorPart(symmetric(), 0, "anchor", 5, 5);
    expect(moved.anchors[0]).toEqual({ x: 5, y: 5, inX: -2, inY: 0, outX: 2, outY: 0 });
  });

  test("moving a handle mirrors the other only when it was symmetric", () => {
    const moved = moveAnchorPart(symmetric(), 0, "out", 0, 4);
    expect(moved.anchors[0]).toMatchObject({ outX: 0, outY: 4, inX: -0, inY: -4 });
    const asymmetric = {
      ...symmetric(),
      anchors: [{ x: 0, y: 0, inX: -1, inY: 0, outX: 2, outY: 0 }, corner(10, 0)],
    };
    expect(moveAnchorPart(asymmetric, 0, "out", 0, 4).anchors[0]).toMatchObject({
      inX: -1,
      inY: 0,
    });
  });

  test("dragging a handle out of a corner does not create a mirrored handle", () => {
    const moved = moveAnchorPart(shape("k"), 1, "out", 14, 0);
    expect(moved.anchors[1]).toMatchObject({ outX: 4, outY: 0, inX: 0, inY: 0 });
  });
});

describe("deleteAnchor", () => {
  test("returns null when fewer than 2 anchors would remain", () => {
    const two = { ...shape("t"), anchors: [corner(0, 0), corner(1, 1)] };
    expect(deleteAnchor(two, 0)).toBeNull();
  });

  test("a closed shape that drops below 3 anchors becomes open", () => {
    const result = deleteAnchor(shape("c", true), 1)!;
    expect(result.anchors.length).toBe(2);
    expect(result.closed).toBe(false);
  });
});

describe("layer ops", () => {
  test("addLayer appends a visible unlocked layer", () => {
    const next = addLayer(doc(), "Rivers");
    expect(next.layers.at(-1)).toMatchObject({
      name: "Rivers",
      visible: true,
      locked: false,
      shapes: [],
    });
  });

  test("renameLayer and setLayerFlag change one layer", () => {
    const original = doc();
    const next = setLayerFlag(renameLayer(original, "L1", "Land"), "L1", "locked", true);
    expect(next.layers[0]).toMatchObject({ name: "Land", locked: true });
    expect(next.layers[1]).toBe(original.layers[1]!);
  });

  test("reorderLayer clamps toIndex", () => {
    expect(reorderLayer(doc(), "L1", 99).layers.map((l) => l.id)).toEqual(["L2", "L1"]);
    expect(reorderLayer(doc(), "L2", -5).layers.map((l) => l.id)).toEqual(["L2", "L1"]);
  });

  test("removeLayer on the last layer is a no-op", () => {
    const single = { layers: [doc().layers[0]!] };
    expect(removeLayer(single, "L1")).toBe(single);
    expect(removeLayer(doc(), "L1").layers.map((l) => l.id)).toEqual(["L2"]);
  });
});
