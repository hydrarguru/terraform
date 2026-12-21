import { describe, expect, test } from "bun:test";
import { accentColor, readAccentHue, saveAccentHue } from "./accent";

const memory = () => {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
};

describe("accent hue", () => {
  test("defaults to green", () => {
    expect(readAccentHue(memory())).toBe(145);
  });

  test("returns a saved hue", () => {
    const storage = memory();
    saveAccentHue(storage, 250);
    expect(readAccentHue(storage)).toBe(250);
  });

  test("falls back to green for an unknown stored value", () => {
    const storage = memory();
    storage.setItem("terra.accent.hue", "nonsense");
    expect(readAccentHue(storage)).toBe(145);
  });
});

describe("accent color", () => {
  test("matches the light theme accent", () => {
    expect(accentColor(250, false)).toBe("oklch(48% 0.075 250)");
  });

  test("matches the dark theme accent", () => {
    expect(accentColor(250, true)).toBe("oklch(74% 0.09 250)");
  });
});
