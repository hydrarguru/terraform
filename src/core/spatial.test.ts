import { describe, expect, test } from "bun:test";
import { createGridIndex } from "./spatial";

const box = (minX: number, minY: number, maxX: number, maxY: number) => ({
  minX,
  minY,
  maxX,
  maxY,
});

describe("createGridIndex", () => {
  test("query returns only shapes whose bounds overlap", () => {
    const index = createGridIndex(100);
    index.insert("a", box(0, 0, 10, 10));
    index.insert("b", box(500, 500, 510, 510));
    expect(index.query(box(-5, -5, 20, 20))).toEqual(["a"]);
  });

  test("remove makes a shape disappear", () => {
    const index = createGridIndex(100);
    index.insert("a", box(0, 0, 10, 10));
    index.remove("a");
    expect(index.query(box(-5, -5, 20, 20))).toEqual([]);
  });

  test("a shape spanning thousands of cells is still found from a small query", () => {
    const index = createGridIndex(10);
    index.insert("big", box(0, 0, 10_000, 10_000));
    expect(index.query(box(5000, 5000, 5001, 5001))).toEqual(["big"]);
    expect(index.query(box(20_000, 0, 20_010, 10))).toEqual([]);
  });

  test("a query over a huge area returns every overlapping shape quickly", () => {
    const index = createGridIndex(256);
    for (let i = 0; i < 10_000; i++) index.insert(`s${i}`, box(i * 300, 0, i * 300 + 50, 50));
    const started = performance.now();
    const found = index.query(box(-1e9, -1e9, 1e9, 1e9));
    expect(found.length).toBe(10_000);
    expect(performance.now() - started).toBeLessThan(50);
  });

  test("results have no duplicates", () => {
    const index = createGridIndex(10);
    index.insert("a", box(0, 0, 35, 35));
    expect(index.query(box(0, 0, 100, 100))).toEqual(["a"]);
  });

  test("insert of an existing id replaces its old bounds", () => {
    const index = createGridIndex(100);
    index.insert("a", box(0, 0, 10, 10));
    index.insert("a", box(900, 900, 910, 910));
    expect(index.query(box(0, 0, 20, 20))).toEqual([]);
    expect(index.query(box(890, 890, 920, 920))).toEqual(["a"]);
  });

  test("shapes with non-finite bounds are ignored", () => {
    const index = createGridIndex(100);
    index.insert("bad", box(NaN, 0, 10, 10));
    expect(index.query(box(-1e9, -1e9, 1e9, 1e9))).toEqual([]);
  });
});
