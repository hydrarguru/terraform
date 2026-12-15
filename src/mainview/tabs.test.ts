import { describe, expect, test } from "bun:test";
import { closeTab, cycleTab, openTab, readOpenTabs, renameTab, saveOpenTabs } from "./tabs";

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

const memory = () => {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
};

describe("saved tabs", () => {
  test("restores the tabs and selection saved for a world", () => {
    const storage = memory();
    saveOpenTabs(storage, "/w", { tabs: ["a", "b"], selected: "b", mapOpen: false });
    expect(readOpenTabs(storage, "/w", ["a", "b", "c"])).toEqual({
      tabs: ["a", "b"],
      selected: "b",
      mapOpen: false,
    });
  });

  test("restores the map view saved for a world", () => {
    const storage = memory();
    saveOpenTabs(storage, "/w", { tabs: ["a"], selected: "a", mapOpen: true });
    expect(readOpenTabs(storage, "/w", ["a"]).mapOpen).toBe(true);
  });

  test("keeps each world's tabs apart", () => {
    const storage = memory();
    saveOpenTabs(storage, "/one", { tabs: ["a"], selected: "a", mapOpen: true });
    expect(readOpenTabs(storage, "/two", ["a"])).toEqual({
      tabs: [],
      selected: null,
      mapOpen: false,
    });
  });

  test("drops entries that no longer exist and moves the selection to the first tab", () => {
    const storage = memory();
    saveOpenTabs(storage, "/w", { tabs: ["a", "gone", "b"], selected: "gone", mapOpen: false });
    expect(readOpenTabs(storage, "/w", ["a", "b"])).toEqual({
      tabs: ["a", "b"],
      selected: "a",
      mapOpen: false,
    });
  });

  test("starts empty when nothing was saved or the saved value is corrupt", () => {
    const storage = memory();
    expect(readOpenTabs(storage, "/w", ["a"])).toEqual({
      tabs: [],
      selected: null,
      mapOpen: false,
    });
    storage.setItem("terra.tabs:/w", "{not json");
    expect(readOpenTabs(storage, "/w", ["a"])).toEqual({
      tabs: [],
      selected: null,
      mapOpen: false,
    });
    storage.setItem("terra.tabs:/w", JSON.stringify({ tabs: "a", selected: 3, mapOpen: "yes" }));
    expect(readOpenTabs(storage, "/w", ["a"])).toEqual({
      tabs: [],
      selected: null,
      mapOpen: false,
    });
  });
});
