import type { Point } from "../../core/geometry/trace";
import { paintShapes } from "../../core/map/ops";
import type { MapDocument, PaintStroke } from "../../core/map/vector";

export type Brush = { ids: Set<string>; stroke: PaintStroke; pointer: number };

export function startBrush(
  ids: string[],
  pointer: number,
  style: Omit<PaintStroke, "points">,
  point: Point,
): Brush | undefined {
  if (ids.length === 0) return undefined;
  return { ids: new Set(ids), pointer, stroke: { ...style, points: [point] } };
}

export function extendBrush({ stroke }: Brush, point: Point) {
  const last = stroke.points.at(-1)!;
  if (last.x !== point.x || last.y !== point.y) stroke.points.push(point);
}

export function finishBrush(doc: MapDocument, brush: Brush, end: Point | null) {
  if (!end) return doc;
  extendBrush(brush, end);
  return paintShapes(doc, [...brush.ids], brush.stroke);
}

export function adjustBrush(
  diameter: number,
  opacity: number,
  event: Pick<WheelEvent, "deltaX" | "deltaY" | "deltaMode" | "shiftKey">,
  height: number,
) {
  const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1;
  if (event.shiftKey) {
    const delta = (event.deltaY || event.deltaX) * units;
    return { diameter, opacity: Math.min(100, Math.max(1, opacity - delta / 10)) };
  }
  return {
    diameter: Math.min(512, Math.max(2, diameter * Math.exp(-event.deltaY * units * 0.003))),
    opacity,
  };
}
