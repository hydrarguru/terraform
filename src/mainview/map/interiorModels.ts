import {
  BufferGeometry,
  Float32BufferAttribute,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  PROP_HEIGHTS,
  furnitureShapes,
  TILE_SIZE,
  type FurnitureType,
} from "../../core/map/interior";
import type { Shape } from "../../core/map/vector";

async function loadModel(name: string, height: number) {
  const url = new URL(`../../../assets/interior/${name}.glb`, import.meta.url);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load ${name} (${response.status})`);
  const { scene } = await new GLTFLoader().parseAsync(await response.arrayBuffer(), "");
  scene.updateMatrixWorld();
  const parts: BufferGeometry[] = [];
  scene.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    const geometry: BufferGeometry = child.geometry.clone().applyMatrix4(child.matrixWorld);
    const count = geometry.getAttribute("position").count;
    const colors = new Float32BufferAttribute(new Float32Array(count * 3), 3);
    const { r, g, b } = child.material.color;
    for (let i = 0; i < count; i++) colors.setXYZ(i, r, g, b);
    geometry.setAttribute("color", colors);
    parts.push(geometry);
  });
  const model = mergeGeometries(parts);
  model.computeBoundingBox();
  const size = model.boundingBox!.getSize(new Vector3());
  return model.scale(1 / size.x, height / size.y, 1 / size.z);
}

export async function loadInteriorModels() {
  const models = new Map<string, BufferGeometry>();
  await Promise.all(
    [...PROP_HEIGHTS].map(async ([name, height]) => {
      try {
        models.set(name, await loadModel(name, height));
      } catch (error) {
        console.warn(`Using the flat footprint for ${name}`, error);
      }
    }),
  );
  return models;
}

function modelTransform(shape: Shape, name: string) {
  const a = shape.anchors;
  const round = name === "barrel";
  if (
    a.length !== (round ? 8 : 4) ||
    shape.holes?.length ||
    a.some((p) => p.inX || p.inY || p.outX || p.outY)
  )
    return;
  const start = a[0]!;
  const opposite = a[round ? 4 : 2]!;
  const left = round ? opposite : start;
  const right = round ? start : a[1]!;
  const top = round ? a[6]! : start;
  const bottom = round ? a[2]! : a[3]!;
  const width = new Vector3(right.x - left.x, 0, right.y - left.y);
  const depth = new Vector3(bottom.x - top.x, 0, bottom.y - top.y);
  if (width.x * depth.z - width.z * depth.x < 1e-6) return;
  if (!round && Math.hypot(right.x + depth.x - opposite.x, right.y + depth.z - opposite.y) > 0.01)
    return;
  return new Matrix4()
    .makeBasis(width, new Vector3(0, 1, 0), depth)
    .setPosition((start.x + opposite.x) / 2, 0, (start.y + opposite.y) / 2);
}

export function modelPlacements(shapes: Shape[], models: Map<string, BufferGeometry>) {
  const placements = new Map<Shape, { model: BufferGeometry; transform: Matrix4 }>();
  const bedsAndHearths = new Map<string, Shape[]>();
  const details = new Set<Shape>();
  for (const shape of shapes) {
    const name = shape.name?.trim().toLowerCase() ?? "";
    const model = models.get(name);
    if (!model) continue;
    const transform = modelTransform(shape, name);
    if (!transform) continue;
    placements.set(shape, { model, transform });
    if (shape.group && (name === "bed" || name === "hearth")) {
      const key = name + ":" + shape.group;
      const related = bedsAndHearths.get(key) ?? [];
      related.push(shape);
      bedsAndHearths.set(key, related);
    }
  }
  for (const related of bedsAndHearths.values()) {
    for (const outer of related) {
      const local = placements.get(outer)!.transform.clone().invert();
      for (const inner of related) {
        if (
          inner !== outer &&
          inner.anchors.every(({ x, y }) => {
            const p = new Vector3(x, 0, y).applyMatrix4(local);
            return Math.max(Math.abs(p.x), Math.abs(p.z)) < 0.5;
          })
        )
          details.add(inner);
      }
    }
  }
  for (const [shape, { transform }] of placements) {
    const pose = shape.modelPose;
    if (!pose) continue;
    const size = new Vector3().setFromMatrixScale(transform);
    transform
      .scale(new Vector3(1 / size.x, 1, 1 / size.z))
      .multiply(new Matrix4().makeRotationX(pose.tilt))
      .multiply(new Matrix4().makeRotationZ(pose.roll))
      .scale(new Vector3(size.x, pose.height, size.z));
    transform.elements[13] = pose.elevation;
  }
  return { placements, details };
}

export function furnitureGhost(models: Map<string, BufferGeometry>, type: FurnitureType) {
  const model = models.get(type);
  if (!model) return;
  const half = TILE_SIZE / 2;
  const shape = furnitureShapes(type, { x: -half, y: -half })[0]!;
  const ghost = new Mesh(
    model,
    new MeshStandardMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  );
  ghost.applyMatrix4(modelTransform(shape, type)!);
  return ghost;
}
