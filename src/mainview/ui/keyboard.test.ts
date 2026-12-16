import { describe, expect, test } from "bun:test";
import {
  createTypeahead,
  findPrefixMatch,
  ignoresGlobalShortcuts,
  stepIndex,
  tabTarget,
} from "./keyboard";

describe("stepIndex", () => {
  test("vertical lists move with up and down", () => {
    expect(stepIndex(4, 1, "ArrowDown", "vertical", false)).toBe(2);
    expect(stepIndex(4, 1, "ArrowUp", "vertical", false)).toBe(0);
  });

  test("horizontal lists move with left and right and ignore up and down", () => {
    expect(stepIndex(4, 1, "ArrowRight", "horizontal", false)).toBe(2);
    expect(stepIndex(4, 1, "ArrowLeft", "horizontal", false)).toBe(0);
    expect(stepIndex(4, 1, "ArrowDown", "horizontal", false)).toBeNull();
  });

  test("home and end jump to the ends", () => {
    expect(stepIndex(4, 2, "Home", "vertical", false)).toBe(0);
    expect(stepIndex(4, 1, "End", "horizontal", false)).toBe(3);
  });

  test("clamps at the ends without wrapping", () => {
    expect(stepIndex(3, 2, "ArrowDown", "vertical", false)).toBe(2);
    expect(stepIndex(3, 0, "ArrowUp", "vertical", false)).toBe(0);
  });

  test("wraps around the ends when asked", () => {
    expect(stepIndex(3, 2, "ArrowDown", "vertical", true)).toBe(0);
    expect(stepIndex(3, 0, "ArrowUp", "vertical", true)).toBe(2);
  });

  test("with nothing focused, down goes to the first and up to the last", () => {
    expect(stepIndex(3, -1, "ArrowDown", "vertical", true)).toBe(0);
    expect(stepIndex(3, -1, "ArrowUp", "vertical", true)).toBe(2);
  });

  test("unhandled keys and empty lists give null", () => {
    expect(stepIndex(3, 1, "a", "vertical", true)).toBeNull();
    expect(stepIndex(0, -1, "ArrowDown", "vertical", true)).toBeNull();
  });
});

describe("tabTarget", () => {
  test("tab from the last item wraps to the first", () => {
    expect(tabTarget(3, 2, false)).toBe(0);
  });

  test("shift tab from the first item wraps to the last", () => {
    expect(tabTarget(3, 0, true)).toBe(2);
  });

  test("tab from the dialog itself enters at the right end", () => {
    expect(tabTarget(3, -1, false)).toBe(0);
    expect(tabTarget(3, -1, true)).toBe(2);
  });

  test("tab in the middle is left to the browser", () => {
    expect(tabTarget(3, 1, false)).toBeNull();
    expect(tabTarget(3, 1, true)).toBeNull();
  });

  test("a dialog with nothing focusable keeps focus on itself", () => {
    expect(tabTarget(0, -1, false)).toBe(-1);
  });
});

describe("findPrefixMatch", () => {
  const labels = ["Island", "Archipelago", "Atoll", "Bay"];

  test("finds the first label starting with the text", () => {
    expect(findPrefixMatch(labels, "b", 0)).toBe(3);
  });

  test("is case insensitive", () => {
    expect(findPrefixMatch(labels, "ISL", 3)).toBe(0);
  });

  test("repeating a letter cycles through matches after the current one", () => {
    expect(findPrefixMatch(labels, "a", 1)).toBe(2);
    expect(findPrefixMatch(labels, "a", 2)).toBe(1);
  });

  test("a longer prefix keeps the current match", () => {
    expect(findPrefixMatch(labels, "ar", 1)).toBe(1);
  });

  test("returns -1 when nothing matches", () => {
    expect(findPrefixMatch(labels, "z", 0)).toBe(-1);
  });
});

describe("ignoresGlobalShortcuts", () => {
  const element = (tagName: string, inside: string[] = [], editable = false) => ({
    tagName,
    isContentEditable: editable,
    closest: (selector: string) => (inside.some((role) => selector.includes(role)) ? {} : null),
  });

  test("text fields keep their keys", () => {
    expect(ignoresGlobalShortcuts(element("INPUT"), "v")).toBe(true);
    expect(ignoresGlobalShortcuts(element("TEXTAREA"), "v")).toBe(true);
    expect(ignoresGlobalShortcuts(element("DIV", [], true), "v")).toBe(true);
  });

  test("anything inside a dialog, menu or listbox keeps its keys", () => {
    expect(ignoresGlobalShortcuts(element("BUTTON", ["dialog"]), "v")).toBe(true);
    expect(ignoresGlobalShortcuts(element("BUTTON", ["menu"]), "Backspace")).toBe(true);
    expect(ignoresGlobalShortcuts(element("BUTTON", ["listbox"]), "Escape")).toBe(true);
  });

  test("space and enter activate a focused button", () => {
    expect(ignoresGlobalShortcuts(element("BUTTON"), " ")).toBe(true);
    expect(ignoresGlobalShortcuts(element("BUTTON"), "Enter")).toBe(true);
  });

  test("tool letters still work with a button focused", () => {
    expect(ignoresGlobalShortcuts(element("BUTTON"), "v")).toBe(false);
  });

  test("the plain page lets shortcuts through", () => {
    expect(ignoresGlobalShortcuts(element("DIV"), " ")).toBe(false);
    expect(ignoresGlobalShortcuts(null, "v")).toBe(false);
  });
});

describe("createTypeahead", () => {
  test("collects typed characters into a query", () => {
    const type = createTypeahead();
    expect(type("a")).toBe("a");
    expect(type("r")).toBe("ar");
  });

  test("repeating one letter keeps the query to that letter so matches cycle", () => {
    const type = createTypeahead();
    type("a");
    expect(type("a")).toBe("a");
    expect(type("a")).toBe("a");
  });

  test("ignores keys that are not characters", () => {
    const type = createTypeahead();
    expect(type("ArrowDown")).toBeNull();
    expect(type(" ")).toBeNull();
  });
});
