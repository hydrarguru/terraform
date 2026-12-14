import { type Layer, type MapDocument, type Shape, newId } from "./vector";

export type AnchorPart = "anchor" | "in" | "out";

const mapLayer = (
  doc: MapDocument,
  layerId: string,
  change: (layer: Layer) => Layer,
): MapDocument => ({
  layers: doc.layers.map((layer) => (layer.id === layerId ? change(layer) : layer)),
});

export function findShape(
  doc: MapDocument,
  shapeId: string,
): { layer: Layer; shape: Shape } | null {
  for (const layer of doc.layers) {
    const shape = layer.shapes.find((candidate) => candidate.id === shapeId);
    if (shape) return { layer, shape };
  }
  return null;
}

export const addShape = (doc: MapDocument, layerId: string, shape: Shape): MapDocument =>
  mapLayer(doc, layerId, (layer) => ({ ...layer, shapes: [...layer.shapes, shape] }));

export function removeShape(doc: MapDocument, shapeId: string): MapDocument {
  const found = findShape(doc, shapeId);
  if (!found) return doc;
  return mapLayer(doc, found.layer.id, (layer) => ({
    ...layer,
    shapes: layer.shapes.filter((shape) => shape.id !== shapeId),
  }));
}

export function updateShape(
  doc: MapDocument,
  shapeId: string,
  change: (shape: Shape) => Shape,
): MapDocument {
  const found = findShape(doc, shapeId);
  if (!found) return doc;
  return mapLayer(doc, found.layer.id, (layer) => ({
    ...layer,
    shapes: layer.shapes.map((shape) => (shape.id === shapeId ? change(shape) : shape)),
  }));
}

export const moveShape = (shape: Shape, dx: number, dy: number): Shape => ({
  ...shape,
  anchors: shape.anchors.map((anchor) => ({ ...anchor, x: anchor.x + dx, y: anchor.y + dy })),
});

export function moveAnchorPart(
  shape: Shape,
  index: number,
  part: AnchorPart,
  x: number,
  y: number,
): Shape {
  const anchors = shape.anchors.map((anchor, i) => {
    if (i !== index) return anchor;
    if (part === "anchor") return { ...anchor, x, y };
    const offsetX = x - anchor.x;
    const offsetY = y - anchor.y;
    const wasSymmetric =
      anchor.inX === -anchor.outX &&
      anchor.inY === -anchor.outY &&
      (anchor.outX !== 0 || anchor.outY !== 0);
    if (part === "out") {
      return wasSymmetric
        ? { ...anchor, outX: offsetX, outY: offsetY, inX: -offsetX, inY: -offsetY }
        : { ...anchor, outX: offsetX, outY: offsetY };
    }
    return wasSymmetric
      ? { ...anchor, inX: offsetX, inY: offsetY, outX: -offsetX, outY: -offsetY }
      : { ...anchor, inX: offsetX, inY: offsetY };
  });
  return { ...shape, anchors };
}

export function deleteAnchor(shape: Shape, index: number): Shape | null {
  const anchors = shape.anchors.filter((_, i) => i !== index);
  if (anchors.length < 2) return null;
  return { ...shape, anchors, closed: shape.closed && anchors.length >= 3 };
}

export const addLayer = (doc: MapDocument, name: string): MapDocument => ({
  layers: [...doc.layers, { id: newId(), name, visible: true, locked: false, shapes: [] }],
});

export const renameLayer = (doc: MapDocument, layerId: string, name: string): MapDocument =>
  mapLayer(doc, layerId, (layer) => ({ ...layer, name }));

export const setLayerFlag = (
  doc: MapDocument,
  layerId: string,
  flag: "visible" | "locked",
  value: boolean,
): MapDocument => mapLayer(doc, layerId, (layer) => ({ ...layer, [flag]: value }));

export function reorderLayer(doc: MapDocument, layerId: string, toIndex: number): MapDocument {
  const from = doc.layers.findIndex((layer) => layer.id === layerId);
  if (from === -1) return doc;
  const layers = doc.layers.slice();
  const [moved] = layers.splice(from, 1);
  layers.splice(Math.max(0, Math.min(layers.length, toIndex)), 0, moved!);
  return { layers };
}

export function removeLayer(doc: MapDocument, layerId: string): MapDocument {
  if (doc.layers.length <= 1 || !doc.layers.some((layer) => layer.id === layerId)) return doc;
  return { layers: doc.layers.filter((layer) => layer.id !== layerId) };
}
