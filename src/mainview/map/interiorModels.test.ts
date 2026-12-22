import { selectionPreview } from "./furnitureDrag";
import { furnitureGhost } from "./interiorModels";
import { selectionCenter } from "../../core/map/ops";
import { commitTransform } from "./furnitureDrag";
import { duplicateFurniture, deleteFurniture } from "../../core/map/furniture";
import { expect, test, spyOn } from "bun:test";
import {
  Box3,
  Euler,
  Matrix4,
  InstancedMesh,
  OrthographicCamera,
  Texture,
  Vector2,
  Vector3,
} from "three";
import {
  FURNITURE_TYPES,
  TILE_SIZE,
  furnitureShapes,
  generateInterior,
  PROP_HEIGHTS,
} from "../../core/map/interior";
import { editMaterials, transformShapes, replaceWithInterior } from "../../core/map/ops";
import { parseSvg, serializeSvg } from "../../core/map/svg";
import { emptyDocument, type MapDocument } from "../../core/map/vector";
import { materialHit } from "./materialHit";
import { buildInterior } from "./interiorMeshes";
import { loadInteriorModels } from "./interiorModels";

const models = await loadInteriorModels();
const texture = new Texture();
const build = (doc: MapDocument) =>
  buildInterior(doc, () => {}, new Map([["oak", texture]]), models);
const furniture = (doc: MapDocument) =>
  build(doc).children.filter((child) => child instanceof InstancedMesh);

test("loads all nine local models with their map heights and floor origins", () => {
  expect([...models.keys()].sort()).toEqual([...PROP_HEIGHTS.keys()].sort());
  for (const [name, geometry] of models) {
    geometry.computeBoundingBox();
    expect(geometry.boundingBox!.min.y).toBeCloseTo(0);
    expect(geometry.boundingBox!.max.y).toBeCloseTo(PROP_HEIGHTS.get(name)!);
    expect(geometry.getAttribute("color").count).toBe(geometry.getAttribute("position").count);
  }
});

test("keeps every copy of a mesh shared within a model in its own place", () => {
  const position = models.get("bed")!.getAttribute("position");
  const legEnds = new Set<number>();
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) < 0.01) legEnds.add(Math.sign(position.getZ(i)));
  }
  expect([...legEnds].sort()).toEqual([-1, 1]);
});

for (const kind of ["tavern", "house", "shop", "keep"] as const) {
  test(`reopens a generated ${kind} with exactly one model per item`, () => {
    const plan = generateInterior({ kind, size: "medium", seed: 9, origin: { x: 0, y: 0 } });
    const doc = parseSvg(serializeSvg(replaceWithInterior(emptyDocument(), plan)));
    const ids = furniture(doc)
      .flatMap((mesh) => mesh.userData.shapeIds)
      .sort();
    const expected = plan.details.filter(
      (s) =>
        s.closed &&
        s.fill &&
        PROP_HEIGHTS.has(s.name!.toLowerCase()) &&
        !["#ece4d2", "#d9622b"].includes(s.fill),
    );
    expect(ids).toEqual(expected.map((s) => s.id).sort());
  });
}

test("places every manual item at its tile center without extruding its detail shapes", () => {
  for (const type of FURNITURE_TYPES) {
    const details = furnitureShapes(type, { x: 10, y: 20 });
    const group = build(replaceWithInterior(emptyDocument(), { details, walls: [], floors: [] }));
    expect(group.children).toHaveLength(1);
    expect(group.children[0]).toBeInstanceOf(InstancedMesh);
    const box = new Box3().setFromObject(group);
    expect(box.getCenter(new Vector3()).x).toBeCloseTo(14);
    expect(box.getCenter(new Vector3()).z).toBeCloseTo(24);
    expect(box.max.y).toBeCloseTo(PROP_HEIGHTS.get(type)!);
  }
});

test("picks individual tables and keeps the model when applying a tile", () => {
  const details = [0, 10].flatMap((x) => furnitureShapes("table", { x, y: 0 }));
  const doc = replaceWithInterior(emptyDocument(), { details, walls: [], floors: [] });
  const camera = new OrthographicCamera(-100, 100, 100, -100, 1, 500);
  camera.position.set(0, 200, 0);
  camera.rotation.x = -Math.PI / 2;
  camera.updateMatrixWorld();
  const id = details[1]!.id;
  expect(materialHit(build(doc), camera, new Vector2(0.14, -0.04))).toBe(id);
  expect(
    furniture(editMaterials(doc, [id], { tile: "oak", size: 32 })).some(
      (m) => m.material.map === texture,
    ),
  ).toBe(true);
});

test("generated chairs face a neighboring table", () => {
  const plan = generateInterior({ kind: "tavern", size: "small", seed: 9, origin: { x: 0, y: 0 } });
  const meshes = furniture(replaceWithInterior(emptyDocument(), plan));
  const centers = (name: string) => {
    const mesh = meshes.find((m) =>
      m.userData.shapeIds.includes(plan.details.find((s) => s.name === name)!.id),
    )!;
    return Array.from({ length: mesh.count }, (_, i) => {
      const matrix = new Matrix4();
      mesh.getMatrixAt(i, matrix);
      return matrix;
    });
  };
  const tables = centers("Table").map((m) => new Vector3().setFromMatrixPosition(m));
  for (const chair of centers("Chair")) {
    const at = new Vector3().setFromMatrixPosition(chair);
    const front = new Vector3(0, 0, 1).transformDirection(chair);
    expect(
      tables.some((t) => t.distanceTo(at.clone().addScaledVector(front, TILE_SIZE)) < 0.01),
    ).toBe(true);
  }
});

test("rotating a shelf turns its footprint and leaves its height unchanged", () => {
  const details = furnitureShapes("shelf", { x: 0, y: 0 });
  const doc = replaceWithInterior(emptyDocument(), { details, walls: [], floors: [] });
  const rotated = transformShapes(
    doc,
    details.map((s) => s.id),
    { angle: Math.PI / 2 },
  );
  const size = new Box3().setFromObject(build(rotated)).getSize(new Vector3());
  expect(size.x).toBeCloseTo(4.8);
  expect(size.z).toBeCloseTo(6.4);
  expect(size.y).toBeCloseTo(7);
});

test("preserves extrusions for edited outlines and unavailable models", () => {
  const details = furnitureShapes("table", { x: 0, y: 0 });
  const doc = replaceWithInterior(emptyDocument(), { details, walls: [], floors: [] });
  expect(new Box3().setFromObject(buildInterior(doc, () => {}, new Map())).max.y).toBeCloseTo(4.5);
  details[0]!.anchors[1]!.x += 1;
  expect(furniture(doc)).toHaveLength(0);
  expect(new Box3().setFromObject(build(doc)).max.y).toBeCloseTo(4.5);
});

test("one unavailable asset leaves the other models usable", async () => {
  const warn = spyOn(console, "warn").mockImplementation(() => {});
  const request = spyOn(globalThis, "fetch").mockResolvedValueOnce(
    new Response(null, { status: 404 }),
  );
  try {
    const available = await loadInteriorModels();

    expect(available.size).toBe(models.size - 1);
  } finally {
    request.mockRestore();
    warn.mockRestore();
  }
});

test("uses the same tile scale on differently sized tables", () => {
  const details = [0, 12].flatMap((x) => furnitureShapes("table", { x, y: 0 }));
  const map = replaceWithInterior(emptyDocument(), { details, walls: [], floors: [] });
  const scaled = transformShapes(map, [details[1]!.id], { scale: 2 });
  const meshes = furniture(
    editMaterials(
      scaled,
      details.map((s) => s.id),
      { tile: "oak", size: 4 },
    ),
  );
  const spans = meshes
    .map((mesh) => Math.max(...mesh.geometry.getAttribute("uv").array))
    .sort((a, b) => a - b);
  expect(spans).toHaveLength(2);
  expect(spans[1]).toBeGreaterThan(spans[0]!);
});

test("independent gizmo axes persist through SVG, duplication and scene rebuild", () => {
  const details = furnitureShapes("bed", { x: 0, y: 0 });
  const doc = replaceWithInterior(emptyDocument(), { details, walls: [], floors: [] });
  const ids = details.map((s) => s.id);
  const start = new Matrix4();
  furniture(doc)[0]!.getMatrixAt(0, start);
  const end = new Matrix4()
    .makeRotationFromEuler(new Euler(0.2, 0.7, -0.3, "YXZ"))
    .scale(new Vector3(8, 1.3, 4))
    .setPosition(7, 3, 9);
  const edited = commitTransform(doc, ids, start, end);
  const reopened = parseSvg(serializeSvg(edited));
  const matrix = new Matrix4();
  furniture(reopened)[0]!.getMatrixAt(0, matrix);
  end.elements.forEach((value, i) => expect(matrix.elements[i]).toBeCloseTo(value, 2));
  const copy = duplicateFurniture(reopened, ids[0]!)!;
  const mesh = furniture(copy.doc)[0]!;
  expect(mesh.count).toBe(2);
  mesh.getMatrixAt(1, matrix);
  expect(matrix.elements[13]).toBeCloseTo(3);
  expect(matrix.elements[5]).toBeCloseTo(end.elements[5]!);
  expect(furniture(deleteFurniture(copy.doc, ids[0]!))[0]!.count).toBe(1);
  expect(commitTransform(doc, ids, start, start)).toBe(doc);
});

test("height scaling retains the texture repeat distance on the sides", () => {
  const details = furnitureShapes("table", { x: 0, y: 0 });
  const doc = replaceWithInterior(emptyDocument(), { details, walls: [], floors: [] });
  const ids = details.map((s) => s.id);
  const map = editMaterials(doc, ids, { tile: "oak", size: 4 });
  const start = new Matrix4();
  furniture(map)[0]!.getMatrixAt(0, start);
  const taller = commitTransform(map, ids, start, start.clone().scale(new Vector3(1, 2, 1)));
  const maxV = (model: MapDocument) => {
    const geometry = furniture(model)[0]!.geometry;
    const uv = geometry.getAttribute("uv");
    return Math.max(...Array.from({ length: uv.count }, (_, i) => uv.getY(i)));
  };
  expect(maxV(taller)).toBeCloseTo(maxV(map) * 2);
});

test("selection rotates around a shared pivot and keeps multipart pieces together", () => {
  const details = [
    ...furnitureShapes("bed", { x: -8, y: 0 }),
    ...furnitureShapes("chair", { x: 8, y: 0 }),
  ];
  const doc = replaceWithInterior(emptyDocument(), { details, walls: [], floors: [] });
  const ids = [details[0]!.id, details[2]!.id];
  const preview = selectionPreview(build(doc), ids)!;
  expect(preview.target.position.x).toBeCloseTo(4);
  preview.target.rotation.y = Math.PI / 2;
  preview.target.scale.setScalar(2);
  preview.update();
  const next = preview.commit(doc);
  expect(selectionCenter(next, [ids[0]!])!.y).toBeCloseTo(20);
  expect(selectionCenter(next, [ids[1]!])!.y).toBeCloseTo(-12);
  expect(furniture(next).length).toBe(2);
  expect(furniture(next)[0]!.count).toBe(1);
  preview.dispose();
});

test("ghost uses the chosen model at its placement size without adding a shape", () => {
  for (const type of FURNITURE_TYPES) {
    const ghost = furnitureGhost(models, type)!;
    expect(ghost.material.transparent).toBe(true);
    expect(ghost.material.opacity).toBeLessThan(1);
    expect(ghost.material.depthWrite).toBe(false);
    const details = furnitureShapes(type, { x: -4, y: -4 });
    const doc = replaceWithInterior(emptyDocument(), { details, walls: [], floors: [] });
    const size = new Box3().setFromObject(build(doc)).getSize(new Vector3());
    expect(new Box3().setFromObject(ghost).getSize(new Vector3()).distanceTo(size)).toBeLessThan(
      0.001,
    );
  }
});
