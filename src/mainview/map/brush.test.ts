import { expect, test } from "bun:test";
import { corner, emptyDocument } from "../../core/map/vector";
import { adjustBrush, extendBrush, finishBrush, startBrush } from "./brush";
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

const style = { source: "#123456", width: 4, opacity: 1 };
function squareDoc() {
  const doc = emptyDocument();
  doc.layers[0]!.shapes = [
    {
      id: "a",
      anchors: [corner(0, 0), corner(20, 0), corner(20, 20), corner(0, 20)],
      closed: true,
      fill: "#ffffff",
      stroke: null,
      strokeWidth: 1,
    },
  ];
  return doc;
}

test("a stroke needs a paintable selection", () => {
  expect(startBrush([], 1, style, { x: 5, y: 5 })).toBeUndefined();
});

test("a finished stroke paints the selection, skipping repeated points", () => {
  const doc = squareDoc();
  const brush = startBrush(["a"], 1, style, { x: 5, y: 5 })!;
  extendBrush(brush, { x: 5, y: 5 });
  extendBrush(brush, { x: 10, y: 5 });
  const painted = finishBrush(doc, brush, { x: 10, y: 5 });
  expect(painted.layers[0]!.shapes[0]!.paint).toEqual([
    {
      ...style,
      points: [
        { x: 5, y: 5 },
        { x: 10, y: 5 },
      ],
    },
  ]);
});

test("a cancelled stroke leaves the document unchanged", () => {
  const doc = squareDoc();
  const brush = startBrush(["a"], 1, style, { x: 5, y: 5 })!;
  extendBrush(brush, { x: 10, y: 5 });
  expect(finishBrush(doc, brush, null)).toBe(doc);
});
