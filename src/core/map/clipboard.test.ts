import { describe, expect, test } from "bun:test";
import { copyClip, pasteClip } from "./clipboard";
import { type MapDocument, type Shape, corner } from "./vector";

const square = (id: string, group?: string): Shape => ({
  id,
  anchors: [corner(0, 0), corner(10, 0), corner(10, 10), corner(0, 10)],
  closed: true,
  fill: "#fff",
  stroke: null,
  strokeWidth: 0,
  ...(group && { group }),
});

const docWith = (): MapDocument => ({
  layers: [
    {
      id: "a",
      name: "A",
      visible: true,
      locked: false,
      shapes: [square("s1", "g"), square("s2", "g")],
      markers: [{ id: "m1", x: 5, y: 5, label: "Inn" }],
    },
    { id: "b", name: "B", visible: true, locked: false, shapes: [] },
  ],
});

describe("clipboard", () => {
  test("copyClip returns null when nothing is selected", () => {
    expect(copyClip(docWith(), [], [])).toBeNull();
  });

  test("pasteClip centres the clip on the target with fresh ids and a fresh group", () => {
    const clip = copyClip(docWith(), ["s1", "s2"], ["m1"])!;
    const pasted = pasteClip(docWith(), "b", clip, { x: 100, y: 100 });
    const shapes = pasted.doc.layers[1]!.shapes;
    expect(shapes).toHaveLength(2);
    expect(shapes.map((shape) => shape.id)).not.toContain("s1");
    expect(shapes[0]!.group).toBeDefined();
    expect(shapes[0]!.group).not.toBe("g");
    expect(shapes[0]!.group).toBe(shapes[1]!.group);
    expect(shapes[0]!.anchors[0]).toMatchObject({ x: 95, y: 95 });
    expect(pasted.doc.layers[1]!.markers![0]).toMatchObject({ x: 100, y: 100, label: "Inn" });
    expect(pasted.doc.layers[1]!.markers![0]!.id).not.toBe("m1");
    expect(pasted.shapeIds).toEqual(shapes.map((shape) => shape.id));
  });

  test("a clip pastes repeatedly without sharing ids", () => {
    const clip = copyClip(docWith(), ["s1"], [])!;
    const once = pasteClip(docWith(), "b", clip, { x: 0, y: 0 });
    const twice = pasteClip(once.doc, "b", clip, { x: 0, y: 0 });
    expect(new Set(twice.doc.layers[1]!.shapes.map((shape) => shape.id)).size).toBe(2);
  });
});
