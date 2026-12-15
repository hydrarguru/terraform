import { describe, expect, test } from "bun:test";
import { cursorStyle } from "./cursors";

const TOOLS = ["select", "direct", "pen", "hand", "rotate", "scale", "marker"] as const;

describe("cursorStyle", () => {
  test("embeds the layer colour", () => {
    expect(decodeURIComponent(cursorStyle("pen", "#e4572e"))).toContain('stroke="#e4572e"');
  });

  test("filled cursors fill the icon with the layer colour", () => {
    expect(decodeURIComponent(cursorStyle("select", "#e4572e", true))).toContain('fill="#e4572e"');
    expect(decodeURIComponent(cursorStyle("select", "#e4572e"))).not.toContain('fill="#e4572e"');
  });

  test("every tool has its own icon and a native fallback", () => {
    const styles = TOOLS.map((tool) => cursorStyle(tool, "#000"));
    expect(new Set(styles).size).toBe(TOOLS.length);
    for (const style of styles) expect(style.endsWith(", auto")).toBe(true);
  });
});
