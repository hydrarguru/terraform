import { describe, expect, test } from "bun:test";
import { cursorProperties, cursorStyle, handCursor } from "./cursors";

const TOOLS = [
  "select",
  "direct",
  "pen",
  "paint",
  "hand",
  "rotate",
  "scale",
  "stretch",
  "text",
  "marker",
  "furniture",
] as const;

describe("cursorStyle", () => {
  test("outline cursors keep black ink inside a rim of the given colour", () => {
    for (const tool of TOOLS) {
      const outline = decodeURIComponent(cursorStyle(tool, "#e4572e"));
      expect(outline).toContain('stroke="#e4572e" stroke-width="4"');
      expect(outline).toContain('stroke="#000" stroke-width="1.5"');
    }
  });

  test("filled cursors use the given colour as ink inside a white rim", () => {
    for (const tool of TOOLS) {
      const filled = decodeURIComponent(cursorStyle(tool, "#e4572e", true));
      expect(filled).toContain('stroke="#fff" stroke-width="4"');
      expect(filled).toContain('stroke="#e4572e" stroke-width="1.5"');
    }
  });

  test("the select hotspot sits on the arrow tip", () => {
    const style = cursorStyle("select", "#000");
    expect(decodeURIComponent(style)).toContain('viewBox="-4 -4 32 32"');
    expect(decodeURIComponent(style)).toContain("M4 2v");
    expect(style).toContain(" 8 6,");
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
    expect(cursorStyle("marker", "#000", false, "castle")).toContain(" 16 16,");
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
  expect(cursorStyle("path", "#000")).toContain(" 16 16,");
});

test("paint targets the center of the brush and supports filled cursors", () => {
  const style = cursorStyle("paint", "#123456", true);
  expect(style).toContain(" 16 16,");
  expect(decodeURIComponent(style)).toContain('fill="#123456"');
});

describe("hand cursor", () => {
  test("opens to the hand tool's cursor", () => {
    expect(handCursor(0, "#123456", false)).toBe(cursorStyle("hand", "#123456"));
  });

  test("lowers the fingertips step by step as the grip closes", () => {
    const fingertip = (grip: number) =>
      Number(decodeURIComponent(handCursor(grip, "#123456", false)).match(/M6 14V([\d.]+)/)![1]);
    expect(fingertip(0.5)).toBeGreaterThan(fingertip(0));
    expect(fingertip(1)).toBeGreaterThan(fingertip(0.5));
  });

  test("keeps the hotspot still while the grip changes", () => {
    for (const grip of [0, 0.5, 1])
      expect(handCursor(grip, "#123456", true)).toEndWith(" 16 16, auto");
  });
});

describe("cursorProperties", () => {
  test("gives every interface role a distinct cursor in the given colour and style", () => {
    const outline = cursorProperties("#123456", false);
    expect(Object.keys(outline)).toEqual([
      "--cursor-select",
      "--cursor-text",
      "--cursor-resize",
      "--cursor-crosshair",
    ]);
    expect(new Set(Object.values(outline)).size).toBe(4);
    expect(outline["--cursor-select"]).toBe(cursorStyle("select", "#123456"));
    expect(cursorProperties("#123456", true)["--cursor-select"]).toBe(
      cursorStyle("select", "#123456", true),
    );
  });
});
