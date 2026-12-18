import { expect, test } from "bun:test";
import { generateIsland } from "./generate";
import { editMaterials } from "./ops";
import { generateInterior } from "./interior";
import { materialTargets } from "./pick";
import { parseSvg, serializeSvg } from "./svg";
import { emptyDocument } from "./vector";

const material = { tile: "data:image/jpeg;base64,AA==", size: 96 };
const origin = { x: 0, y: 0 };

test("terrain material applies to land and leaves contours and lakes solid", () => {
  const params = { seed: 1, size: 64, origin, material, topography: 3 };
  const shapes = generateIsland({ ...params, preset: "island" });
  expect(shapes.find((shape) => !shape.role)?.material).toEqual(material);
  expect(shapes.find((shape) => shape.role === "contour")?.material).toBeUndefined();
  const lake = generateIsland({ ...params, preset: "lake" }).find((shape) => shape.role === "lake");
  expect(lake).toBeDefined();
  expect(lake?.material).toBeUndefined();
});

test("interior material applies to floors and survives reopening the SVG", () => {
  const { floors, walls, details } = generateInterior({
    kind: "tavern",
    size: "medium",
    seed: 1,
    origin,
    material,
  });
  expect(floors.length).toBeGreaterThan(1);
  expect(floors.every((floor) => floor.material === material)).toBe(true);
  expect([...walls, ...details].every((shape) => !shape.material)).toBe(true);
  const doc = emptyDocument();
  doc.layers[0]!.shapes = [...floors, ...walls, ...details];
  const svg = serializeSvg(doc);
  expect(svg.match(/<pattern /g)).toHaveLength(1);
  expect(parseSvg(svg).layers[0]?.shapes[0]?.material).toEqual(material);
  expect(parseSvg(svg).layers[0]?.shapes[0]?.fill).toBe(floors[0]?.fill);
  expect(
    parseSvg(svg.replace(material.tile, "https://example.test/tile.jpg")).layers[0]?.shapes[0]
      ?.material,
  ).toBeUndefined();
});

test("dropping on selected terrain targets editable fills across the selection", () => {
  const doc = emptyDocument();
  const shapes = generateIsland({ seed: 1, size: 64, origin, preset: "island", topography: 3 });
  const land = shapes.find((s) => !s.role)!;
  doc.layers[0]!.shapes = [
    ...shapes,
    { ...land, id: "second" },
    { ...land, id: "locked", locked: true },
    { ...land, id: "line", fill: null },
    { ...land, id: "outside" },
  ];
  const ids = doc.layers[0]!.shapes.slice(0, -1).map((s) => s.id);
  const contour = shapes.find((s) => s.role === "contour")!;
  expect(materialTargets(doc, [contour.id], contour.id)).toEqual([contour.id]);
  expect(materialTargets(doc, ids, land.id)).toEqual([...shapes.map((s) => s.id), "second"]);
  expect(materialTargets(doc, ids, "outside")).toEqual(["outside"]);
  expect(materialTargets(doc, ids, null)).toEqual([]);
  doc.layers[0]!.locked = true;
  expect(materialTargets(doc, ids, land.id)).toEqual([]);
});

test("applying, scaling and clearing a texture preserves each underlying fill", () => {
  const doc = emptyDocument();
  const [land] = generateIsland({ seed: 1, size: 64, origin, preset: "island" });
  doc.layers[0]!.shapes = [
    land!,
    { ...land!, id: "bare" },
    { ...land!, id: "locked", locked: true },
  ];
  const ids = [land!.id, "bare", "locked"];
  expect(materialTargets(doc, [], land!.id)).toEqual([land!.id]);
  const applied = editMaterials(doc, [land!.id, "locked"], material);
  expect(applied.layers[0]!.shapes[0]!.material).toEqual(material);
  expect(applied.layers[0]!.shapes[2]!.material).toBeUndefined();
  const scaled = parseSvg(serializeSvg(editMaterials(applied, ids, 144)));
  expect(scaled.layers[0]!.shapes[0]!.material).toEqual({ ...material, size: 144 });
  expect(scaled.layers[0]!.shapes[1]!.material).toBeUndefined();
  const cleared = editMaterials(scaled, ids, null);
  expect(cleared.layers[0]!.shapes[0]!.material).toBeUndefined();
  expect(cleared.layers[0]!.shapes[0]!.fill).toBe(land!.fill);
  expect(land!.material).toBeUndefined();
});
