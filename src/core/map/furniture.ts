import { copyClip, pasteClip } from "./clipboard";
import { hitShape } from "../geometry/bezier";
import type { Point } from "../geometry/trace";
import { FURNITURE_TYPES, furnitureShapes, TILE_SIZE, type FurnitureType } from "./interior";
import { markersInShapes, shiftMarkers } from "./markers";
import {
  addShape,
  findShape,
  moveShape,
  updateShape,
  removeShape,
  selectionBounds,
  selectionCenter,
  transformShapes,
} from "./ops";
import type { Layer, MapDocument } from "./vector";

export function placeFurniture(
  doc: MapDocument,
  layer: Layer | undefined,
  type: FurnitureType,
  point: Point,
  angle = 0,
) {
  if (!layer?.visible || layer.locked) return;
  const half = TILE_SIZE / 2;
  const shapes = furnitureShapes(type, { x: point.x - half, y: point.y - half }).map((shape) => ({
    ...shape,
    part: "detail" as const,
  }));
  const ids = shapes.map((shape) => shape.id);
  const added = shapes.reduce((next, shape) => addShape(next, layer.id, shape), doc);
  return { doc: transformShapes(added, ids, { angle }), ids };
}

export function furnitureIds(doc: MapDocument, id: string | null): string[] {
  const found = id && findShape(doc, id);
  if (!found || found.shape.part !== "detail" || !found.layer.visible || found.layer.locked)
    return [];
  const { shape, layer } = found;
  const type = shape.name?.trim().toLowerCase();
  if (!FURNITURE_TYPES.some((value) => value === type)) return [];
  const parts = [shape];
  if (shape.group && (type === "bed" || type === "chest" || type === "shelf")) {
    const detail = layer.shapes.find(
      (part) =>
        part !== shape &&
        part.group === shape.group &&
        part.name === shape.name &&
        part.closed === (type === "bed") &&
        part.anchors.every(({ x, y }) => hitShape(shape, x, y, 0.01)),
    );
    if (detail) parts.push(detail);
  }
  return parts.some((part) => part.locked) ? [] : parts.map((part) => part.id);
}

export function moveFurniture(doc: MapDocument, ids: string[], dx: number, dy: number) {
  const moved = ids.reduce(
    (next, id) => updateShape(next, id, (shape) => moveShape(shape, dx, dy)),
    doc,
  );
  return shiftMarkers(moved, markersInShapes(doc, ids), dx, dy);
}

export function duplicateFurniture(doc: MapDocument, selection: string | string[]) {
  const pieces = [...new Set([selection].flat())]
    .map((id) => furnitureIds(doc, id))
    .filter((ids) => ids.length);
  const bounds = selectionBounds(doc, pieces.flat());
  if (!bounds) return;
  const roots: string[] = [];
  const shapeIds: string[] = [];
  let next = doc;
  for (const ids of pieces) {
    const root = ids[0]!;
    const center = selectionCenter(doc, ids)!;
    const clip = copyClip(doc, ids, [])!;
    const copy = pasteClip(next, findShape(doc, root)!.layer.id, clip, {
      x: center.x + bounds.maxX - bounds.minX + 1,
      y: center.y,
    });
    roots.push(copy.shapeIds[clip.shapes.findIndex((shape) => shape.id === root)]!);
    shapeIds.push(...copy.shapeIds);
    next = copy.doc;
  }
  return { doc: next, roots, shapeIds };
}

export function deleteFurniture(doc: MapDocument, selection: string | string[]) {
  return [selection]
    .flat()
    .flatMap((id) => furnitureIds(doc, id))
    .reduce(removeShape, doc);
}

export const interiorLayerAt = (doc: MapDocument, { x, y }: Point) =>
  doc.layers.findLast(
    (layer) =>
      layer.visible &&
      !layer.locked &&
      layer.shapes.some((shape) => shape.part === "floor" && hitShape(shape, x, y, 0)),
  );
