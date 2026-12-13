import type { ChunkCoord } from "./camera";
import { PRESETS, type Preset } from "./terrain";

export type Chunk = { preset: Preset; seed: number; painted: boolean; heights: Uint8Array };
export type ChunkPayload = Omit<Chunk, "heights"> & { heights: string };
export type MapInfo = {
  chunkSize: number;
  seaLevel: number;
  seed: number;
  chunks: (ChunkCoord & { painted: boolean })[];
};

const BASE64_STEP = 0x8000;

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += BASE64_STEP) {
    binary += String.fromCharCode(...bytes.subarray(i, i + BASE64_STEP));
  }
  return btoa(binary);
}

export const base64ToBytes = (text: string): Uint8Array =>
  Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

export const toPayload = (chunk: Chunk): ChunkPayload => ({
  ...chunk,
  heights: bytesToBase64(chunk.heights),
});

export function fromPayload(payload: ChunkPayload, chunkSize: number): Chunk | null {
  const { preset, seed, painted } = payload;
  if (!PRESETS.includes(preset) || typeof seed !== "number" || typeof painted !== "boolean") {
    return null;
  }
  try {
    const heights = base64ToBytes(payload.heights);
    return heights.length === chunkSize * chunkSize ? { preset, seed, painted, heights } : null;
  } catch {
    return null;
  }
}

export const encodeChunk = (chunk: Chunk): string => JSON.stringify(toPayload(chunk));

export function decodeChunk(text: string, chunkSize: number): Chunk | null {
  try {
    return fromPayload(JSON.parse(text), chunkSize);
  } catch {
    return null;
  }
}
