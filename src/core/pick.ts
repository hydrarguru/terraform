import { hitShape } from "./bezier";
import type { AnchorPart } from "./ops";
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

export function selectableIds(doc: MapDocument, candidateIds: string[]): string[] {
  const candidates = new Set(candidateIds);
  return doc.layers
    .filter((layer) => layer.visible && !layer.locked)
    .flatMap((layer) =>
      layer.shapes.filter((shape) => candidates.has(shape.id)).map((shape) => shape.id),
    );
}
