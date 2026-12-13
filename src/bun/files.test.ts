import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseEntry } from "../core/entry";
import { encodeChunk } from "../core/chunk";
import { CHUNK_SIZE, SEA_LEVEL } from "../core/terrain";
import { isValidEntryName, openWorld } from "./files";

let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "terra-"));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const entry = (name: string, body = "text") => ({
  ...parseEntry(name, ""),
  type: "place" as const,
  tags: ["coast"],
  body,
});

describe("openWorld", () => {
  test("creates both subfolders in an empty folder and lists no entries", async () => {
    const world = await openWorld(root);
    expect(existsSync(join(root, "entries"))).toBe(true);
    expect(existsSync(join(root, "images"))).toBe(true);
    expect(await world.listEntries()).toEqual([]);
  });
});

describe("entries", () => {
  test("write then read round-trips", async () => {
    const world = await openWorld(root);
    await world.writeEntry(entry("Aldermere"));
    expect(await world.readEntry("Aldermere")).toEqual(entry("Aldermere"));
  });

  test("a leftover temp file from a crash is not listed", async () => {
    const world = await openWorld(root);
    await world.writeEntry(entry("Aldermere"));
    await writeFile(join(root, "entries", "Half.md.tmp"), "partial");
    expect((await world.listEntries()).map((e) => e.name)).toEqual(["Aldermere"]);
  });

  test("writing leaves no temp file behind", async () => {
    const world = await openWorld(root);
    await world.writeEntry(entry("Aldermere"));
    expect(await readdir(join(root, "entries"))).toEqual(["Aldermere.md"]);
  });

  test("delete removes the entry", async () => {
    const world = await openWorld(root);
    await world.writeEntry(entry("Aldermere"));
    await world.deleteEntry("Aldermere");
    expect(await world.listEntries()).toEqual([]);
  });

  test("rename moves the file", async () => {
    const world = await openWorld(root);
    await world.writeEntry(entry("Old"));
    await world.renameFile("Old", "New");
    expect((await world.listEntries()).map((e) => e.name)).toEqual(["New"]);
  });

  test("rename onto an existing name rejects and changes nothing", async () => {
    const world = await openWorld(root);
    await world.writeEntry(entry("A", "first"));
    await world.writeEntry(entry("B", "second"));
    await expect(world.renameFile("A", "B")).rejects.toThrow();
    expect((await world.readEntry("A")).body).toBe("first");
    expect((await world.readEntry("B")).body).toBe("second");
  });
});

describe("name safety", () => {
  test.each(["../secret", "a/b", "a\\b", "a:b", ".hidden", "", "x\u0000y", ".."])(
    "rejects %p everywhere and touches nothing outside entries",
    async (name) => {
      expect(isValidEntryName(name)).toBe(false);
      const world = await openWorld(root);
      await expect(world.readEntry(name)).rejects.toThrow();
      await expect(world.writeEntry(entry(name))).rejects.toThrow();
      await expect(world.deleteEntry(name)).rejects.toThrow();
      await expect(world.renameFile(name, "ok")).rejects.toThrow();
      expect(await readdir(root)).toEqual(["entries", "images"]);
    },
  );

  test("accepts names with spaces and unicode", () => {
    expect(isValidEntryName("Captain Venn")).toBe(true);
    expect(isValidEntryName("Åland")).toBe(true);
  });
});

describe("saveImage", () => {
  test("a name clash stores under a new name and keeps the first file", async () => {
    const world = await openWorld(root);
    const first = await world.saveImage("a.png", new Uint8Array([1]));
    const second = await world.saveImage("a.png", new Uint8Array([2]));
    expect(first).toBe("a.png");
    expect(second).not.toBe(first);
    expect([...(await readFile(join(root, "images", first)))]).toEqual([1]);
    expect([...(await readFile(join(root, "images", second)))]).toEqual([2]);
  });

  test("rejects names that escape the images folder", async () => {
    const world = await openWorld(root);
    await expect(world.saveImage("../x.png", new Uint8Array([1]))).rejects.toThrow();
    expect(await readdir(root)).toEqual(["entries", "images"]);
  });

  test("readImage returns the stored bytes", async () => {
    const world = await openWorld(root);
    const stored = await world.saveImage("a.png", new Uint8Array([7, 8]));
    expect([...(await world.readImage(stored))]).toEqual([7, 8]);
  });

  test("readImage rejects names that escape the images folder", async () => {
    const world = await openWorld(root);
    await expect(world.readImage("../entries/x.md")).rejects.toThrow();
  });
});

describe("map chunks", () => {
  const sampleChunk = (painted = false, fill = 100) => ({
    preset: "continent" as const,
    seed: 1,
    painted,
    heights: new Uint8Array(CHUNK_SIZE * CHUNK_SIZE).fill(fill),
  });

  test("readMap on a fresh world returns defaults and no chunks", async () => {
    const world = await openWorld(root);
    expect(await world.readMap()).toEqual({
      chunkSize: CHUNK_SIZE,
      seaLevel: SEA_LEVEL,
      seed: 1,
      chunks: [],
    });
  });

  test("no maps folder exists until the first write", async () => {
    const world = await openWorld(root);
    await world.readMap();
    expect(existsSync(join(root, "maps"))).toBe(false);
  });

  test("writeChunk then readChunks round-trips, including negative coordinates", async () => {
    const world = await openWorld(root);
    await world.writeChunk({ x: -3, y: -7 }, sampleChunk(true, 42));
    const [found, missing] = await world.readChunks([
      { x: -3, y: -7 },
      { x: 0, y: 0 },
    ]);
    expect(found).toEqual(sampleChunk(true, 42));
    expect(missing).toBeNull();
  });

  test("readMap lists written chunks with painted flags", async () => {
    const world = await openWorld(root);
    await world.writeChunk({ x: 0, y: 0 }, sampleChunk(false));
    await world.writeChunk({ x: 1, y: 0 }, sampleChunk(true));
    expect((await world.readMap()).chunks).toEqual([
      { x: 0, y: 0, painted: false },
      { x: 1, y: 0, painted: true },
    ]);
  });

  test("a corrupt chunk file reads as null and others still load", async () => {
    const world = await openWorld(root);
    await world.writeChunk({ x: 0, y: 0 }, sampleChunk());
    await writeFile(join(root, "maps", "1_0.json"), "garbage");
    const [good, bad] = await world.readChunks([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ]);
    expect(good).not.toBeNull();
    expect(bad).toBeNull();
  });

  test("readMap rebuilds the index when map.json is deleted", async () => {
    const first = await openWorld(root);
    await first.writeChunk({ x: 2, y: -1 }, sampleChunk(true));
    await rm(join(root, "maps", "map.json"));
    const reopened = await openWorld(root);
    expect((await reopened.readMap()).chunks).toEqual([{ x: 2, y: -1, painted: true }]);
  });

  test("readMap picks up a chunk file the index lacks and drops one that is gone", async () => {
    const first = await openWorld(root);
    await first.writeChunk({ x: 0, y: 0 }, sampleChunk());
    await first.writeChunk({ x: 1, y: 0 }, sampleChunk());
    await rm(join(root, "maps", "1_0.json"));
    await writeFile(join(root, "maps", "5_5.json"), encodeChunk(sampleChunk()));
    const reopened = await openWorld(root);
    expect((await reopened.readMap()).chunks.map(({ x, y }) => `${x}_${y}`)).toEqual([
      "0_0",
      "5_5",
    ]);
  });

  test("deleteChunk removes it from disk and index", async () => {
    const world = await openWorld(root);
    await world.writeChunk({ x: 0, y: 0 }, sampleChunk());
    await world.deleteChunk({ x: 0, y: 0 });
    expect(existsSync(join(root, "maps", "0_0.json"))).toBe(false);
    expect((await world.readMap()).chunks).toEqual([]);
  });

  test("concurrent writes all end up in the index", async () => {
    const world = await openWorld(root);
    await Promise.all([0, 1, 2, 3, 4].map((x) => world.writeChunk({ x, y: 0 }, sampleChunk())));
    expect((await world.readMap()).chunks.length).toBe(5);
    const reopened = await openWorld(root);
    expect((await reopened.readMap()).chunks.length).toBe(5);
  });
});
