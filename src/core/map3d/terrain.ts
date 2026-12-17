import { type Bounds, shapeBounds } from "../geometry/bezier";
import { rasterise } from "../map/merge";
import { distanceFromOutside } from "../map/topography";
import type { MapDocument } from "../map/vector";

export type HeightField = {
  size: number;
  originX: number;
  originY: number;
  cell: number;
  heights: Float32Array;
};

export function landHeights(
  doc: MapDocument,
  peakRatio = 0.08,
  bounds?: Bounds,
): HeightField | null {
  const shapes = doc.layers
    .filter((layer) => layer.visible)
    .flatMap((layer) =>
      layer.shapes.filter(
        (shape) => shape.closed && shape.anchors.length >= 3 && shape.fill !== null,
      ),
    );
  const land = shapes.filter((shape) => !shape.role);
  if (!land.length) return null;
  const lakes = shapes.filter((shape) => shape.role === "lake");
  const { mask, size, originX, originY, cell, extent } = rasterise(land, lakes, bounds);
  const distances = distanceFromOutside(mask, size).map((distance) => Math.max(0, distance - 1));
  const deepest = distances.reduce((max, distance) => Math.max(max, distance), 0);
  const scale = deepest > 0 ? (Math.max(0, peakRatio) * extent) / deepest : 0;
  return {
    size,
    originX,
    originY,
    cell,
    heights: Float32Array.from(distances, (distance) => distance * scale),
  };
}

export function terrainMesh({ size, originX, originY, cell, heights }: HeightField) {
  const positions = new Float32Array(size * size * 3);
  const uvs = new Float32Array(size * size * 2);
  const indices = new Uint32Array(6 * (size - 1) ** 2);
  let index = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const vertex = y * size + x;
      positions[vertex * 3] = originX + x * cell;
      positions[vertex * 3 + 1] = heights[vertex]!;
      positions[vertex * 3 + 2] = originY + y * cell;
      uvs[vertex * 2] = x / (size - 1);
      uvs[vertex * 2 + 1] = y / (size - 1);
      if (x + 1 < size && y + 1 < size) {
        const below = vertex + size;
        indices.set([vertex, below, vertex + 1, vertex + 1, below, below + 1], index);
        index += 6;
      }
    }
  }
  return { positions, uvs, indices };
}

function worldBounds(doc: MapDocument): Bounds | null {
  const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const layer of doc.layers) {
    if (!layer.visible) continue;
    for (const shape of layer.shapes) {
      if (shape.anchors.length < 2) continue;
      const shapeBox = shapeBounds(shape);
      const pad = Math.max(1, shape.strokeWidth / 2);
      bounds.minX = Math.min(bounds.minX, shapeBox.minX - pad);
      bounds.minY = Math.min(bounds.minY, shapeBox.minY - pad);
      bounds.maxX = Math.max(bounds.maxX, shapeBox.maxX + pad);
      bounds.maxY = Math.max(bounds.maxY, shapeBox.maxY + pad);
    }
  }
  if (!Number.isFinite(bounds.minX)) return null;
  const half = Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY) / 2;
  const x = (bounds.minX + bounds.maxX) / 2;
  const y = (bounds.minY + bounds.maxY) / 2;
  return { minX: x - half, minY: y - half, maxX: x + half, maxY: y + half };
}

function flatField(bounds: Bounds): HeightField {
  const cell = Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY);
  return {
    size: 2,
    originX: bounds.minX,
    originY: bounds.minY,
    cell,
    heights: new Float32Array(4),
  };
}

export function worldHeightField(doc: MapDocument): HeightField | null {
  const bounds = worldBounds(doc);
  return bounds ? (landHeights(doc, undefined, bounds) ?? flatField(bounds)) : null;
}
