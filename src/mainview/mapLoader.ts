import { type ChunkCoord, chunkKey } from "../core/camera";
import type { ChunkPayload } from "../core/chunk";
import { LruCache } from "./chunkCache";

type Deps = {
  readChunks: (coords: ChunkCoord[]) => Promise<(ChunkPayload | null)[]>;
  capacity: number;
  onFetched?: (coord: ChunkCoord, chunk: ChunkPayload) => void;
};
const BATCH_SIZE = 64;

export function createMapLoader({ readChunks, capacity, onFetched }: Deps) {
  const cache = new LruCache<ChunkPayload | null>(capacity);
  const inFlight = new Set<string>();
  const listeners: (() => void)[] = [];
  const notify = () => listeners.forEach((listener) => listener());

  return {
    request(coords: ChunkCoord[]) {
      const missing = coords.filter((c) => !cache.has(chunkKey(c)) && !inFlight.has(chunkKey(c)));
      if (missing.length === 0) return;
      missing.forEach((c) => inFlight.add(chunkKey(c)));
      for (let start = 0; start < missing.length; start += BATCH_SIZE) {
        const batch = missing.slice(start, start + BATCH_SIZE);
        readChunks(batch)
          .then((results) =>
            results.forEach((chunk, i) => {
              if (chunk) onFetched?.(batch[i]!, chunk);
              cache.set(chunkKey(batch[i]!), chunk);
            }),
          )
          .catch(() => {})
          .finally(() => {
            batch.forEach((c) => inFlight.delete(chunkKey(c)));
            notify();
          });
      }
    },

    get: (coord: ChunkCoord) => cache.get(chunkKey(coord)) ?? undefined,

    put(coord: ChunkCoord, chunk: ChunkPayload | null) {
      cache.set(chunkKey(coord), chunk);
      notify();
    },

    onLoaded(listener: () => void) {
      listeners.push(listener);
    },
  };
}
