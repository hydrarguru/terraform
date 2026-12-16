import { shapeBounds } from "../geometry/bezier";
import { findMarker } from "./markers";
import { moveShape } from "./ops";
import { type MapDocument, type Marker, type Shape, newId } from "./vector";

export type Clip = { shapes: Shape[]; markers: Marker[] };

type Point = { x: number; y: number };

export function copyClip(doc: MapDocument, shapeIds: string[], markerIds: string[]): Clip | null {
  const shapes = doc.layers.flatMap((layer) =>
    layer.shapes.filter((shape) => shapeIds.includes(shape.id)),
  );
  const markers = markerIds.flatMap((id) => findMarker(doc, id)?.marker ?? []);
  if (shapes.length + markers.length === 0) return null;
  return structuredClone({ shapes, markers });
}

function clipCenter({ shapes, markers }: Clip): Point {
  const xs = [
    ...shapes.flatMap((shape) => [shapeBounds(shape).minX, shapeBounds(shape).maxX]),
    ...markers.map((m) => m.x),
  ];
  const ys = [
    ...shapes.flatMap((shape) => [shapeBounds(shape).minY, shapeBounds(shape).maxY]),
    ...markers.map((m) => m.y),
  ];
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
}

export function pasteClip(
  doc: MapDocument,
  layerId: string,
  clip: Clip,
  at: Point,
): { doc: MapDocument; shapeIds: string[]; markerIds: string[] } {
  const center = clipCenter(clip);
  const dx = at.x - center.x;
  const dy = at.y - center.y;
  const groups = new Map<string, string>();
  const regroup = (group: string) => groups.get(group) ?? groups.set(group, newId()).get(group)!;
  const shapes = clip.shapes.map((shape) => {
    const moved = moveShape(shape, dx, dy);
    return { ...moved, id: newId(), ...(shape.group && { group: regroup(shape.group) }) };
  });
  const markers = clip.markers.map((marker) => ({
    ...marker,
    id: newId(),
    x: marker.x + dx,
    y: marker.y + dy,
  }));
  const next = {
    ...doc,
    layers: doc.layers.map((layer) =>
      layer.id === layerId
        ? {
            ...layer,
            shapes: [...layer.shapes, ...shapes],
            markers: [...(layer.markers ?? []), ...markers],
          }
        : layer,
    ),
  };
  return { doc: next, shapeIds: shapes.map((s) => s.id), markerIds: markers.map((m) => m.id) };
}
