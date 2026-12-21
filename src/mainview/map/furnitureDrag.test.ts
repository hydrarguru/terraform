import { materialHit } from "./materialHit";
import { expect, test } from "bun:test";
import {
  Group,
  InstancedMesh,
  BoxGeometry,
  MeshStandardMaterial,
  Matrix4,
  PerspectiveCamera,
  Vector2,
  Vector3,
} from "three";
import { groundPoint, selectionPreview } from "./furnitureDrag";

test("projects the pointer onto the map floor and ignores rays above the horizon", () => {
  const camera = new PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.set(7, 15, 20);
  camera.lookAt(3, 0, -8);
  camera.updateMatrixWorld();
  const point = groundPoint(camera, new Vector2());
  expect(point?.x).toBeCloseTo(3);
  expect(point?.y).toBeCloseTo(-8);
  camera.lookAt(7, 25, 0);
  camera.updateMatrixWorld();
  expect(groundPoint(camera, new Vector2())).toBeUndefined();
});

test("drag preview preserves rotation, leaves other instances alone and rolls back on cancel", () => {
  const group = new Group();
  const mesh = new InstancedMesh(new BoxGeometry(), new MeshStandardMaterial(), 2);
  mesh.userData.shapeIds = ["a", "b"];
  group.add(mesh);
  const start = new Matrix4().makeRotationY(0.5).setPosition(10, 0, 20);
  mesh.setMatrixAt(1, start);
  const preview = selectionPreview(group, ["b"])!;
  preview.move(1, 3);
  preview.move(4, -5);
  const matrix = new Matrix4();
  mesh.getMatrixAt(1, matrix);
  expect(new Vector3().setFromMatrixPosition(matrix)).toEqual(new Vector3(14, 0, 15));
  expect(matrix.elements[0]).toBeCloseTo(Math.cos(0.5));
  mesh.getMatrixAt(0, matrix);
  expect(matrix).toEqual(new Matrix4());
  preview.dispose();
  mesh.getMatrixAt(1, matrix);
  expect(new Vector3().setFromMatrixPosition(matrix)).toEqual(new Vector3(10, 0, 20));
  expect(group.children).toHaveLength(1);
  expect(selectionPreview(group, ["missing"])).toBeUndefined();
});

test("the selection outline cannot intercept picking the furniture behind it", () => {
  const group = new Group();
  const mesh = new InstancedMesh(new BoxGeometry(), new MeshStandardMaterial(), 1);
  mesh.userData.shapeIds = ["table"];
  group.add(mesh);
  const preview = selectionPreview(group, ["table"])!;
  const camera = new PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.set(0, 0, 5);
  camera.updateMatrixWorld();
  group.updateMatrixWorld();
  expect(materialHit(group, camera, new Vector2())).toBe("table");
  preview.dispose();
});

test("the gizmo edits only the selected instance and cancellation restores its initial pose", () => {
  const group = new Group();
  const mesh = new InstancedMesh(new BoxGeometry(), new MeshStandardMaterial(), 2);
  mesh.userData.shapeIds = ["a", "b"];
  group.add(mesh);
  const preview = selectionPreview(group, ["a"])!;
  expect(preview.target).toBeDefined();
  preview.target.rotation.y = 0.7;
  preview.target.scale.set(2, 3, 4);
  preview.target.position.y = 2;
  preview.update();
  const matrix = new Matrix4();
  mesh.getMatrixAt(0, matrix);
  expect(matrix.elements[13]).toBe(2);
  expect(matrix.elements[0]).toBeCloseTo(2 * Math.cos(0.7));
  mesh.getMatrixAt(1, matrix);
  expect(matrix).toEqual(new Matrix4());
  preview.dispose();
  mesh.getMatrixAt(0, matrix);
  expect(matrix).toEqual(new Matrix4());
});

test("uniform scaling uses the original size even when dragging from the exact center", () => {
  const group = new Group();
  const mesh = new InstancedMesh(new BoxGeometry(), new MeshStandardMaterial(), 1);
  mesh.userData.shapeIds = ["a"];
  mesh.setMatrixAt(0, new Matrix4().makeScale(5, 1, 2));
  group.add(mesh);
  const preview = selectionPreview(group, ["a"])!;
  expect(preview.scaleUniform).toBeDefined();
  preview.scaleUniform(50);
  preview.scaleUniform(100);
  expect(preview.target.scale.toArray()).toEqual([10, 2, 4]);
  preview.scaleUniform(-100);
  expect(preview.target.scale.toArray()).toEqual([2.5, 0.5, 1]);
  preview.dispose();
});
