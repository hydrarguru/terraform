import { describe, expect, test } from "bun:test";
import { readAccentHue, saveAccentHue } from "./accent";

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
