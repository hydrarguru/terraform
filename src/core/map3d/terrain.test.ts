import { expect, test } from "bun:test";
import { corner, type MapDocument, type Shape } from "../map/vector";
import { landHeights, terrainMesh, worldHeightField } from "./terrain";

const box = (id: string, a: number, b: number, role?: Shape["role"]): Shape => ({
  id,
  role,
  anchors: [corner(a, a), corner(b, a), corner(b, b), corner(a, b)],
  closed: true,
  fill: "green",
  stroke: null,
  strokeWidth: 0,
});
const map = (shapes: Shape[], visible = true): MapDocument => ({
  layers: [{ id: "land", name: "Land", visible, locked: false, shapes }],
});

test("raises an island from a flat coastline to its configured peak", () => {
  const doc = map([box("island", 0, 100)]);
  const field = landHeights(doc, 0.1);
  expect(field).not.toBeNull();
  const { heights, size } = field!;
  expect(heights[0]).toBe(0);
  expect(heights[2 * size + (size >> 1)]).toBe(0);
  expect(heights[(size >> 1) * (size + 1)]).toBeCloseTo(10);
  expect(heights.every((height) => height >= 0 && height <= 10)).toBe(true);
  expect(landHeights(doc, 0.1)).toEqual(field);
});

test("keeps lakes flat and excludes sea, contour, open and hidden shapes from land", () => {
  const sea = box("sea", -100, 200, "sea");
  const band = box("band", 40, 60, "contour");
  const lake = box("lake", 40, 60, "lake");
  const open = { ...box("line", 10, 20), closed: false };
  expect(landHeights(map([sea, band, lake, open]))).toBeNull();
  expect(landHeights(map([box("hidden", 0, 100)], false))).toBeNull();
  const field = landHeights(map([sea, box("island", 0, 100), lake, band]))!;
  expect(field.heights[(field.size >> 1) * (field.size + 1)]).toBe(0);
  expect(field.heights.some((height) => height > 0)).toBe(true);
});

test("covers the requested world extent even where it has no land", () => {
  const field = landHeights(map([box("island", 0, 100)]), 0.08, {
    minX: -100,
    minY: -100,
    maxX: 200,
    maxY: 200,
  })!;
  expect(field.originX).toBeLessThan(-100);
  expect(field.originX + field.cell * (field.size - 1)).toBeGreaterThan(200);
});

test("maps heights to Y and winds every triangle upwards", () => {
  const mesh = terrainMesh({
    size: 2,
    originX: 10,
    originY: -4,
    cell: 2,
    heights: Float32Array.of(0, 1, 2, 0),
  });
  expect([...mesh.positions]).toEqual([10, 0, -4, 12, 1, -4, 10, 2, -2, 12, 0, -2]);
  expect([...mesh.uvs]).toEqual([0, 0, 1, 0, 0, 1, 1, 1]);
  expect(mesh.indices.length).toBe(6);
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const [a, b, c] = Array.from(mesh.indices.slice(i, i + 3), (index) => index * 3);
    const x = (n: number) => mesh.positions[n]!;
    const z = (n: number) => mesh.positions[n + 2]!;
    expect((z(b!) - z(a!)) * (x(c!) - x(a!)) - (x(b!) - x(a!)) * (z(c!) - z(a!))).toBeGreaterThan(
      0,
    );
  }
});

test("gives a sea-only map a flat surface and a fully hidden map no surface", () => {
  const sea = box("sea", -100, 100, "sea");
  const field = worldHeightField(map([sea]));
  expect(field).not.toBeNull();
  expect(field?.heights.every((height) => height === 0)).toBe(true);
  expect(worldHeightField(map([sea], false))).toBeNull();
});
