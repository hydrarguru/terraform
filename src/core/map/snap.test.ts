import { expect, test } from "bun:test";
import { snapToPaths } from "./snap";
import { type Layer, type Shape, corner } from "./vector";

const path = (id: string, ...xs: number[]): Shape => ({
  id,
  anchors: xs.map((x) => corner(x, 0)),
  closed: false,
  fill: null,
  stroke: "#000",
  strokeWidth: 2,
});

const layer = (id: string, shapes: Shape[], flags: Partial<Layer> = {}): Layer => ({
  id,
  name: id,
  visible: true,
  locked: false,
  shapes,
  ...flags,
});

test("snaps to the nearest anchor or endpoint inside the radius", () => {
  const doc = { layers: [layer("a", [path("road", 0, 20, 50), path("trail", 23, 80)])] };
  expect(snapToPaths(doc, { x: 21, y: 1 }, 4)).toEqual({ x: 20, y: 0 });
  expect(snapToPaths(doc, { x: 50, y: 4 }, 4)).toEqual({ x: 50, y: 0 });
});

test("returns the original point outside the radius or on an empty map", () => {
  const point = { x: 10, y: 0 };
  expect(snapToPaths({ layers: [layer("a", [path("road", 0, 20)])] }, point, 4)).toBe(point);
  expect(snapToPaths({ layers: [] }, point, 4)).toBe(point);
});

test("skips closed shapes, locked shapes, hidden and locked layers, and the ignored shape", () => {
  const doc = {
    layers: [
      layer("a", [
        { ...path("polygon", 1, 25, 30), closed: true },
        { ...path("locked", 2, 20), locked: true },
        path("current", 3, 25),
        path("eligible", 8, 40),
      ]),
      layer("hidden", [path("hidden-path", 4, 25)], { visible: false }),
      layer("locked", [path("locked-path", 5, 25)], { locked: true }),
    ],
  };
  expect(snapToPaths(doc, { x: 0, y: 0 }, 10, "current")).toEqual({ x: 8, y: 0 });
});
