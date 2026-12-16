import { describe, expect, test } from "bun:test";
import { previewSvg } from "./preview";
import { corner, emptyDocument } from "./vector";
import { serializeSvg } from "./svg";

const withShape = () => {
  const doc = emptyDocument();
  doc.layers[0]!.shapes.push({
    id: "a",
    anchors: [corner(10, 20), corner(110, 20), corner(110, 80)],
    closed: true,
    fill: "#ccc",
    stroke: "#000",
    strokeWidth: 2,
  });
  return serializeSvg(doc);
};

describe("previewSvg", () => {
  test("is null when there is no saved interior", () => {
    expect(previewSvg(null)).toBeNull();
  });

  test("is null when the interior has nothing drawn", () => {
    expect(previewSvg(serializeSvg(emptyDocument()))).toBeNull();
  });

  test("fits the viewBox around the drawn shapes", () => {
    expect(previewSvg(withShape())).toContain('viewBox="9 19 102 62"');
  });
});
