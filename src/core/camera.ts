export type Camera = { x: number; y: number; zoom: number };
export type Viewport = { width: number; height: number };
export type ChunkCoord = { x: number; y: number };

export const MAX_VISIBLE_CHUNKS = 2500;
const MAX_ZOOM = 32;
const KEY_PATTERN = /^(-?\d+)_(-?\d+)$/;

export const chunkKey = ({ x, y }: ChunkCoord) => `${x}_${y}`;

export function parseChunkKey(key: string): ChunkCoord | null {
  const match = KEY_PATTERN.exec(key);
  return match ? { x: Number(match[1]), y: Number(match[2]) } : null;
}

export function minZoom({ width, height }: Viewport, chunkSize: number): number {
  const sum = width + height;
  const area = width * height;
  const chunksPerPixel = (-sum + Math.sqrt(sum * sum + area * (MAX_VISIBLE_CHUNKS - 4))) / area;
  return 1 / (chunksPerPixel * chunkSize);
}

export const clampZoom = (zoom: number, viewport: Viewport, chunkSize: number) =>
  Math.max(minZoom(viewport, chunkSize), Math.min(MAX_ZOOM, zoom));

export function visibleChunks(
  camera: Camera,
  { width, height }: Viewport,
  chunkSize: number,
  margin = 0,
): ChunkCoord[] {
  const firstX = Math.floor(camera.x / chunkSize) - margin;
  const lastX = Math.ceil((camera.x + width / camera.zoom) / chunkSize) - 1 + margin;
  const firstY = Math.floor(camera.y / chunkSize) - margin;
  const lastY = Math.ceil((camera.y + height / camera.zoom) / chunkSize) - 1 + margin;
  const chunks: ChunkCoord[] = [];
  for (let y = firstY; y <= lastY; y++) {
    for (let x = firstX; x <= lastX; x++) chunks.push({ x, y });
  }
  return chunks;
}
