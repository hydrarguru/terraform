import { expect, test } from "bun:test";
import { corner, type Shape } from "../map/vector";
import { wallPieces, type Opening3D, type WallPiece } from "./walls";

const wall: Shape = {
  id: "wall",
  anchors: [corner(0, 0), corner(20, 0)],
  closed: false,
  fill: null,
  stroke: "black",
  strokeWidth: 2,
};
const opening = (left: number, right: number, base = 0, top = 14): Opening3D => ({
  polygon: [
    { x: left, y: -2 },
    { x: right, y: -2 },
    { x: right, y: 2 },
    { x: left, y: 2 },
  ],
  base,
  top,
});
const span = ({ footprint }: WallPiece) => [
  Math.min(...footprint.map(({ x }) => x)),
  Math.max(...footprint.map(({ x }) => x)),
];
const bounds = (piece: WallPiece) => [...span(piece), piece.base, piece.top];

test("extrudes a stroke to its specified width and height", () => {
  const pieces = wallPieces([wall], [], 14);
  expect(pieces.map(bounds)).toEqual([[0, 20, 0, 14]]);
  expect(pieces[0]!.footprint.map(({ y }) => y).sort()).toEqual([-1, -1, 1, 1]);
});

test("cuts a door clean through a wall and leaves unrelated openings alone", () => {
  expect(
    wallPieces(
      [wall],
      [opening(7, 11), opening(30, 40), { ...opening(1, 2), polygon: [] }],
      14,
    ).map(bounds),
  ).toEqual([
    [0, 7, 0, 14],
    [11, 20, 0, 14],
  ]);
});

test("keeps sill and lintel and handles overlapping openings", () => {
  expect(wallPieces([wall], [opening(7, 11, 4, 10)], 14).map(bounds)).toEqual([
    [0, 7, 0, 14],
    [7, 11, 0, 4],
    [7, 11, 10, 14],
    [11, 20, 0, 14],
  ]);
  expect(wallPieces([wall], [opening(7, 11), opening(9, 12)], 14).map(bounds)).toEqual([
    [0, 7, 0, 14],
    [12, 20, 0, 14],
  ]);
});

test("clips a diagonal wall with reversed opening winding", () => {
  const cut = opening(6, 10);
  cut.polygon = cut.polygon.map(({ x, y }) => ({ x, y: y + x })).reverse();
  const diagonal = { ...wall, anchors: [corner(0, 0), corner(20, 20)] };
  const pieces = wallPieces([diagonal], [cut], 14);
  expect(pieces).toHaveLength(2);
  expect((pieces[0]!.footprint[1]!.x + pieces[0]!.footprint[2]!.x) / 2).toBeCloseTo(6);
  expect((pieces[1]!.footprint[0]!.x + pieces[1]!.footprint[3]!.x) / 2).toBeCloseTo(10);
});

test("overlaps adjacent closed wall runs at each corner and skips unstroked paths", () => {
  const room = {
    ...wall,
    anchors: [corner(0, 0), corner(20, 0), corner(20, 20), corner(0, 20)],
    closed: true,
  };
  const walls = wallPieces([room, { ...wall, stroke: null }], [], 14);
  expect(walls).toHaveLength(4);
  expect(span(walls[0]!)).toEqual([-1, 21]);
  expect(walls[3]!.footprint.map(({ y }) => y).sort((a, b) => a - b)).toEqual([-1, -1, 21, 21]);
});
