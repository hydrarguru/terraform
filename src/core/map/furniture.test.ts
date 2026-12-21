import { expect, test } from "bun:test";
import {
  deleteFurniture,
  duplicateFurniture,
  furnitureIds,
  moveFurniture,
  placeFurniture,
  interiorLayerAt,
} from "./furniture";
import { FURNITURE_TYPES, generateInterior } from "./interior";
import {
  addInterior,
  bakeInterior,
  setLayerFlag,
  replaceWithInterior,
  selectionCenter,
  transformShapes,
} from "./ops";
import { parseSvg, serializeSvg } from "./svg";
import { emptyDocument } from "./vector";

function room() {
  const doc = replaceWithInterior(
    emptyDocument(),
    generateInterior({ kind: "house", size: "medium", seed: 9, origin: { x: 0, y: 0 } }),
  );
  return { doc, layer: doc.layers[0]! };
}

test("place, move and turn all parts together across a save", () => {
  for (const type of FURNITURE_TYPES) {
    const { doc, layer } = room();
    const added = placeFurniture(doc, layer, type, { x: 10, y: 15 })!;
    expect(added).toBeDefined();
    const ids = furnitureIds(added.doc, added.ids[0]!);
    expect(ids).toEqual(added.ids);
    expect(selectionCenter(added.doc, ids)).toEqual({ x: 10, y: 15 });
    const moved = moveFurniture(added.doc, ids, 5, -4);
    const reopened = parseSvg(serializeSvg(transformShapes(moved, ids, { angle: Math.PI / 2 })));
    expect(selectionCenter(reopened, ids)).toEqual({ x: 15, y: 11 });
    expect(furnitureIds(reopened, ids[0]!)).toEqual(ids);
    expect(selectionCenter(added.doc, ids)).toEqual({ x: 10, y: 15 });
  }
});

test("place turned furniture around the drop point", () => {
  const { doc, layer } = room();
  const plain = placeFurniture(doc, layer, "bed", { x: 10, y: 15 })!;
  const turned = placeFurniture(doc, layer, "bed", { x: 10, y: 15 }, Math.PI / 4)!;
  const anchors = (next: typeof doc, ids: string[]) =>
    ids.map((id) => next.layers.flatMap((l) => l.shapes).find((s) => s.id === id)!.anchors);
  expect(anchors(turned.doc, turned.ids)).toEqual(
    anchors(transformShapes(plain.doc, plain.ids, { angle: Math.PI / 4 }), plain.ids),
  );
  expect(selectionCenter(turned.doc, turned.ids)!.x).toBeCloseTo(10);
});

test("only editable furniture can be grabbed", () => {
  const { doc, layer } = room();
  const bed = layer.shapes.find((s) => s.name === "Bed")!;
  expect(furnitureIds(doc, bed.id)).toHaveLength(2);
  expect(furnitureIds(doc, null)).toEqual([]);
  expect(furnitureIds(doc, "unknown")).toEqual([]);
  expect(furnitureIds(doc, layer.shapes.find((s) => s.name === "Hearth")!.id)).toEqual([]);
  layer.shapes.find((s) => s.group === bed.group && s !== bed)!.locked = true;
  expect(furnitureIds(doc, bed.id)).toEqual([]);
});

test("hidden, missing and locked layers reject edits", () => {
  const { doc, layer } = room();
  const id = layer.shapes.find((s) => s.name === "Bed")!.id;
  const place = () => placeFurniture(doc, layer, "chair", { x: 1, y: 2 });
  expect(placeFurniture(doc, undefined, "chair", { x: 1, y: 2 })).toBeUndefined();
  layer.locked = true;
  expect(place()).toBeUndefined();
  expect(furnitureIds(doc, id)).toEqual([]);
  layer.locked = false;
  layer.visible = false;
  expect(place()).toBeUndefined();
  expect(furnitureIds(doc, id)).toEqual([]);
});

test("moving furniture never moves another item baked into the same group", () => {
  const { doc, layer } = room();
  const first = placeFurniture(doc, layer, "table", { x: 5, y: 5 })!;
  const second = placeFurniture(first.doc, layer, "table", { x: 20, y: 10 })!;
  const baked = bakeInterior(second.doc, [...first.ids, ...second.ids]);
  expect(furnitureIds(baked, first.ids[0]!)).toEqual(first.ids);
});

test("duplicating and deleting a bed keeps the original and its pillow intact", () => {
  const { doc, layer } = room();
  const bed = layer.shapes.find((s) => s.name === "Bed")!;
  const copy = duplicateFurniture(doc, bed.id)!;
  expect(copy).toBeDefined();
  const [id] = copy.shapeIds;
  expect(furnitureIds(copy.doc, id!)).toEqual(copy.shapeIds);
  expect(copy.shapeIds).toHaveLength(2);
  expect(selectionCenter(copy.doc, copy.shapeIds)).not.toEqual(selectionCenter(doc, [bed.id]));
  const removed = deleteFurniture(copy.doc, id!);
  expect(removed.layers.find((l) => l.id === layer.id)!.shapes).toEqual(layer.shapes);
  expect(furnitureIds(removed, bed.id)).toHaveLength(2);
});

test("locked furniture cannot be duplicated or deleted", () => {
  const { doc, layer } = room();
  const bed = layer.shapes.find((s) => s.name === "Bed")!;
  bed.locked = true;
  expect(duplicateFurniture(doc, bed.id)).toBeUndefined();
  expect(deleteFurniture(doc, bed.id)).toBe(doc);
});

test("saves vertical transforms and rejects malformed pose values", () => {
  const { doc, layer } = room();
  const bed = layer.shapes.find((s) => s.name === "Bed")!;
  bed.modelPose = { elevation: 2, height: 1.5, tilt: 0.25, roll: -0.3 };
  const svg = serializeSvg(doc);
  const pose = (data: string) =>
    parseSvg(data)
      .layers.find((l) => l.id === layer.id)!
      .shapes.find((s) => s.id === bed.id)!.modelPose;
  expect(pose(svg)).toEqual(bed.modelPose);
  expect(
    pose(svg.replace(/data-model-pose="[^"]+"/, 'data-model-pose="0 -2 NaN 0"')),
  ).toBeUndefined();
});

test("duplicate and delete a selection with a shared offset", () => {
  const { doc, layer } = room();
  const first = placeFurniture(doc, layer, "bed", { x: 0, y: 0 })!;
  const second = placeFurniture(first.doc, layer, "chair", { x: 10, y: 2 })!;
  const ids = [first.ids[0]!, second.ids[0]!];
  const copy = duplicateFurniture(second.doc, ids)!;
  expect(copy).toBeDefined();
  expect(copy.roots).toHaveLength(2);
  const centers = copy.roots.map((id) => selectionCenter(copy.doc, [id])!);
  expect(centers[1]!.x - centers[0]!.x).toBeCloseTo(10);
  expect(centers[1]!.y - centers[0]!.y).toBeCloseTo(2);
  expect(deleteFurniture(copy.doc, copy.roots).layers[0]!.shapes).toEqual(
    second.doc.layers[0]!.shapes,
  );
});

test("furniture drops into the editable interior whose floor is under the point", () => {
  const { doc } = room();
  const shed = generateInterior({
    kind: "house",
    size: "small",
    seed: 2,
    origin: { x: 900, y: 0 },
  });
  const both = addInterior(doc, shed);
  const [house, shedLayer] = both.layers;
  const inside = (layer: typeof house) =>
    selectionCenter(both, [layer!.shapes.find((s) => s.part === "floor")!.id])!;
  expect(interiorLayerAt(both, inside(house))).toBe(house);
  expect(interiorLayerAt(both, inside(shedLayer))).toBe(shedLayer);
  expect(interiorLayerAt(both, { x: -5000, y: -5000 })).toBeUndefined();
  expect(
    interiorLayerAt(setLayerFlag(both, shedLayer!.id, "locked", true), inside(shedLayer)),
  ).toBeUndefined();
  const placed = placeFurniture(both, shedLayer, "chair", inside(shedLayer))!;
  expect(furnitureIds(placed.doc, placed.ids[0]!)).toEqual(placed.ids);
});
