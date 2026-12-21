import { describe, expect, test } from "bun:test";
import { hitShape, shapeBounds } from "../geometry/bezier";
import { mergeableShapes, unionShapes } from "./merge";
import { type Shape, corner } from "./vector";

const square = (x: number, y: number, side: number): Shape => ({
  id: `${x},${y}`,
  anchors: [corner(x, y), corner(x + side, y), corner(x + side, y + side), corner(x, y + side)],
  closed: true,
  fill: "#6a9a55",
  stroke: "#000",
  strokeWidth: 2,
});

describe("unionShapes", () => {
  test("overlapping shapes become one covering both", () => {
    const merged = unionShapes([square(0, 0, 100), square(60, 0, 100)]);
    expect(merged).toHaveLength(1);
    const bounds = shapeBounds(merged[0]!);
    expect(bounds.minX).toBeLessThan(2);
    expect(bounds.maxX).toBeGreaterThan(158);
    expect(merged[0]!.group).toBeUndefined();
    expect(merged[0]!.fill).toBe("#6a9a55");
  });

  test("merged floors stay floors", () => {
    const floor = (x: number): Shape => ({ ...square(x, 0, 100), part: "floor" });
    expect(unionShapes([floor(0), floor(60)])[0]!.part).toBe("floor");
    expect(unionShapes([square(0, 0, 100)])[0]!.part).toBeUndefined();
  });

  test("disjoint shapes stay separate", () => {
    const parts = unionShapes([square(0, 0, 50), square(200, 0, 50)]);
    expect(parts).toHaveLength(2);
    expect(parts[0]!.group).toBeDefined();
    expect(parts[0]!.group).toBe(parts[1]!.group);
  });
});

describe("mergeableShapes", () => {
  test("allows multiple sea shapes to be merged", () => {
    const sea = (id: string): Shape => ({ ...square(0, 0, 100), id, role: "sea" });

    expect(mergeableShapes([sea("a"), sea("b")])).toHaveLength(2);
  });

  test("does not mix sea shapes with land or lakes", () => {
    const sea: Shape = { ...square(0, 0, 100), role: "sea" };

    expect(mergeableShapes([sea, square(0, 0, 100)])).toEqual([]);
  });
});

describe("unionShapes with holes", () => {
  test("keeps a lake that no other shape covers", () => {
    const ring: Shape = {
      ...square(0, 0, 200),
      holes: [square(60, 60, 80).anchors],
    };
    const merged = unionShapes([ring, square(150, 0, 100)]);
    expect(merged).toHaveLength(1);
    expect(merged[0]!.holes).toHaveLength(1);
  });

  test("fills a lake another shape covers", () => {
    const ring: Shape = { ...square(0, 0, 200), holes: [square(60, 60, 80).anchors] };
    const merged = unionShapes([ring, square(50, 50, 100)]);
    expect(merged[0]!.holes).toBeUndefined();
  });
});

describe("an island inside a lake", () => {
  test("keeps the lake and the island as separate regions", () => {
    const land: Shape = { ...square(0, 0, 400), holes: [square(100, 100, 200).anchors] };
    const merged = unionShapes([land, square(180, 180, 40)]);
    expect(merged).toHaveLength(2);
    expect(merged.filter((shape) => shape.holes?.length === 1)).toHaveLength(1);
  });

  test("an island bigger than the lake fills it", () => {
    const land: Shape = { ...square(0, 0, 400), holes: [square(100, 100, 100).anchors] };
    const merged = unionShapes([land, square(80, 80, 160)]);
    expect(merged).toHaveLength(1);
    expect(merged[0]!.holes).toBeUndefined();
  });
});

describe("carving lakes out of land", () => {
  test("a lake inside the land becomes a hole", () => {
    const carved = unionShapes([square(0, 0, 400)], [square(100, 100, 150)]);
    expect(carved).toHaveLength(1);
    expect(carved[0]!.holes).toHaveLength(1);
  });

  test("a lake over the coast bites out part of the land", () => {
    const carved = unionShapes([square(0, 0, 200)], [square(150, 50, 200)]);
    expect(carved).toHaveLength(1);
    expect(carved[0]!.holes).toBeUndefined();
    expect(hitShape(carved[0]!, 180, 100, 0.1)).toBe(false);
    expect(hitShape(carved[0]!, 50, 100, 0.1)).toBe(true);
  });

  test("merged lakes stay marked as lakes", () => {
    const lake = (x: number): Shape => ({ ...square(x, 0, 100), role: "lake" });
    expect(unionShapes([lake(0), lake(60)])[0]!.role).toBe("lake");
  });

  test("merged seas stay marked as seas", () => {
    const sea = (x: number): Shape => ({ ...square(x, 0, 100), role: "sea" });
    expect(unionShapes([sea(0), sea(60)])[0]!.role).toBe("sea");
  });

  test("paint on merged shapes carries over once", () => {
    const stroke = {
      source: "#123456",
      width: 4,
      opacity: 1,
      points: [
        { x: 50, y: 50 },
        { x: 120, y: 50 },
      ],
    };
    const copy = { ...stroke, points: stroke.points.map((point) => ({ ...point })) };
    const merged = unionShapes([
      { ...square(0, 0, 100), paint: [stroke] },
      { ...square(60, 0, 100), paint: [copy] },
    ]);
    expect(merged[0]!.paint).toEqual([stroke]);
  });

  test("paint goes only to the island it crosses", () => {
    const stroke = { source: "#123456", width: 4, opacity: 1, points: [{ x: 10, y: 10 }] };
    const parts = unionShapes([{ ...square(0, 0, 50), paint: [stroke] }, square(200, 0, 50)]);
    const painted = parts.find((part) => shapeBounds(part).maxX < 100);
    const plain = parts.find((part) => shapeBounds(part).minX > 100);
    expect(painted!.paint).toEqual([stroke]);
    expect(plain!.paint).toBeUndefined();
  });
});
