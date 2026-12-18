import { expect, test } from "bun:test";
import { corner, emptyDocument, type Shape } from "./vector";
import { moveShape, paintShapes, transformShapes, stretchShapes } from "./ops";
import { parseSvg, serializeSvg } from "./svg";

const base: Shape = {
  id: "a",
  anchors: [corner(0, 0), corner(20, 0), corner(20, 20), corner(0, 20)],
  closed: true,
  fill: "#ffffff",
  stroke: null,
  strokeWidth: 1,
};
const ink = { source: "#123456", width: 4, opacity: 1, points: [{ x: 6, y: 8 }] };
const texture = {
  ...ink,
  source: { tile: "data:image/jpeg;base64,AA==", size: 96 },
  opacity: 0.35,
  points: [...ink.points, { x: 10, y: 15 }],
};
function fixture() {
  const doc = emptyDocument();
  const layer = doc.layers[0]!;
  layer.shapes = [
    base,
    { ...base, id: "b" },
    { ...base, id: "locked", locked: true },
    { ...base, id: "line", fill: null },
    { ...base, id: "other" },
  ];
  doc.layers.push({ ...layer, id: "hidden", visible: false, shapes: [{ ...base, id: "hidden" }] });
  return doc;
}
test("paint layers over only selected visible editable fills and survives SVG reload", () => {
  const doc = fixture();
  expect(paintShapes(doc, [], ink)).toBe(doc);
  const first = paintShapes(doc, ["a", "b", "locked", "line", "hidden"], ink);
  const second = paintShapes(first, ["a", "b"], texture);
  expect(first.layers[0]!.shapes[0]!.paint).toEqual([ink]);
  const svg = serializeSvg(second);
  expect(svg.match(/<pattern /g)).toHaveLength(1);
  expect(svg.match(/clip-path=/g)).toHaveLength(4);
  expect(parseSvg(svg).layers.flatMap((l) => l.shapes.map((s) => s.paint))).toEqual([
    [ink, texture],
    [ink, texture],
    undefined,
    undefined,
    undefined,
    undefined,
  ]);
  expect(
    parseSvg(svg.replace(texture.source.tile, "external")).layers[0]!.shapes[0]!.paint,
  ).toEqual([ink]);
  expect(
    parseSvg(svg.replaceAll('stroke-opacity="1"', 'stroke-opacity="2"')).layers[0]!.shapes[0]!
      .paint,
  ).toEqual([texture]);
});
test("paint follows shape edits", () => {
  const doc = fixture();
  doc.layers[0]!.shapes = [{ ...base, paint: [ink] }];
  expect(moveShape(doc.layers[0]!.shapes[0]!, 2, 3).paint![0]!.points).toEqual([{ x: 8, y: 11 }]);
  expect(transformShapes(doc, ["a"], { scale: 2 }).layers[0]!.shapes[0]!.paint).toEqual([
    { ...ink, width: 8, points: [{ x: 2, y: 6 }] },
  ]);
  expect(stretchShapes(doc, ["a"], "x", 0, 2).layers[0]!.shapes[0]!.paint![0]!.points).toEqual([
    { x: 12, y: 8 },
  ]);
});
test("a missed stroke leaves the document unchanged and a crossing stroke paints", () => {
  const doc = fixture();
  const outside = { ...ink, points: [{ x: -10, y: 10 }] };
  expect(paintShapes(doc, ["a"], outside)).toBe(doc);
  const crossing = { ...ink, points: [...outside.points, { x: 40, y: 10 }] };
  expect(paintShapes(doc, ["a"], crossing).layers[0]!.shapes[0]!.paint).toEqual([crossing]);
  expect(paintShapes(doc, ["a"], { ...ink, points: [] })).toBe(doc);
  doc.layers[0]!.locked = true;
  expect(paintShapes(doc, ["a"], ink)).toBe(doc);
});
test("a stored stroke keeps only the points that shape it", () => {
  const right = Array.from({ length: 41 }, (_, i) => ({ x: i * 0.5, y: 10 + (i % 2) * 0.1 }));
  const down = Array.from({ length: 20 }, (_, i) => ({ x: 20, y: 10.5 + i * 0.5 }));
  const wobbly = { ...ink, points: [...right, ...down] };
  const stored = paintShapes(fixture(), ["a"], wobbly).layers[0]!.shapes[0]!.paint![0]!;
  expect(stored.points).toEqual([
    { x: 0, y: 10 },
    { x: 20, y: 10 },
    { x: 20, y: 20 },
  ]);
});
