import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bytesToBase64 } from "../core/chunk";
import { type Entry, parseEntry } from "../core/entry";
import { CHUNK_SIZE } from "../core/terrain";
import { openWorld } from "./files";
import { createService } from "./service";

let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "terra-"));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const setup = async () => {
  const world = await openWorld(root);
  return { world, service: createService(world) };
};

const withBody = (name: string, body: string) => ({ ...parseEntry(name, ""), body });

describe("save", () => {
  test("an existing entry cannot change its type", async () => {
    const { service } = await setup();
    await service.create({ name: "Aldermere", type: "place" });
    await service.save({
      entry: { ...withBody("Aldermere", "forged body"), type: "character" },
    });
    const read = await service.read({ name: "Aldermere" });
    expect(read.type).toBe("place");
    expect(read.body).toBe("forged body");
  });

  test("a failed read of an existing entry does not let the type change", async () => {
    const { world } = await setup();
    await world.writeEntry({ ...withBody("Aldermere", "body"), type: "place" });
    const failing = {
      ...world,
      readEntry: async () => {
        throw new Error("EIO");
      },
    };
    await createService(failing)
      .save({ entry: { ...withBody("Aldermere", "forged"), type: "character" } })
      .catch(() => {});
    expect((await world.readEntry("Aldermere")).type).toBe("place");
  });
});

describe("create", () => {
  test("writes a typed entry that list shows", async () => {
    const { service } = await setup();
    const created = await service.create({ name: "Aldermere", type: "place" });
    expect(created).toMatchObject({ name: "Aldermere", type: "place" });
    expect(await service.list({})).toEqual([{ name: "Aldermere", type: "place", tags: [] }]);
  });

  test("an existing name in any case returns an error and keeps the original", async () => {
    const { service } = await setup();
    await service.save({ entry: withBody("Aldermere", "original") });
    expect(await service.create({ name: "aldermere", type: "place" })).toHaveProperty("error");
    expect((await service.read({ name: "Aldermere" })).body).toBe("original");
    expect(await service.list({})).toHaveLength(1);
  });

  test("an invalid name returns an error", async () => {
    const { service } = await setup();
    expect(await service.create({ name: "../x", type: "idea" })).toHaveProperty("error");
    expect(await service.list({})).toEqual([]);
  });
});

describe("rename", () => {
  test("renames the file and rewrites links in other entries", async () => {
    const { service } = await setup();
    await service.save({ entry: withBody("Old", "me") });
    await service.save({ entry: withBody("A", "see [[Old]]") });
    expect(await service.rename({ oldName: "Old", newName: "New" })).toEqual({ ok: true });
    expect((await service.list({})).map((e) => e.name)).toEqual(["A", "New"]);
    expect((await service.read({ name: "A" })).body).toBe("see [[New]]");
    expect((await service.read({ name: "New" })).body).toBe("me");
  });

  test("onto an existing name returns an error and writes nothing", async () => {
    const { service } = await setup();
    await service.save({ entry: withBody("Old", "[[Old]]") });
    await service.save({ entry: withBody("Taken", "t") });
    await service.save({ entry: withBody("A", "see [[Old]]") });
    expect(await service.rename({ oldName: "Old", newName: "taken" })).toEqual({ error: "exists" });
    expect((await service.read({ name: "A" })).body).toBe("see [[Old]]");
    expect((await service.read({ name: "Old" })).body).toBe("[[Old]]");
  });

  test("a failed write leaves the old entry intact and the rename can be retried", async () => {
    const world = await openWorld(root);
    let failOn: string | null = "New";
    const flaky = {
      ...world,
      writeEntry: async (entry: Entry) => {
        if (entry.name === failOn) throw new Error("disk full");
        return world.writeEntry(entry);
      },
    };
    const service = createService(flaky);
    await service.save({ entry: withBody("Old", "me") });
    await service.save({ entry: withBody("A", "see [[Old]]") });
    await expect(service.rename({ oldName: "Old", newName: "New" })).rejects.toThrow();
    expect((await service.read({ name: "Old" })).body).toBe("me");
    failOn = null;
    expect(await service.rename({ oldName: "Old", newName: "New" })).toEqual({ ok: true });
    expect((await service.read({ name: "A" })).body).toBe("see [[New]]");
    expect((await service.list({})).map((e) => e.name)).toEqual(["A", "New"]);
  });

  test("a failure while rewriting a linking entry can be retried", async () => {
    const world = await openWorld(root);
    let failOn: string | null = null;
    const flaky = {
      ...world,
      writeEntry: async (entry: Entry) => {
        if (entry.name === failOn) throw new Error("disk full");
        return world.writeEntry(entry);
      },
    };
    const service = createService(flaky);
    await service.save({ entry: withBody("Old", "me") });
    await service.save({ entry: withBody("A", "[[Old]]") });
    await service.save({ entry: withBody("B", "[[Old]]") });
    failOn = "B";
    await expect(service.rename({ oldName: "Old", newName: "New" })).rejects.toThrow();
    failOn = null;
    expect(await service.rename({ oldName: "Old", newName: "New" })).toEqual({ ok: true });
    expect((await service.read({ name: "A" })).body).toBe("[[New]]");
    expect((await service.read({ name: "B" })).body).toBe("[[New]]");
  });

  test("an unknown entry returns an error", async () => {
    const { service } = await setup();
    expect(await service.rename({ oldName: "Nope", newName: "New" })).toEqual({ error: "missing" });
    expect(await service.list({})).toEqual([]);
  });

  test("rename keeps the stored type", async () => {
    const { service } = await setup();
    await service.create({ name: "Old", type: "faction" });
    expect(await service.rename({ oldName: "Old", newName: "New" })).toEqual({ ok: true });
    expect((await service.read({ name: "New" })).type).toBe("faction");
  });
});

describe("queries", () => {
  test("save updates backlinks, unresolved links, tags and search", async () => {
    const { service } = await setup();
    await service.save({ entry: withBody("Aldermere", "") });
    await service.save({
      entry: { ...withBody("Venn", "Sails to [[Aldermere]] past [[Ghost]]."), tags: ["crew"] },
    });
    expect(await service.backlinks({ name: "Aldermere" })).toEqual(["Venn"]);
    expect(await service.unresolved({})).toEqual([{ from: "Venn", target: "Ghost" }]);
    expect(await service.tags({})).toEqual([{ tag: "crew", count: 1 }]);
    expect(await service.search({ query: "sails" })).toEqual(["Venn"]);
  });

  test("remove deletes the entry", async () => {
    const { service } = await setup();
    await service.save({ entry: withBody("A", "") });
    await service.remove({ name: "A" });
    expect(await service.list({})).toEqual([]);
  });
});

describe("addImage", () => {
  test("decodes base64 and returns the stored name", async () => {
    const { service } = await setup();
    const stored = await service.addImage({ fileName: "a.png", base64: "AQID" });
    expect([...(await readFile(join(root, "images", stored)))]).toEqual([1, 2, 3]);
  });

  test("readImage returns a data url with the right mime type", async () => {
    const { service } = await setup();
    const stored = await service.addImage({ fileName: "a.png", base64: "AQID" });
    expect(await service.readImage({ fileName: stored })).toBe("data:image/png;base64,AQID");
    const jpg = await service.addImage({ fileName: "b.JPG", base64: "AQID" });
    expect(await service.readImage({ fileName: jpg })).toBe("data:image/jpeg;base64,AQID");
  });
});

describe("map", () => {
  const payload = (heights: Uint8Array) => ({
    preset: "island" as const,
    seed: 3,
    painted: false,
    heights: bytesToBase64(heights),
  });
  const full = () => new Uint8Array(CHUNK_SIZE * CHUNK_SIZE).fill(90);

  test("mapInfo returns an empty map for a new world", async () => {
    const { service } = await setup();
    expect((await service.mapInfo({})).chunks).toEqual([]);
  });

  test("saveChunk then readChunks returns the same payload", async () => {
    const { service } = await setup();
    await service.saveChunk({ coord: { x: -1, y: 2 }, chunk: payload(full()) });
    expect(await service.readChunks({ coords: [{ x: -1, y: 2 }] })).toEqual([payload(full())]);
  });

  test("readChunks returns null for a chunk that was never saved", async () => {
    const { service } = await setup();
    expect(await service.readChunks({ coords: [{ x: 9, y: 9 }] })).toEqual([null]);
  });

  test("removeChunk makes the chunk disappear from mapInfo", async () => {
    const { service } = await setup();
    await service.saveChunk({ coord: { x: 0, y: 0 }, chunk: payload(full()) });
    await service.removeChunk({ coord: { x: 0, y: 0 } });
    expect((await service.mapInfo({})).chunks).toEqual([]);
  });

  test("saveChunk rejects heights of the wrong length", async () => {
    const { service } = await setup();
    const bad = payload(new Uint8Array(10));
    await expect(service.saveChunk({ coord: { x: 0, y: 0 }, chunk: bad })).rejects.toThrow();
  });
});
