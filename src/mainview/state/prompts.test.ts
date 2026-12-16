import { describe, expect, test } from "bun:test";
import { ENTRY_TYPES } from "../../core/entries/entry";
import { arePromptsHidden, promptsFor, setPromptsHidden } from "./prompts";

const fakeStorage = () => {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
};

describe("promptsFor", () => {
  test.each(ENTRY_TYPES)("%s has between 3 and 5 prompts", (type) => {
    const prompts = promptsFor(type);
    expect(prompts.length).toBeGreaterThanOrEqual(3);
    expect(prompts.length).toBeLessThanOrEqual(5);
  });

  test("place prompts ask about residents and history", () => {
    expect(promptsFor("place")).toContain("Who lives here?");
    expect(promptsFor("place")).toContain("What is its history?");
  });
});

describe("hidden prompts", () => {
  test("default is shown", () => {
    expect(arePromptsHidden(fakeStorage(), "place")).toBe(false);
  });

  test("hiding persists per type", () => {
    const storage = fakeStorage();
    setPromptsHidden(storage, "place", true);
    expect(arePromptsHidden(storage, "place")).toBe(true);
    expect(arePromptsHidden(storage, "character")).toBe(false);
    setPromptsHidden(storage, "place", false);
    expect(arePromptsHidden(storage, "place")).toBe(false);
  });
});
