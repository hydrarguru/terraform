import { describe, expect, test } from "bun:test";
import { formatShortcut } from "./shortcuts";

describe("formatShortcut", () => {
  test("uses Mac symbols without separators on macOS", () => {
    expect(formatShortcut(["Mod", "Shift", "B"], true)).toBe("⌘⇧B");
    expect(formatShortcut(["Ctrl", "Tab"], true)).toBe("⌃Tab");
  });

  test("spells out modifiers joined with + elsewhere", () => {
    expect(formatShortcut(["Mod", "Shift", "B"], false)).toBe("Ctrl+Shift+B");
    expect(formatShortcut(["Ctrl", "Tab"], false)).toBe("Ctrl+Tab");
  });
});
