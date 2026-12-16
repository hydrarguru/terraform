import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseEntry } from "../core/entries/entry";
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

describe("map svg", () => {
  test("readMapSvg returns null on a fresh world and creates no maps folder", async () => {
    const world = await openWorld(root);
    expect(await world.readMapSvg()).toBeNull();
    expect(existsSync(join(root, "maps"))).toBe(false);
  });

  test("writeMapSvg then readMapSvg round-trips and a second write replaces the first", async () => {
    const world = await openWorld(root);
    await world.writeMapSvg("<svg>one</svg>");
    expect(await world.readMapSvg()).toBe("<svg>one</svg>");
    await world.writeMapSvg("<svg>two</svg>");
    expect(await world.readMapSvg()).toBe("<svg>two</svg>");
  });

  test("writing leaves no temp file behind", async () => {
    const world = await openWorld(root);
    await world.writeMapSvg("<svg/>");
    expect(await readdir(join(root, "maps"))).toEqual(["map.svg"]);
  });
});

describe("interior map svg", () => {
  test("a named map round-trips and leaves the world map alone", async () => {
    const world = await openWorld(root);
    await world.writeMapSvg("<svg>world</svg>");
    await world.writeMapSvg("<svg>inn</svg>", "Inn");
    expect(await world.readMapSvg("Inn")).toBe("<svg>inn</svg>");
    expect(await world.readMapSvg()).toBe("<svg>world</svg>");
  });

  test("an entry named map does not overwrite the world map", async () => {
    const world = await openWorld(root);
    await world.writeMapSvg("<svg>world</svg>");
    await world.writeMapSvg("<svg>entry</svg>", "Map");
    await world.writeMapSvg("<svg>entry</svg>", "map");
    expect(await world.readMapSvg()).toBe("<svg>world</svg>");
  });

  test("a missing named map reads as null", async () => {
    const world = await openWorld(root);
    expect(await world.readMapSvg("Nowhere")).toBeNull();
  });

  test("unsafe names reject and write nothing", async () => {
    const world = await openWorld(root);
    for (const name of ["../x", "a/b", "", "..", "a\\b"]) {
      await expect(world.writeMapSvg("<svg/>", name)).rejects.toThrow();
      await expect(world.readMapSvg(name)).rejects.toThrow();
    }
    expect((await readdir(root)).sort()).toEqual(["entries", "images"]);
  });

  test("renameMapSvg moves a named map and ignores a missing one", async () => {
    const world = await openWorld(root);
    await world.renameMapSvg("Ghost", "Spirit");
    expect(await world.readMapSvg("Spirit")).toBeNull();
    await world.writeMapSvg("<svg>inn</svg>", "Inn");
    await world.renameMapSvg("Inn", "Tavern");
    expect(await world.readMapSvg("Inn")).toBeNull();
    expect(await world.readMapSvg("Tavern")).toBe("<svg>inn</svg>");
    await expect(world.renameMapSvg("Tavern", "../x")).rejects.toThrow();
  });
});
