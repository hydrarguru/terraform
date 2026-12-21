import { Camera, Group, Vector2, Raycaster, Mesh } from "three";
export function materialHit(
  group: Group,
  camera: Camera,
  pointer: Vector2,
  world?: (x: number, y: number) => string | null,
): string | null {
  const ray = new Raycaster();
  ray.setFromCamera(pointer, camera);
  const [hit] = ray.intersectObject(group);
  if (!hit) return null;
  if (world) return world(hit.point.x, hit.point.z);
  if (!(hit.object instanceof Mesh) || hit.faceIndex == null) return null;
  if (hit.instanceId != null) return hit.object.userData.shapeIds[hit.instanceId] ?? null;
  const vertex = hit.faceIndex * 3;
  const part = hit.object.geometry.groups.find(
    (range: { start: number; count: number }) =>
      vertex >= range.start && vertex < range.start + range.count,
  );
  return part ? (hit.object.userData.shapeIds[part.materialIndex] ?? null) : null;
}
