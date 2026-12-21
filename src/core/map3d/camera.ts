export const CAMERA_DISTANCE_SCALE = 0.55;

export function cameraFitDistance(radius: number, fov: number, aspect: number): number {
  const vertical = (fov * Math.PI) / 360;
  const horizontal = Math.atan(Math.tan(vertical) * aspect);
  return (radius / Math.sin(Math.min(vertical, horizontal))) * CAMERA_DISTANCE_SCALE;
}
