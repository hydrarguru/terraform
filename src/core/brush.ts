import { CHUNK_SIZE } from "./terrain";

type Stroke = { cx: number; cy: number; radius: number; chunkSize?: number };

const clampHeight = (value: number) => Math.max(0, Math.min(255, Math.round(value)));

function forEachCellInRadius(
  { cx, cy, radius, chunkSize = CHUNK_SIZE }: Stroke,
  visit: (index: number, x: number, y: number, weight: number) => void,
) {
  const minY = Math.max(0, Math.floor(cy - radius));
  const maxY = Math.min(chunkSize - 1, Math.ceil(cy + radius));
  const minX = Math.max(0, Math.floor(cx - radius));
  const maxX = Math.min(chunkSize - 1, Math.ceil(cx + radius));
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const weight = 1 - Math.hypot(x - cx, y - cy) / radius;
      if (weight > 0) visit(y * chunkSize + x, x, y, weight);
    }
  }
}

export function paint(heights: Uint8Array, stroke: Stroke & { delta: number }): Uint8Array {
  const result = heights.slice();
  forEachCellInRadius(stroke, (index, _x, _y, weight) => {
    result[index] = clampHeight(heights[index]! + stroke.delta * weight);
  });
  return result;
}

export function smooth(heights: Uint8Array, stroke: Stroke): Uint8Array {
  const { chunkSize = CHUNK_SIZE } = stroke;
  const result = heights.slice();
  forEachCellInRadius(stroke, (index, x, y, weight) => {
    let sum = 0;
    let count = 0;
    for (let ny = Math.max(0, y - 1); ny <= Math.min(chunkSize - 1, y + 1); ny++) {
      for (let nx = Math.max(0, x - 1); nx <= Math.min(chunkSize - 1, x + 1); nx++) {
        sum += heights[ny * chunkSize + nx]!;
        count++;
      }
    }
    const current = heights[index]!;
    result[index] = clampHeight(current + (sum / count - current) * weight);
  });
  return result;
}
