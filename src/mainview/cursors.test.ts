import { describe, expect, test } from "bun:test";
import { cursorStyle } from "./cursors";

const TOOLS = ["select", "direct", "pen", "hand", "rotate", "scale"] as const;

describe("cursorStyle", () => {
  test("embeds the layer colour", () => {
    expect(decodeURIComponent(cursorStyle("pen", "#e4572e"))).toContain('stroke="#e4572e"');
  });

  test("every tool has its own icon and a native fallback", () => {
    const styles = TOOLS.map((tool) => cursorStyle(tool, "#000"));
    expect(new Set(styles).size).toBe(TOOLS.length);
    for (const style of styles) expect(style.endsWith(", auto")).toBe(true);
  });
});
