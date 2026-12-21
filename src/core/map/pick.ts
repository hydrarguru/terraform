import { type Bounds, hitShape, shapeBounds } from "../geometry/bezier";
import { expandToGroups, findShape, supportsMaterial, type AnchorPart } from "./ops";
import type { MapDocument, Shape } from "./vector";

export function pickShape(
  doc: MapDocument,
  candidateIds: string[],
  x: number,
  y: number,
  tolerance: number,
): string | null {
  const candidates = new Set(candidateIds);
  const topmost = (sea: boolean) => {
    for (let l = doc.layers.length - 1; l >= 0; l--) {
      const layer = doc.layers[l]!;
      if (!layer.visible || layer.locked) continue;
      for (let s = layer.shapes.length - 1; s >= 0; s--) {
        const shape = layer.shapes[s]!;
        const isSea = shape.role === "sea";
        if (isSea === sea && candidates.has(shape.id) && hitShape(shape, x, y, tolerance)) {
          return shape.id;
        }
      }
    }
    return null;
  };
  return topmost(false) ?? topmost(true);
}

type Target = { index: number; part: AnchorPart; x: number; y: number };

function nearest(targets: Target[], x: number, y: number, radius: number) {
  let best: { index: number; part: AnchorPart } | null = null;
  let bestDistance = radius;
  for (const target of targets) {
    const distance = Math.hypot(x - target.x, y - target.y);
    if (distance <= bestDistance) {
      best = { index: target.index, part: target.part };
      bestDistance = distance;
    }
  }
  return best;
}

export function pickAnchorPart(
  shape: Shape,
  x: number,
  y: number,
  radius: number,
): { index: number; part: AnchorPart } | null {
  const anchors: Target[] = shape.anchors.map((a, index) => ({
    index,
    part: "anchor",
    x: a.x,
    y: a.y,
  }));
  const handles: Target[] = shape.anchors.flatMap((a, index) => [
    ...(a.inX !== 0 || a.inY !== 0
      ? [{ index, part: "in" as const, x: a.x + a.inX, y: a.y + a.inY }]
      : []),
    ...(a.outX !== 0 || a.outY !== 0
      ? [{ index, part: "out" as const, x: a.x + a.outX, y: a.y + a.outY }]
      : []),
  ]);
  return nearest(anchors, x, y, radius) ?? nearest(handles, x, y, radius);
}

export const anchorsInRect = (shape: Shape, rect: Bounds): number[] =>
  shape.anchors.flatMap((anchor, index) =>
    anchor.x >= rect.minX && anchor.x <= rect.maxX && anchor.y >= rect.minY && anchor.y <= rect.maxY
      ? [index]
      : [],
  );

export function selectableIds(doc: MapDocument, candidateIds: string[]): string[] {
  const candidates = new Set(candidateIds);
  return doc.layers
    .filter((layer) => layer.visible && !layer.locked)
    .flatMap((layer) =>
      layer.shapes.filter((shape) => candidates.has(shape.id)).map((shape) => shape.id),
    );
}

export function shapeSelectionIds(doc: MapDocument, ids: string[]): string[] {
  const groupSources = ids.filter((id) => findShape(doc, id)?.shape.role !== "contour");
  return [...new Set([...ids, ...expandToGroups(doc, groupSources)])];
}

export function nearestShapeCenter(doc: MapDocument, from: { x: number; y: number }) {
  let best: { x: number; y: number } | null = null;
  let bestDistance = Infinity;
  for (const layer of doc.layers) {
    if (!layer.visible) continue;
    for (const shape of layer.shapes) {
      if (shape.role === "sea") continue;
      const { minX, minY, maxX, maxY } = shapeBounds(shape);
      const center = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
      const gap = Math.hypot(
        Math.max(minX - from.x, 0, from.x - maxX),
        Math.max(minY - from.y, 0, from.y - maxY),
      );
      const distance = gap * 1e6 + Math.hypot(center.x - from.x, center.y - from.y);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = center;
      }
    }
  }
  return best;
}

export function materialTargets(
  doc: MapDocument,
  selected: string[],
  hit: string | null,
  includeWalls = false,
): string[] {
  if (!hit) return [];
  return selectableIds(doc, selected.includes(hit) ? selected : [hit]).filter((id) => {
    const found = findShape(doc, id);
    return found && supportsMaterial(found.layer, found.shape, includeWalls);
  });
}
