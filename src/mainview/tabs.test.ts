import { describe, expect, test } from "bun:test";
import { closeTab, cycleTab, openTab, renameTab } from "./tabs";

describe("openTab", () => {
  test("appends a new entry", () => {
    expect(openTab(["a"], "b")).toEqual(["a", "b"]);
  });

  test("keeps an already open entry in place", () => {
    expect(openTab(["a", "b"], "a")).toEqual(["a", "b"]);
  });
});

describe("closeTab", () => {
  test("closing the active tab selects its right neighbour", () => {
    expect(closeTab(["a", "b", "c"], "b", "b")).toEqual({ tabs: ["a", "c"], selected: "c" });
  });

  test("closing the last active tab selects its left neighbour", () => {
    expect(closeTab(["a", "b"], "b", "b")).toEqual({ tabs: ["a"], selected: "a" });
  });

  test("closing the only tab selects nothing", () => {
    expect(closeTab(["a"], "a", "a")).toEqual({ tabs: [], selected: null });
  });

  test("closing a background tab keeps the selection", () => {
    expect(closeTab(["a", "b"], "a", "b")).toEqual({ tabs: ["b"], selected: "b" });
  });
});

describe("renameTab", () => {
  test("renames in place", () => {
    expect(renameTab(["a", "b", "c"], "b", "x")).toEqual(["a", "x", "c"]);
  });
});

describe("cycleTab", () => {
  test("steps forward and wraps", () => {
    expect(cycleTab(["a", "b"], "a", 1)).toBe("b");
    expect(cycleTab(["a", "b"], "b", 1)).toBe("a");
  });

  test("steps back and wraps", () => {
    expect(cycleTab(["a", "b"], "a", -1)).toBe("b");
  });

  test("with no tabs there is nothing to select", () => {
    expect(cycleTab([], null, 1)).toBeNull();
  });
});
