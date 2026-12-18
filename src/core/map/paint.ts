import type { Bounds } from "../geometry/bezier";
import { simplifyPolyline } from "../geometry/simplify";
import type { PaintStroke } from "./vector";

const THINNING_PER_WIDTH = 1 / 8;

// shortcut: tests the stroke against the shape's bounding box, so a stroke in an empty corner of a
// concave shape is stored though the clip hides it; test against the outline if files grow from it.
export function crossesBounds({ points, width }: PaintStroke, bounds: Bounds) {
  const radius = width / 2;
  return points.some(({ x, y }, i) => {
    const previous = points[i - 1] ?? points[i]!;
    return (
      Math.max(previous.x, x) + radius >= bounds.minX &&
      Math.min(previous.x, x) - radius <= bounds.maxX &&
      Math.max(previous.y, y) + radius >= bounds.minY &&
      Math.min(previous.y, y) - radius <= bounds.maxY
    );
  });
}

export function thinStroke(stroke: PaintStroke): PaintStroke {
  const flat = simplifyPolyline(
    Float64Array.from(stroke.points.flatMap(({ x, y }) => [x, y])),
    stroke.width * THINNING_PER_WIDTH,
  );
  const points: PaintStroke["points"] = [];
  for (let i = 0; i < flat.length; i += 2) points.push({ x: flat[i]!, y: flat[i + 1]! });
  return { ...stroke, points };
}
