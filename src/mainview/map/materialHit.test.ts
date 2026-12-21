import { expect, test } from "bun:test";
import { OrthographicCamera, Group, Vector2, Mesh, BoxGeometry, Texture } from "three";
import { emptyDocument } from "../../core/map/vector";
import { replaceWithInterior, editMaterials } from "../../core/map/ops";
import { furnitureShapes } from "../../core/map/interior";
import { buildInterior } from "./interiorMeshes";
import { materialHit } from "./materialHit";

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
