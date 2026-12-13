import { type ChunkCoord, chunkKey } from "../core/camera";

const NEIGHBOR_OFFSETS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

export function isAddableSlot(coord: ChunkCoord, existing: Set<string>): boolean {
  if (existing.size === 0) return coord.x === 0 && coord.y === 0;
  if (existing.has(chunkKey(coord))) return false;
  return NEIGHBOR_OFFSETS.some(([dx, dy]) =>
    existing.has(chunkKey({ x: coord.x + dx, y: coord.y + dy })),
  );
}

export function addableSlots(chunks: ChunkCoord[]): ChunkCoord[] {
  if (chunks.length === 0) return [{ x: 0, y: 0 }];
  const existing = new Set(chunks.map(chunkKey));
  const slots = new Map<string, ChunkCoord>();
  for (const { x, y } of chunks) {
    for (const [dx, dy] of NEIGHBOR_OFFSETS) {
      const slot = { x: x + dx, y: y + dy };
      if (!existing.has(chunkKey(slot))) slots.set(chunkKey(slot), slot);
    }
  }
  return [...slots.values()];
}

export const needsRegenerateConfirm = (chunk: { painted: boolean }) => chunk.painted;
