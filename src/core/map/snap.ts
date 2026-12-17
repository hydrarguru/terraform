import type { MapDocument } from "./vector";

type Point = { x: number; y: number };

export function snapToPaths(
  doc: MapDocument,
  point: Point,
  radius: number,
  ignoreShapeId?: string,
): Point {
  let nearest = point;
  let nearestDistance = Infinity;
  for (const layer of doc.layers) {
    if (!layer.visible || layer.locked) continue;
    for (const shape of layer.shapes) {
      if (shape.closed || shape.locked || shape.id === ignoreShapeId) continue;
      for (const { x, y } of shape.anchors) {
        const distance = Math.hypot(x - point.x, y - point.y);
        if (distance > radius || distance >= nearestDistance) continue;
        nearestDistance = distance;
        nearest = { x, y };
      }
    }
  }
  return nearest;
}
