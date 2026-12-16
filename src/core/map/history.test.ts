import { describe, expect, test } from "bun:test";
import { createHistory } from "./history";
import type { MapDocument } from "./vector";

const doc = (name: string): MapDocument => ({
  layers: [{ id: "l", name, visible: true, locked: false, shapes: [] }],
});

describe("createHistory", () => {
  test("undo and redo walk back and forth", () => {
    const history = createHistory(doc("0"));
    history.commit(doc("1"));
    history.commit(doc("2"));
    expect(history.undo()!.layers[0]!.name).toBe("1");
    expect(history.undo()!.layers[0]!.name).toBe("0");
    expect(history.redo()!.layers[0]!.name).toBe("1");
    expect(history.current.layers[0]!.name).toBe("1");
  });

  test("commit after undo clears redo", () => {
    const history = createHistory(doc("0"));
    history.commit(doc("1"));
    history.undo();
    history.commit(doc("x"));
    expect(history.canRedo).toBe(false);
    expect(history.redo()).toBeNull();
  });

  test("the limit drops the oldest snapshot", () => {
    const history = createHistory(doc("0"), 2);
    ["1", "2", "3"].forEach((name) => history.commit(doc(name)));
    history.undo();
    history.undo();
    expect(history.current.layers[0]!.name).toBe("1");
    expect(history.undo()).toBeNull();
  });

  test("undo at the start returns null and canUndo is false", () => {
    const history = createHistory(doc("0"));
    expect(history.canUndo).toBe(false);
    expect(history.undo()).toBeNull();
  });
});
