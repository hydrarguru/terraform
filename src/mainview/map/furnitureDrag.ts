import type { MapDocument } from "../../core/map/vector";
import { moveFurniture, furnitureIds } from "../../core/map/furniture";
import { stretchShapes, transformShapes, updateShape } from "../../core/map/ops";
import {
  Box3,
  Box3Helper,
  Object3D,
  type Camera,
  type Group,
  InstancedMesh,
  Matrix4,
  Plane,
  Raycaster,
  type Vector2,
  Vector3,
} from "three";

const floor = new Plane(new Vector3(0, 1, 0), 0);

export function groundPoint(camera: Camera, pointer: Vector2) {
  const ray = new Raycaster();
  ray.setFromCamera(pointer, camera);
  const point = ray.ray.intersectPlane(floor, new Vector3());
  if (point) return { x: point.x, y: point.z };
}

function furniturePreview(group: Group, id: string) {
  for (const mesh of group.children) {
    if (!(mesh instanceof InstancedMesh)) continue;
    const index = mesh.userData.shapeIds.indexOf(id);
    if (index < 0) continue;
    const start = new Matrix4();
    mesh.getMatrixAt(index, start);
    mesh.geometry.computeBoundingBox();
    const outline = new Box3Helper(mesh.geometry.boundingBox!.clone(), 0xffd568);
    if (!Array.isArray(outline.material)) outline.material.depthTest = false;
    outline.renderOrder = 1;
    outline.raycast = () => {};
    const target = decompose(start);
    group.add(outline, target);
    const update = () => {
      target.scale.clampScalar(0.05, 10000);
      target.updateMatrix();
      const matrix = target.matrix;
      mesh.setMatrixAt(index, matrix);
      mesh.instanceMatrix.needsUpdate = true;
      mesh.boundingSphere = null;
      mesh.boundingBox = null;
      outline.box.copy(mesh.geometry.boundingBox!).applyMatrix4(matrix).expandByScalar(0.1);
    };
    update();
    return {
      start,
      target,
      update,
      dispose() {
        start.decompose(target.position, target.quaternion, target.scale);
        update();
        group.remove(outline, target);
        outline.dispose();
      },
    };
  }
}

function decompose(matrix: Matrix4) {
  const object = new Object3D();
  object.rotation.order = "YXZ";
  matrix.decompose(object.position, object.quaternion, object.scale);
  return object;
}

export function commitTransform(doc: MapDocument, ids: string[], start: Matrix4, end: Matrix4) {
  if (!ids.length || start.elements.every((v, i) => Math.abs(v - end.elements[i]!) < 1e-6))
    return doc;
  const before = decompose(start);
  const after = decompose(end);
  const offset = after.position.clone().sub(before.position);
  const ratio = after.scale.clone().divide(before.scale);
  let next = doc;
  if (Math.abs(ratio.x - 1) > 1e-6 || Math.abs(ratio.z - 1) > 1e-6) {
    next = transformShapes(next, ids, { angle: before.rotation.y });
    next = stretchShapes(next, ids, "x", before.position.x, ratio.x);
    next = stretchShapes(next, ids, "y", before.position.z, ratio.z);
    next = transformShapes(next, ids, { angle: -after.rotation.y });
  } else if (Math.abs(before.rotation.y - after.rotation.y) > 1e-6) {
    next = transformShapes(next, ids, { angle: before.rotation.y - after.rotation.y });
  }
  if (offset.x || offset.z) next = moveFurniture(next, ids, offset.x, offset.z);
  const modelPose = {
    elevation: after.position.y,
    height: after.scale.y,
    tilt: after.rotation.x,
    roll: after.rotation.z,
  };
  return updateShape(next, ids[0]!, (shape) => ({ ...shape, modelPose }));
}

export function selectionPreview(group: Group, ids: string[]) {
  const pieces = ids.flatMap((id) => {
    const preview = furniturePreview(group, id);
    return preview ? [{ id, preview, initial: decompose(preview.start) }] : [];
  });
  if (!pieces.length) return;
  const single = pieces.length === 1;
  const bounds = new Box3();
  for (const piece of pieces) bounds.expandByPoint(piece.initial.position);
  const target = single ? pieces[0]!.preview.target : new Object3D();
  if (!single) {
    target.position.copy(bounds.getCenter(new Vector3()));
    group.add(target);
  }
  target.updateMatrix();
  const start = target.matrix.clone();
  const inverse = start.clone().invert();
  function update() {
    target.scale.clampScalar(0.05, 10000);
    target.updateMatrix();
    if (!single) {
      const delta = target.matrix.clone().multiply(inverse);
      for (const { preview, initial } of pieces) {
        preview.target.position.copy(initial.position).applyMatrix4(delta);
        preview.target.quaternion.copy(target.quaternion).multiply(initial.quaternion);
        preview.target.scale.copy(initial.scale).multiply(target.scale);
      }
    }
    for (const { preview } of pieces) preview.update();
  }
  return {
    target,
    update,
    move(dx: number, dy: number) {
      start.decompose(target.position, target.quaternion, target.scale);
      target.position.x += dx;
      target.position.z += dy;
      update();
    },
    scaleUniform(pixels: number) {
      target.scale.setFromMatrixScale(start).multiplyScalar(2 ** (pixels / 100));
      update();
    },
    commit(doc: MapDocument) {
      return pieces.reduce(
        (next, { id, preview }) =>
          commitTransform(next, furnitureIds(doc, id), preview.start, preview.target.matrix),
        doc,
      );
    },
    dispose() {
      for (const { preview } of pieces) preview.dispose();
      if (!single) group.remove(target);
    },
  };
}
