import { shapeBounds } from "../geometry/bezier";
import { parseSvg } from "./svg";

export function previewSvg(text: string | null): string | null {
  if (text === null) return null;
  const doc = parseSvg(text);
  const shapes = doc.layers.flatMap((layer) => layer.shapes);
  const points = doc.layers.flatMap((layer) => layer.markers ?? []);
  if (shapes.length === 0 && points.length === 0) return null;
  const boxes = [
    ...shapes.map((shape) => {
      const { minX, minY, maxX, maxY } = shapeBounds(shape);
      const pad = shape.strokeWidth / 2;
      return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
    }),
    ...points.map(({ x, y }) => ({ minX: x, minY: y, maxX: x, maxY: y })),
  ];
  const minX = Math.min(...boxes.map((b) => b.minX));
  const minY = Math.min(...boxes.map((b) => b.minY));
  const maxX = Math.max(...boxes.map((b) => b.maxX));
  const maxY = Math.max(...boxes.map((b) => b.maxY));
  return text.replace("<svg ", `<svg viewBox="${minX} ${minY} ${maxX - minX} ${maxY - minY}" `);
}
