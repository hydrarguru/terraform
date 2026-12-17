import { expect, test } from "bun:test";
import { generateIsland } from "./generate";
import { generateInterior } from "./interior";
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
