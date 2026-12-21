import { expect, test } from "bun:test";
import { furnitureShapes, FURNITURE_TYPES, generateInterior } from "../map/interior";
import { addInterior, replaceWithInterior } from "../map/ops";
import { emptyDocument } from "../map/vector";
import { interiorParts } from "./interior";

test("turns a generated tavern into floors, walls, window panes and furniture", () => {
  const tavern = generateInterior({
    kind: "tavern",
    size: "medium",
    seed: 9,
    windows: 0.25,
    origin: { x: 0, y: 0 },
  });
  const doc = replaceWithInterior(emptyDocument(), tavern);
  const parts = interiorParts(doc);
  expect(parts.floors.map(({ id }) => id)).toEqual(tavern.floors.map(({ id }) => id));
  expect(parts.walls.length).toBeGreaterThan(tavern.walls.length * 4);
  expect(parts.panes.length).toBeGreaterThan(0);
  expect(parts.panes).toHaveLength(tavern.details.filter(({ name }) => name === "Window").length);
  expect(parts.props.length).toBeGreaterThan(0);
  expect(
    parts.props.every(({ shape }) => shape.closed && !["Door", "Window"].includes(shape.name!)),
  ).toBe(true);
});

test("assigns every furniture type a purpose-specific height", () => {
  const details = FURNITURE_TYPES.flatMap((type) => furnitureShapes(type, { x: 0, y: 0 }));
  const desk = { ...details[0]!, id: "desk", name: "Desk" };
  const doc = replaceWithInterior(emptyDocument(), {
    floors: [],
    walls: [],
    details: [...details, desk],
  });
  const { props } = interiorParts(doc);
  const height = (name: string) =>
    props.find(({ shape }) => shape.name?.toLowerCase() === name)?.height;
  expect(height("desk")).toBe(2.5);
  for (const type of FURNITURE_TYPES) {
    expect(height(type)).toBeGreaterThan(0);
    expect(height(type)).not.toBe(height("desk"));
  }
  expect(height("table")).toBeGreaterThan(height("chair")!);
});

test("omits hidden layers and leaves unrelated documents empty", () => {
  const empty = { floors: [], walls: [], props: [], panes: [] };
  expect(interiorParts(emptyDocument())).toEqual(empty);
  const doc = replaceWithInterior(
    emptyDocument(),
    generateInterior({
      kind: "tavern",
      size: "medium",
      seed: 9,
      windows: 0.25,
      origin: { x: 0, y: 0 },
    }),
  );
  expect(
    interiorParts({ layers: doc.layers.map((layer) => ({ ...layer, visible: false })) }),
  ).toEqual(empty);
  const shed = generateInterior({
    kind: "house",
    size: "small",
    seed: 2,
    origin: { x: 900, y: 0 },
  });
  const both = addInterior(doc, shed);
  expect(interiorParts(both).floors).toHaveLength(
    doc.layers[0]!.shapes.filter((s) => s.part === "floor").length + shed.floors.length,
  );
  const hiddenShed = { layers: both.layers.map((layer, i) => ({ ...layer, visible: i === 0 })) };
  expect(interiorParts(hiddenShed)).toEqual(interiorParts(doc));
});
