import { describe, expect, test } from "bun:test";
import { createAutosave, parseTags } from "./editing";

describe("parseTags", () => {
  test("splits on commas, trims, drops empties and duplicates", () => {
    expect(parseTags(" coast, trade ,, coast ,")).toEqual(["coast", "trade"]);
  });

  test("empty text gives no tags", () => {
    expect(parseTags("  ")).toEqual([]);
  });
});

describe("createAutosave", () => {
  test("saves once with the latest value after the quiet period", async () => {
    const saved: string[] = [];
    const autosave = createAutosave(async (value: string) => void saved.push(value), 20);
    autosave.schedule("a");
    autosave.schedule("ab");
    expect(saved).toEqual([]);
    await Bun.sleep(60);
    expect(saved).toEqual(["ab"]);
  });

  test("flush saves a pending value immediately and only once", async () => {
    const saved: string[] = [];
    const autosave = createAutosave(async (value: string) => void saved.push(value), 20);
    autosave.schedule("a");
    await autosave.flush();
    expect(saved).toEqual(["a"]);
    await Bun.sleep(60);
    expect(saved).toEqual(["a"]);
  });

  test("flush with nothing pending saves nothing", async () => {
    const saved: string[] = [];
    const autosave = createAutosave(async (value: string) => void saved.push(value), 20);
    await autosave.flush();
    expect(saved).toEqual([]);
  });
});
