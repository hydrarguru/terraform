import type { Bounds } from "./bezier";

export type Camera = { x: number; y: number; zoom: number };
export type Viewport = { width: number; height: number };

export const MIN_ZOOM = 1 / 4096;
export const MAX_ZOOM = 256;

export const screenToWorld = (camera: Camera, sx: number, sy: number) => ({
  x: camera.x + sx / camera.zoom,
  y: camera.y + sy / camera.zoom,
});

export const worldToScreen = (camera: Camera, wx: number, wy: number) => ({
  x: (wx - camera.x) * camera.zoom,
  y: (wy - camera.y) * camera.zoom,
});

export function zoomAt(camera: Camera, sx: number, sy: number, factor: number): Camera {
  const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, camera.zoom * factor));
  const world = screenToWorld(camera, sx, sy);
  return { x: world.x - sx / zoom, y: world.y - sy / zoom, zoom };
}

export const panBy = (camera: Camera, dxPx: number, dyPx: number): Camera => ({
  ...camera,
  x: camera.x - dxPx / camera.zoom,
  y: camera.y - dyPx / camera.zoom,
});

export const viewBounds = (camera: Camera, viewport: Viewport): Bounds => ({
  minX: camera.x,
  minY: camera.y,
  maxX: camera.x + viewport.width / camera.zoom,
  maxY: camera.y + viewport.height / camera.zoom,
});

export const centerOn = (
  camera: Camera,
  viewport: Viewport,
  point: { x: number; y: number },
): Camera => ({
  ...camera,
  x: point.x - viewport.width / 2 / camera.zoom,
  y: point.y - viewport.height / 2 / camera.zoom,
});
