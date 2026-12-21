import { expect, test } from "bun:test";
import { OrthographicCamera, Group, Vector2, Mesh, BoxGeometry, Texture } from "three";
import { corner, emptyDocument } from "../../core/map/vector";
import { replaceWithInterior, editMaterials } from "../../core/map/ops";
import { furnitureShapes } from "../../core/map/interior";
import { buildInterior } from "./interiorMeshes";
import { materialHit } from "./materialHit";
import { materialTargets } from "../../core/map/pick";
import { parseSvg, serializeSvg } from "../../core/map/svg";

const camera = new OrthographicCamera(-100, 100, 100, -100, 1, 500);
camera.position.set(0, 200, 0);
camera.rotation.x = -Math.PI / 2;
camera.updateMatrixWorld();
test("projects terrain drops onto map coordinates and ignores misses", () => {
  const group = new Group();
  group.add(new Mesh(new BoxGeometry(100, 1, 100)));
  const pick = (x: number, y: number) =>
    Math.round(x) === 20 && Math.round(y) === 30 ? "land" : null;
  expect(materialHit(group, camera, new Vector2(0.2, -0.3), pick)).toBe("land");
  expect(materialHit(group, camera, new Vector2(0.9, 0), () => "land")).toBeNull();
});
test("drops on furniture before the floor and preserves targeting after texturing", () => {
  const shape = furnitureShapes("table", { x: 0, y: 0 })[0]!;
  const floor = { ...shape, id: "floor" };
  const doc = replaceWithInterior(emptyDocument(), {
    walls: [],
    floors: [floor],
    details: [{ ...shape, id: "prop" }],
  });
  const textures = new Map([["wood", new Texture()]]);
  for (const map of [doc, editMaterials(doc, ["prop"], { tile: "wood", size: 32 })]) {
    const group = buildInterior(map, () => {}, textures);
    expect(materialHit(group, camera, new Vector2(0.04, -0.04))).toBe("prop");
    if (map !== doc)
      expect(
        group.children.some(
          (child) => child instanceof Mesh && child.material.map === textures.get("wood"),
        ),
      ).toBe(true);
  }
});

test("keeps a floor target after moving it into a textured batch", () => {
  const shape = furnitureShapes("table", { x: 0, y: 0 })[0]!;
  const doc = replaceWithInterior(emptyDocument(), { floors: [shape], walls: [], details: [] });
  const pointer = new Vector2(0.04, -0.04);
  const textures = new Map([["stone", new Texture()]]);
  for (const map of [doc, editMaterials(doc, [shape.id], { tile: "stone", size: 32 })]) {
    expect(
      materialHit(
        buildInterior(map, () => {}, textures),
        camera,
        pointer,
      ),
    ).toBe(shape.id);
  }
});

test("a 3D wall drop survives reopening without filling the room", () => {
  const wall = {
    id: "wall",
    anchors: [corner(-10, 0), corner(10, 0)],
    closed: false,
    fill: null,
    stroke: "#654321",
    strokeWidth: 2,
  };
  const doc = replaceWithInterior(emptyDocument(), { walls: [wall], floors: [], details: [] });
  const tile = "data:image/jpeg;base64,AA==";
  const texture = new Texture();
  const build = (map: typeof doc) => buildInterior(map, () => {}, new Map([[tile, texture]]));
  const front = new OrthographicCamera(-20, 20, 20, -20, 1, 100);
  front.position.set(0, 7, 30);
  front.updateMatrixWorld();
  const hit = materialHit(build(doc), front, new Vector2());
  expect(hit).toBe(wall.id);
  expect(materialTargets(doc, [], hit)).toEqual([]);
  const ids = materialTargets(doc, [], hit, true);
  expect(ids).toEqual([wall.id]);
  const svg = serializeSvg(editMaterials(doc, ids, { tile, size: 32 }));
  expect(svg).toContain('fill="none"');
  const reopened = parseSvg(svg);
  const group = build(reopened);
  expect(materialHit(group, front, new Vector2())).toBe(wall.id);
  expect(
    group.children.some((child) => child instanceof Mesh && child.material.map === texture),
  ).toBe(true);
  expect(
    build(editMaterials(reopened, ids, null)).children.some(
      (child) => child instanceof Mesh && child.material.map,
    ),
  ).toBe(false);
  const layer = doc.layers.find((layer) => layer.shapes.some(({ id }) => id === wall.id))!;
  layer.locked = true;
  expect(materialTargets(doc, [], hit, true)).toEqual([]);
  layer.locked = false;
  layer.visible = false;
  expect(materialTargets(doc, [], hit, true)).toEqual([]);
  layer.visible = true;
  layer.shapes[0]!.strokeWidth = 0;
  expect(materialTargets(doc, [], hit, true)).toEqual([]);
});
