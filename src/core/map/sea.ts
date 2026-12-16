import { type Bounds, shapeBounds } from "../geometry/bezier";
import { WATER_FILL } from "./generate";
import { type MapDocument, type Shape, corner, newId } from "./vector";

const MIN_MARGIN = 40;
const MARGIN_RATIO = 0.1;

function contentBounds(shapes: Shape[]): Bounds | null {
  const boxes = shapes
    .filter((shape) => shape.role !== "sea" && shape.anchors.length >= 2)
    .map(shapeBounds);
  if (boxes.length === 0) return null;
  return {
    minX: Math.min(...boxes.map((box) => box.minX)),
    minY: Math.min(...boxes.map((box) => box.minY)),
    maxX: Math.max(...boxes.map((box) => box.maxX)),
    maxY: Math.max(...boxes.map((box) => box.maxY)),
  };
}

export function createSea(doc: MapDocument, fallback: Bounds, around?: Shape[]): Shape {
  const box = contentBounds(around ?? doc.layers.flatMap((layer) => layer.shapes)) ?? fallback;
  const margin = Math.max(
    MIN_MARGIN,
    MARGIN_RATIO * Math.max(box.maxX - box.minX, box.maxY - box.minY),
  );
  const [left, top, right, bottom] = [
    box.minX - margin,
    box.minY - margin,
    box.maxX + margin,
    box.maxY + margin,
  ];
  return {
    id: newId(),
    anchors: [corner(left, top), corner(right, top), corner(right, bottom), corner(left, bottom)],
    closed: true,
    fill: WATER_FILL,
    stroke: null,
    strokeWidth: 0,
    role: "sea",
  };
}
