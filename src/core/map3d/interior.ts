import { ringArea } from "../geometry/trace";
import { DEFAULT_PROP_HEIGHT, PROP_HEIGHTS } from "../map/interior";
import { DETAILS_LAYER, FLOORS_LAYER, WALLS_LAYER } from "../map/ops";
import type { MapDocument, Shape } from "../map/vector";
import { outlinePoints, wallPieces, type Opening3D, type WallPiece } from "./walls";

export const WALL_HEIGHT = 14;
const SILL = 5;
const WINDOW_HEAD = 10;

export function interiorParts(doc: MapDocument) {
  const shapesOn = (name: string) =>
    doc.layers
      .filter((layer) => layer.visible && layer.name === name)
      .flatMap((layer) => layer.shapes);
  const isFilled = (shape: Shape) =>
    shape.closed && shape.fill !== null && shape.anchors.length >= 3;
  const floors = shapesOn(FLOORS_LAYER).filter(isFilled);
  const openings: Opening3D[] = [];
  const panes: WallPiece[] = [];
  const props: { shape: Shape; height: number }[] = [];
  for (const shape of shapesOn(DETAILS_LAYER).filter(isFilled)) {
    const name = shape.name?.trim().toLowerCase() ?? "";
    if (name === "door" || name === "window") {
      const polygon = outlinePoints(shape);
      if (ringArea(polygon) === 0) continue;
      const window = name === "window";
      const base = window ? SILL : 0;
      const top = window ? WINDOW_HEAD : WALL_HEIGHT;
      openings.push({ polygon, base, top });
      if (window) panes.push({ footprint: polygon, base, top });
    } else {
      props.push({ shape, height: PROP_HEIGHTS.get(name) ?? DEFAULT_PROP_HEIGHT });
    }
  }
  const walls = shapesOn(WALLS_LAYER).flatMap((shape) =>
    wallPieces([shape], openings, WALL_HEIGHT).map((piece) => ({ ...piece, color: shape.stroke! })),
  );
  return { floors, walls, props, panes };
}
