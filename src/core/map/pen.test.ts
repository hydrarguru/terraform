import { describe, expect, test } from "bun:test";
import { penDrag, penFinish, penPress, penUndo } from "./pen";

const press = (
  state: Parameters<typeof penPress>[0],
  x: number,
  y: number,
  radius: number | null = 5,
) => penPress(state, { x, y }, radius);

describe("pen", () => {
  test("press adds corner anchors", () => {
    const first = press(null, 0, 0);
    const second = press(first.state, 10, 0);
    expect(second.state!.anchors.map((a) => [a.x, a.y, a.outX])).toEqual([
      [0, 0, 0],
      [10, 0, 0],
    ]);
  });

  test("drag sets symmetric handles on the last anchor", () => {
    const pressed = press(null, 4, 4).state;
    const dragged = penDrag(pressed, { x: 9, y: 4 })!;
    expect(dragged.anchors[0]).toMatchObject({ outX: 5, outY: 0, inX: -5, inY: -0 });
  });

  test("pressing near the first anchor with 3 anchors closes the path", () => {
    let state = press(null, 0, 0).state;
    state = press(state, 10, 0).state;
    state = press(state, 10, 10).state;
    const result = press(state, 1, 1);
    expect(result.state).toBeNull();
    expect(result.closed!.length).toBe(3);
  });

  test("pressing near the first anchor with 2 anchors does not close", () => {
    let state = press(null, 0, 0).state;
    state = press(state, 10, 0).state;
    const result = press(state, 1, 1);
    expect(result.closed).toBeUndefined();
    expect(result.state!.anchors.length).toBe(3);
  });

  test("an open-only stroke stays open when pressed exactly on its first anchor", () => {
    let state = press(null, 0, 0, null).state;
    state = press(state, 10, 0, null).state;
    state = press(state, 10, 10, null).state;
    const result = press(state, 0, 0, null);
    expect(result.closed).toBeUndefined();
    expect(penFinish(result.state)).toHaveLength(4);
  });

  test("penFinish returns null with fewer than 2 anchors", () => {
    expect(penFinish(null)).toBeNull();
    expect(penFinish(press(null, 0, 0).state)).toBeNull();
    expect(penFinish(press(press(null, 0, 0).state, 5, 5).state)!.length).toBe(2);
  });

  test("penDrag on no path is a no-op", () => {
    expect(penDrag(null, { x: 1, y: 1 })).toBeNull();
  });
});

describe("penUndo and duplicate trimming", () => {
  test("penUndo removes the last anchor and clears the path when empty", () => {
    const two = press(press(null, 0, 0).state, 10, 0).state;
    expect(penUndo(two)!.anchors.length).toBe(1);
    expect(penUndo(penUndo(two))).toBeNull();
    expect(penUndo(null)).toBeNull();
  });

  test("penFinish drops a trailing anchor that repeats the previous position (double click)", () => {
    let state = press(null, 0, 0).state;
    state = press(state, 10, 0).state;
    state = press(state, 10, 0).state;
    expect(penFinish(state)!.length).toBe(2);
  });

  test("penFinish returns null when trimming leaves fewer than 2 anchors", () => {
    const state = press(press(null, 3, 3).state, 3, 3).state;
    expect(penFinish(state)).toBeNull();
  });
});
