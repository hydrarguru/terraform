import { describe, expect, test } from "bun:test";
import { cursorStyle, panelCursor, settingsCursor } from "./cursors";

const TOOLS = [
  "select",
  "direct",
  "pen",
  "paint",
  "hand",
  "rotate",
  "scale",
  "stretch",
  "marker",
  "furniture",
] as const;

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

describe("marker cursor", () => {
  test("uses the selected marker type's icon", () => {
    const castle = decodeURIComponent(cursorStyle("marker", "#000", false, "castle"));
    const port = decodeURIComponent(cursorStyle("marker", "#000", false, "port"));
    expect(castle).not.toBe(port);
    expect(castle).toContain("M22 11H2");
  });

  test("centres the hotspot", () => {
    expect(cursorStyle("marker", "#000", false, "castle")).toContain(" 12 12,");
  });
});

describe("furniture cursor", () => {
  test("uses the selected furniture type's icon", () => {
    const types = ["table", "chair", "bed", "chest", "shelf", "barrel"] as const;
    const styles = types.map((type) => cursorStyle("furniture", "#000", false, "castle", type));
    expect(new Set(styles).size).toBe(types.length);
  });
});

test("the path cursor is a centred crosshair", () => {
  expect(cursorStyle("path", "#000")).toBe(cursorStyle("shape", "#000"));
  expect(cursorStyle("path", "#000")).toContain(" 12 12,");
});

test("paint targets the center of the brush and supports filled cursors", () => {
  const style = cursorStyle("paint", "#123456", true);
  expect(style).toContain(" 12 12,");
  expect(decodeURIComponent(style)).toContain('fill="#123456"');
});

describe("materials panel cursor", () => {
  test("uses the generated cursor in custom mode", () => {
    const style = cursorStyle("select", "#123456");
    expect(panelCursor("custom", style)).toBe(style);
  });

  test("does not replace native panel cursors", () => {
    const style = cursorStyle("select", "#123456");
    expect(panelCursor("native", style)).toBeUndefined();
  });
});

describe("settings modal cursor", () => {
  test("uses a custom select cursor", () => {
    expect(settingsCursor("custom", "outline", "#123456")).toBe(cursorStyle("select", "#123456"));
  });

  test("does not replace native settings cursors", () => {
    expect(settingsCursor("native", "filled", "#123456")).toBeUndefined();
  });
});
