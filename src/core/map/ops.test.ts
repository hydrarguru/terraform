import { describe, expect, test } from "bun:test";
import {
  addInterior,
  interiorEndpoint,
  bakeInterior,
  connectionLines,
  toggleInteriorLink,
  destinations,
  addLayer,
  addShape,
  deleteAnchors,
  insertAnchor,
  expandToGroups,
  bandIdsOf,
  addTopography,
  findShape,
  moveAnchorPart,
  moveAnchors,
  moveShape,
  removeLayer,
  replaceWithInterior,
  removeShape,
  renameLayer,
  moveShapesToLayer,
  renameShapes,
  replaceShapes,
  setLayerColor,
  reorderLayer,
  setLayerFlag,
  selectionCenter,
  stretchShapes,
  doorFrame,
  ungroupShapes,
  setShapesLocked,
  setShapeLineKind,
  transformShapes,
  updateShape,
} from "./ops";
import { createHistory } from "./history";
import { parseSvg, serializeSvg } from "./svg";
import { generateInterior } from "./interior";
import { type Shape, corner, layerColor } from "./vector";
import type { MapDocument } from "./vector";

const shape = (id: string, closed = false): Shape => ({
  id,
  anchors: [corner(0, 0), corner(10, 0), corner(10, 10)],
  closed,
  fill: "#fff",
  stroke: "#000",
  strokeWidth: 1,
});

const doc = (): MapDocument => ({
  layers: [
    { id: "L1", name: "One", visible: true, locked: false, shapes: [shape("a"), shape("b")] },
    { id: "L2", name: "Two", visible: true, locked: false, shapes: [shape("c")] },
  ],
});

describe("shape ops", () => {
  test("addShape then removeShape restores an equal document", () => {
    const original = doc();
    const added = addShape(original, "L1", shape("z"));
    expect(findShape(added, "z")?.layer.id).toBe("L1");
    expect(removeShape(added, "z")).toEqual(original);
  });

  test("updateShape keeps the identity of every other shape and layer", () => {
    const original = doc();
    const updated = updateShape(original, "a", (s) => ({ ...s, fill: "#f00" }));
    expect(updated.layers[0]!.shapes[0]!.fill).toBe("#f00");
    expect(updated.layers[0]!.shapes[1]).toBe(original.layers[0]!.shapes[1]!);
    expect(updated.layers[1]).toBe(original.layers[1]!);
  });

  test("findShape returns null for unknown ids", () => {
    expect(findShape(doc(), "nope")).toBeNull();
  });

  test("moveShape translates every anchor and leaves handles alone", () => {
    const base = { ...shape("m"), anchors: [{ ...corner(1, 1), outX: 3, outY: 4 }, corner(5, 5)] };
    const moved = moveShape(base, 10, -1);
    expect(moved.anchors[0]).toEqual({ ...corner(11, 0), outX: 3, outY: 4 });
    expect(moved.anchors[1]).toEqual(corner(15, 4));
  });
});

describe("editing a path kind", () => {
  test("assigns preset paint, keeps editable stroke changes when clearing, and saves through SVG", () => {
    const original = doc();
    const history = createHistory(original);
    const road = setShapeLineKind(original, "a", "road");
    history.commit(road);
    expect(findShape(parseSvg(serializeSvg(road)), "a")?.shape).toMatchObject({
      line: "road",
      closed: false,
      fill: null,
      stroke: "#c9a66b",
      strokeWidth: 3,
    });
    const restyled = updateShape(road, "a", (shape) => ({
      ...shape,
      stroke: "#456789",
      strokeWidth: 7,
    }));
    const plain = setShapeLineKind(restyled, "a", undefined);
    expect(findShape(plain, "a")?.shape).toMatchObject({ stroke: "#456789", strokeWidth: 7 });
    expect(findShape(plain, "a")?.shape).not.toHaveProperty("line");
    expect(history.undo()).toBe(original);
  });

  test("keeps customized paint when switching between kinds", () => {
    const original = doc();
    const road = setShapeLineKind(original, "a", "road");
    const tinted = updateShape(road, "a", (shape) => ({
      ...shape,
      stroke: "#456789",
      strokeWidth: 7,
    }));
    const river = setShapeLineKind(tinted, "a", "river");
    expect(findShape(river, "a")?.shape).toMatchObject({
      line: "river",
      stroke: "#456789",
      strokeWidth: 7,
    });
  });

  test("leaves closed, terrain, and locked shapes and locked layers alone", () => {
    const original = doc();
    original.layers[0]!.shapes = [
      shape("closed", true),
      { ...shape("contour"), role: "contour" },
      { ...shape("locked"), locked: true },
    ];
    original.layers[1]!.locked = true;
    for (const id of ["closed", "contour", "locked", "c", "missing"]) {
      expect(setShapeLineKind(original, id, "road")).toBe(original);
    }
  });

  test("preserves the customized paint when the kind is already selected", () => {
    const original = doc();
    const road = { ...original.layers[0]!.shapes[0]!, line: "road" as const, stroke: "#123456" };
    original.layers[0]!.shapes[0] = road;
    expect(setShapeLineKind(original, "a", "road")).toBe(original);
    expect(setShapeLineKind(original, "b", undefined)).toBe(original);
  });
});

describe("moveAnchorPart", () => {
  const symmetric = (): Shape => ({
    ...shape("s"),
    anchors: [{ x: 0, y: 0, inX: -2, inY: 0, outX: 2, outY: 0 }, corner(10, 0)],
  });

  test("moving the anchor keeps handle offsets", () => {
    const moved = moveAnchorPart(symmetric(), 0, "anchor", 5, 5);
    expect(moved.anchors[0]).toEqual({ x: 5, y: 5, inX: -2, inY: 0, outX: 2, outY: 0 });
  });

  test("moving a handle mirrors the other only when it was symmetric", () => {
    const moved = moveAnchorPart(symmetric(), 0, "out", 0, 4);
    expect(moved.anchors[0]).toMatchObject({ outX: 0, outY: 4, inX: -0, inY: -4 });
    const asymmetric = {
      ...symmetric(),
      anchors: [{ x: 0, y: 0, inX: -1, inY: 0, outX: 2, outY: 0 }, corner(10, 0)],
    };
    expect(moveAnchorPart(asymmetric, 0, "out", 0, 4).anchors[0]).toMatchObject({
      inX: -1,
      inY: 0,
    });
  });

  test("dragging a handle out of a corner does not create a mirrored handle", () => {
    const moved = moveAnchorPart(shape("k"), 1, "out", 14, 0);
    expect(moved.anchors[1]).toMatchObject({ outX: 4, outY: 0, inX: 0, inY: 0 });
  });
});

describe("deleteAnchors", () => {
  test("returns null when fewer than 2 anchors would remain", () => {
    const two = { ...shape("t"), anchors: [corner(0, 0), corner(1, 1)] };
    expect(deleteAnchors(two, [0])).toBeNull();
    expect(deleteAnchors(shape("t"), [0, 1])).toBeNull();
  });

  test("removes every listed anchor", () => {
    const four = {
      ...shape("f"),
      anchors: [corner(0, 0), corner(1, 0), corner(2, 0), corner(3, 0)],
    };
    expect(deleteAnchors(four, [1, 3])!.anchors.map((a) => a.x)).toEqual([0, 2]);
  });

  test("a closed shape that drops below 3 anchors becomes open", () => {
    const result = deleteAnchors(shape("c", true), [1])!;
    expect(result.anchors.length).toBe(2);
    expect(result.closed).toBe(false);
  });
});

describe("layer ops", () => {
  test("addLayer picks a colour no existing layer uses", () => {
    const first = addLayer(doc(), "A");
    const withoutFirstColors = { layers: first.layers.slice(1) };
    const next = addLayer(withoutFirstColors, "B");
    const colors = next.layers.map((l, i) => layerColor(l, i));
    expect(new Set(colors).size).toBe(colors.length);
  });

  test("addLayer appends a visible unlocked layer", () => {
    const next = addLayer(doc(), "Rivers");
    expect(next.layers.at(-1)).toMatchObject({
      name: "Rivers",
      visible: true,
      locked: false,
      shapes: [],
    });
  });

  test("renameLayer and setLayerFlag change one layer", () => {
    const original = doc();
    const next = setLayerFlag(renameLayer(original, "L1", "Land"), "L1", "locked", true);
    expect(next.layers[0]).toMatchObject({ name: "Land", locked: true });
    expect(next.layers[1]).toBe(original.layers[1]!);
  });

  test("reorderLayer clamps toIndex", () => {
    expect(reorderLayer(doc(), "L1", 99).layers.map((l) => l.id)).toEqual(["L2", "L1"]);
    expect(reorderLayer(doc(), "L2", -5).layers.map((l) => l.id)).toEqual(["L2", "L1"]);
  });

  test("reorderLayer keeps each layer's colour and ignores locked layers", () => {
    const before = doc();
    const moved = reorderLayer(before, "L1", 1);
    const colorOf = (d: MapDocument, id: string) => d.layers.find((l) => l.id === id)!.color;
    expect(colorOf(moved, "L1")).toBe(layerColor(before.layers[0]!, 0));
    expect(colorOf(moved, "L2")).toBe(layerColor(before.layers[1]!, 1));
    const locked = {
      layers: before.layers.map((l) => (l.id === "L1" ? { ...l, locked: true } : l)),
    };
    expect(reorderLayer(locked, "L1", 1)).toBe(locked);
  });

  test("removing the last layer leaves one fresh empty layer", () => {
    const single = { layers: [doc().layers[0]!] };
    const result = removeLayer(single, "L1");
    expect(result.layers).toHaveLength(1);
    expect(result.layers[0]!.id).not.toBe("L1");
    expect(result.layers[0]!.shapes).toEqual([]);
    expect(removeLayer(single, "missing")).toBe(single);
    expect(removeLayer(doc(), "L1").layers.map((l) => l.id)).toEqual(["L2"]);
  });
});

describe("terrain groups", () => {
  const spec = {
    preset: "island" as const,
    seed: 1,
    size: 64,
    origin: { x: 0, y: 0 },
  };
  const sq = (id: string, group?: string): Shape => ({
    id,
    anchors: [corner(0, 0), corner(1, 0), corner(1, 1)],
    closed: true,
    fill: "#fff",
    stroke: null,
    strokeWidth: 1,
    ...(group && { group, terrain: spec }),
  });
  const grouped: MapDocument = {
    layers: [
      {
        id: "l",
        name: "l",
        visible: true,
        locked: false,
        shapes: [sq("a", "g"), sq("b", "g"), sq("c")],
      },
    ],
  };

  test("expandToGroups adds every member of a group and leaves loose shapes alone", () => {
    expect(expandToGroups(grouped, ["a"]).sort()).toEqual(["a", "b"]);
    expect(expandToGroups(grouped, ["c"])).toEqual(["c"]);
  });

  test("moving a terrain shape moves its origin too", () => {
    expect(moveShape(sq("a", "g"), 3, 4).terrain!.origin).toEqual({ x: 3, y: 4 });
  });
});

describe("replaceShapes", () => {
  test("puts the new shapes where the last removed one was", () => {
    const d = doc();
    const result = replaceShapes(d, ["a"], [shape("n1"), shape("n2")]);
    expect(result.layers[0]!.shapes.map((s) => s.id)).toEqual(["n1", "n2", "b"]);
  });

  test("keeps untouched shapes in order and inserts above the topmost removed one", () => {
    const d = doc();
    d.layers[0]!.shapes = [shape("x"), shape("a"), shape("y"), shape("b"), shape("z")];
    const result = replaceShapes(d, ["a", "b"], [shape("n")]);
    expect(result.layers[0]!.shapes.map((s) => s.id)).toEqual(["x", "y", "n", "z"]);
  });
});

describe("replaceShapes across layers", () => {
  test("lands in the topmost layer that held a removed shape", () => {
    const d = doc();
    d.layers.push({ id: "L2", name: "Two", visible: true, locked: false, shapes: [shape("c")] });
    const result = replaceShapes(d, ["a", "c"], [shape("n")]);
    expect(result.layers[0]!.shapes.map((s) => s.id)).toEqual(["b"]);
    expect(result.layers[1]!.shapes.map((s) => s.id)).toEqual(["n"]);
  });
});

describe("layer colours", () => {
  test("new layers get a colour and can be recoloured", () => {
    const added = addLayer(doc(), "Hills");
    const layer = added.layers.at(-1)!;
    expect(layer.color).toBeDefined();
    expect(setLayerColor(added, layer.id, "#123456").layers.at(-1)!.color).toBe("#123456");
  });
});

describe("moveShapesToLayer", () => {
  test("moves shapes onto the top of another layer", () => {
    const d = doc();
    d.layers.push({ id: "L2", name: "Two", visible: true, locked: false, shapes: [shape("c")] });
    const result = moveShapesToLayer(d, ["a"], "L2");
    expect(result.layers[0]!.shapes.map((s) => s.id)).toEqual(["b"]);
    expect(result.layers[1]!.shapes.map((s) => s.id)).toEqual(["c", "a"]);
  });
});

describe("renameShapes", () => {
  test("names the given shapes and clears the name when empty", () => {
    const named = renameShapes(doc(), ["a", "b"], "  Isle  ");
    expect(named.layers[0]!.shapes.map((s) => s.name)).toEqual(["Isle", "Isle"]);
    const cleared = renameShapes(named, ["a"], " ");
    expect("name" in cleared.layers[0]!.shapes[0]!).toBe(false);
    expect(cleared.layers[0]!.shapes[1]!.name).toBe("Isle");
  });
});

describe("selectionCenter", () => {
  test("is the middle of the combined bounds, null for no shapes", () => {
    expect(selectionCenter(doc(), ["a", "c"])).toEqual({ x: 5, y: 5 });
    expect(selectionCenter(doc(), ["nope"])).toBeNull();
  });
});

describe("transformShapes", () => {
  const point = (d: MapDocument, id: string, i: number) => {
    const { x, y } = findShape(d, id)!.shape.anchors[i]!;
    return [Math.round(x * 1e6) / 1e6, Math.round(y * 1e6) / 1e6];
  };

  test("rotates 90 degrees around the selection centre", () => {
    const rotated = transformShapes(doc(), ["a"], { angle: Math.PI / 2 });
    expect(point(rotated, "a", 0)).toEqual([10, 0]);
    expect(point(rotated, "a", 1)).toEqual([10, 10]);
  });

  test("scales around the selection centre and scales handles", () => {
    const original = doc();
    const curved = updateShape(original, "a", (s) => ({
      ...s,
      anchors: s.anchors.map((a) => ({ ...a, outX: 2 })),
    }));
    const scaled = transformShapes(curved, ["a"], { scale: 2 });
    expect(point(scaled, "a", 0)).toEqual([-6, -5]);
    expect(findShape(scaled, "a")!.shape.anchors[0]!.outX).toBe(4);
  });

  test("ignores a non-positive scale and unknown ids", () => {
    const original = doc();
    expect(transformShapes(original, ["a"], { scale: 0 })).toBe(original);
    expect(transformShapes(original, ["nope"], { angle: 1 })).toBe(original);
  });

  test("rotation drops the terrain spec, scaling resizes it", () => {
    const terrain = { preset: "island" as const, seed: 1, size: 10, origin: { x: 0, y: 0 } };
    const base = updateShape(doc(), "a", (s) => ({ ...s, terrain }));
    expect(
      findShape(transformShapes(base, ["a"], { angle: 1 }), "a")!.shape.terrain,
    ).toBeUndefined();
    const scaled = findShape(transformShapes(base, ["a"], { scale: 2 }), "a")!.shape.terrain!;
    expect(scaled.size).toBe(20);
    expect(scaled.origin).toEqual({ x: -5, y: -5 });
  });
});

describe("locked shapes", () => {
  const lockedDoc = () => setShapesLocked(doc(), ["a"], true);

  test("cannot be edited, moved or removed", () => {
    const doc = lockedDoc();
    expect(updateShape(doc, "a", (s) => moveShape(s, 5, 5))).toBe(doc);
    expect(removeShape(doc, "a")).toBe(doc);
  });

  test("can be unlocked and then edited", () => {
    const doc = setShapesLocked(lockedDoc(), ["a"], false);
    expect(removeShape(doc, "a")).not.toBe(doc);
  });
});

describe("moveAnchors", () => {
  test("moves only the listed anchors, keeping their handles relative", () => {
    const base = {
      ...shape("m"),
      anchors: [corner(0, 0), { ...corner(10, 0), outX: 2, outY: 0 }, corner(10, 10)],
    };
    const moved = moveAnchors(base, [1], 5, 3);
    expect(moved.anchors[0]).toEqual(base.anchors[0]!);
    expect(moved.anchors[1]).toMatchObject({ x: 15, y: 3, outX: 2 });
  });
});

describe("insertAnchor", () => {
  test("splits a straight segment at the nearest point", () => {
    const result = insertAnchor(shape("i"), { x: 4, y: 0.5 }, 2)!;
    expect(result.index).toBe(1);
    expect(result.shape.anchors.length).toBe(4);
    expect(result.shape.anchors[1]!.x).toBeCloseTo(4, 0);
    expect(result.shape.anchors[1]!.y).toBeCloseTo(0, 1);
  });

  test("returns null when the point is farther than the tolerance", () => {
    expect(insertAnchor(shape("i"), { x: 5, y: 8 }, 2)).toBeNull();
  });

  test("splits the closing segment of a closed shape at the end", () => {
    const result = insertAnchor(shape("i", true), { x: 5, y: 5 }, 1)!;
    expect(result.index).toBe(3);
    expect(result.shape.anchors.length).toBe(4);
  });

  test("keeps a curve's shape: the new anchor lies on the original curve", () => {
    const curved = {
      ...shape("i"),
      anchors: [
        { ...corner(0, 0), outX: 0, outY: 10 },
        { ...corner(10, 0), inX: 0, inY: 10 },
      ],
    };
    const result = insertAnchor(curved, { x: 5, y: 7.5 }, 1)!;
    expect(result.shape.anchors[1]!.x).toBeCloseTo(5, 1);
    expect(result.shape.anchors[1]!.y).toBeCloseTo(7.5, 1);
  });
});

describe("bandIdsOf", () => {
  const band = (id: string, group: string): Shape => ({
    ...shape(id, true),
    group,
    role: "contour",
  });
  const withBands: MapDocument = {
    layers: [
      {
        id: "L",
        name: "L",
        visible: true,
        locked: false,
        shapes: [
          { ...shape("land1", true), group: "g1" },
          band("band1", "g1"),
          { ...shape("land2", true), group: "g2" },
          band("band2", "g2"),
        ],
      },
    ],
  };

  test("returns the bands that share a group with the given shapes, even if unselected", () => {
    expect(bandIdsOf(withBands, [withBands.layers[0]!.shapes[0]!])).toEqual(["band1"]);
  });

  test("returns nothing for shapes without a group", () => {
    expect(bandIdsOf(withBands, [shape("loose", true)])).toEqual([]);
  });
});

describe("addTopography", () => {
  const terrain = { preset: "island" as const, seed: 1, size: 64, origin: { x: 0, y: 0 } };
  const land = (id: string, extra: Partial<Shape> = {}): Shape => ({
    ...shape(id, true),
    anchors: [corner(0, 0), corner(400, 0), corner(400, 400), corner(0, 400)],
    ...extra,
  });
  const layerOf = (shapes: Shape[]): MapDocument => ({
    layers: [{ id: "L", name: "L", visible: true, locked: false, shapes }],
  });
  const stale: Shape = { ...shape("old", true), group: "g", role: "contour" };

  test("adds bands to a hand-drawn landmass and groups them with it", () => {
    const shapes = addTopography(layerOf([land("a"), shape("other", true)]), ["a"], 4).layers[0]!
      .shapes;
    const bands = shapes.filter((s) => s.role === "contour");
    expect(bands).toHaveLength(4);
    expect(shapes[0]!.id).toBe("a");
    expect(shapes.at(-1)!.id).toBe("other");
    expect(new Set(shapes.slice(0, 5).map((s) => s.group)).size).toBe(1);
    expect(shapes[0]!.group).toBeDefined();
  });

  test("replaces existing bands and records the level count on generated terrain", () => {
    const doc = layerOf([land("a", { group: "g", terrain }), stale]);
    const shapes = addTopography(doc, ["a"], 3).layers[0]!.shapes;
    expect(shapes.some((s) => s.id === "old")).toBe(false);
    expect(shapes.filter((s) => s.role === "contour")).toHaveLength(3);
    expect(shapes[0]!.terrain!.topography).toBe(3);
  });

  test("a selected road does not change the bands around selected land", () => {
    const island = land("island", { group: "terrain" });
    const road: Shape = { ...land("road"), closed: false, line: "road", fill: null };
    const bands = (doc: MapDocument) =>
      doc.layers[0]!.shapes.filter(({ role }) => role === "contour").map(({ anchors }) => anchors);
    const plain = addTopography(layerOf([island]), ["island"], 3);
    const mixed = addTopography(layerOf([island, road]), ["island", "road"], 3);
    expect(bands(mixed)).toHaveLength(3);
    expect(bands(mixed)).toEqual(bands(plain));
    expect(findShape(mixed, "road")?.shape).toBe(road);
  });

  test("leaves lakes, sea and open paths alone", () => {
    const doc = layerOf([
      land("lake", { role: "lake" }),
      land("sea", { role: "sea" }),
      { ...land("path"), closed: false, line: "road", fill: null },
    ]);
    expect(addTopography(doc, ["lake", "sea", "path"], 4)).toEqual(doc);
  });
});

describe("addInterior", () => {
  const interior = generateInterior({
    kind: "house",
    size: "small",
    seed: 4,
    origin: { x: 0, y: 0 },
  });

  test("a floor connects both ways to multiple floors across a save", () => {
    const floor = (x: number) =>
      generateInterior({ kind: "house", size: "small", seed: 4, origin: { x, y: 0 } });
    const plans = [floor(-600), interior, floor(600)];
    const map = plans.reduce(addInterior, { layers: [] } as MapDocument);
    const [a, b, c] = plans.map((plan) => plan.floors[0]!.id) as [string, string, string];
    const linked = toggleInteriorLink(toggleInteriorLink(map, a, b), b, c);
    const saved = parseSvg(serializeSvg(linked));
    expect(destinations(saved, b)).toEqual([a, c]);
    expect(destinations(saved, a)).toEqual([b]);
    expect(destinations(toggleInteriorLink(saved, b, a), b)).toEqual([c]);
    expect(destinations(removeShape(saved, b), a)).toEqual([]);
    expect(toggleInteriorLink(map, a, a)).toBe(map);
    expect(toggleInteriorLink(map, a, "missing")).toBe(map);
  });

  test("appends one interior layer with tagged floors, walls and details", () => {
    const original = doc();
    const next = addInterior(original, interior);
    expect(next.layers.map((layer) => layer.name)).toEqual(["One", "Two", "Interior"]);
    const parts: (string | undefined)[] = next.layers[2]!.shapes.map((shape) => shape.part);
    expect(parts).toEqual([
      ...interior.floors.map(() => "floor"),
      ...interior.walls.map(() => "wall"),
      ...interior.details.map(() => "detail"),
    ]);
    expect(next.layers[2]!.shapes.map((shape) => shape.id)).toEqual(
      [...interior.floors, ...interior.walls, ...interior.details].map((shape) => shape.id),
    );
    expect(next.layers[0]).toBe(original.layers[0]!);
  });

  test("does not mutate the input and adds one layer per interior", () => {
    const original = doc();
    const snapshot = structuredClone(original);
    const twice = addInterior(addInterior(original, interior), interior);
    expect(original).toEqual(snapshot);
    expect(twice.layers).toHaveLength(4);
  });
});

describe("replaceWithInterior", () => {
  test("leaves only the interior layers and keeps the map name", () => {
    const interior = generateInterior({
      kind: "house",
      size: "small",
      seed: 4,
      origin: { x: 0, y: 0 },
    });
    const next = replaceWithInterior({ ...doc(), name: "Cellar" }, interior);
    expect(next.name).toBe("Cellar");
    expect(next.layers.map((layer) => layer.name)).toEqual(["Interior"]);
  });
});

describe("stretchShapes", () => {
  const rect = (): MapDocument => ({
    layers: [
      {
        id: "l",
        name: "L",
        visible: true,
        locked: false,
        shapes: [
          {
            id: "r",
            anchors: [corner(0, 0), corner(10, 0), corner(10, 10), corner(0, 10)],
            closed: true,
            fill: "#fff",
            stroke: null,
            strokeWidth: 0,
          },
        ],
      },
    ],
  });

  test("stretches along one axis and pins the given coordinate", () => {
    const next = stretchShapes(rect(), ["r"], "x", 0, 2);
    const xs = findShape(next, "r")!.shape.anchors.map((anchor) => anchor.x);
    const ys = findShape(next, "r")!.shape.anchors.map((anchor) => anchor.y);
    expect(xs).toEqual([0, 20, 20, 0]);
    expect(ys).toEqual([0, 0, 10, 10]);
  });

  test("pinning the far side grows toward the near side", () => {
    const next = stretchShapes(rect(), ["r"], "y", 10, 1.5);
    expect(findShape(next, "r")!.shape.anchors.map((anchor) => anchor.y)).toEqual([-5, -5, 10, 10]);
  });
});

describe("doorFrame", () => {
  test("returns the floor patch and both jambs of the clicked door, not other doors", () => {
    const interior = generateInterior({
      kind: "tavern",
      size: "small",
      seed: 1,
      origin: { x: 0, y: 0 },
    });
    const full = replaceWithInterior({ layers: [] }, interior);
    const doors = interior.details.filter((s) => s.name === "Door");
    const frame = doorFrame(full, doors[0]!.id)!;
    expect(frame).toHaveLength(3);
    expect(frame).toEqual(expect.arrayContaining(doors.slice(0, 3).map((s) => s.id)));
    expect(doorFrame(full, interior.walls[0]!.id)).toBeNull();
  });
});

describe("ungroupShapes", () => {
  test("drops the group from the given shapes only", () => {
    const grouped: MapDocument = {
      layers: [
        {
          id: "l",
          name: "L",
          visible: true,
          locked: false,
          shapes: [
            { ...shape("a"), group: "g" },
            { ...shape("b"), group: "g" },
          ],
        },
      ],
    };
    const next = ungroupShapes(grouped, ["a"]);
    expect(findShape(next, "a")!.shape.group).toBeUndefined();
    expect(findShape(next, "b")!.shape.group).toBe("g");
  });
});

test("right-clicking a group member starts from the same endpoint as selecting the group", () => {
  const map = doc();
  for (const member of map.layers[0]!.shapes) member.group = "stairs";
  expect(interiorEndpoint(map, ["b"])).toBe("a");
  expect(interiorEndpoint(map, ["b", "a"])).toBe("a");
  expect(interiorEndpoint(map, ["c"])).toBe("c");
  expect(interiorEndpoint(map, ["a", "c"])).toBeNull();
  expect(interiorEndpoint(map, ["c", "a"])).toBeNull();
  expect(interiorEndpoint(map, [])).toBeNull();
  expect(interiorEndpoint(map, ["missing"])).toBeNull();
});

test("baking furniture and a floor preserves external connections and drops internal ones", () => {
  const map = doc();
  map.layers[1]!.shapes[0] = moveShape(shape("c"), 40, 0);
  map.interiorLinks = [
    ["a", "c"],
    ["c", "b"],
    ["b", "a"],
  ];
  const baked = parseSvg(serializeSvg(bakeInterior(map, ["a", "c"])));
  expect(expandToGroups(baked, ["a"])).toEqual(["a", "c"]);
  expect(destinations(baked, "a")).toEqual(["b"]);
  expect(destinations(baked, "b")).toEqual(["a"]);
  expect(bakeInterior(map, ["a"])).toBe(map);
  expect(bakeInterior(map, ["a", "missing"])).toBe(map);
  map.layers[1]!.locked = true;
  expect(bakeInterior(map, ["a", "c"])).toBe(map);
  map.layers[1]!.locked = false;
  map.layers[0]!.shapes[0]!.locked = true;
  expect(bakeInterior(map, ["a", "c"])).toBe(map);
});

test("lines join visible object centers and follow the baked selection", () => {
  const map = doc();
  map.layers[1]!.shapes[0] = moveShape(shape("c"), 40, 0);
  const baked = bakeInterior(toggleInteriorLink(map, "a", "b"), ["a", "c"]);
  expect(connectionLines(baked)).toEqual([{ from: { x: 25, y: 5 }, to: { x: 5, y: 5 } }]);
  expect(connectionLines(removeShape(baked, "b"))).toEqual([]);
  baked.layers[0]!.visible = false;
  expect(connectionLines(baked)).toEqual([]);
  expect(connectionLines(doc())).toEqual([]);
});
