import { describe, expect, test } from "bun:test";
import type { ChunkCoord } from "../core/camera";
import type { ChunkPayload } from "../core/chunk";
import { createMapLoader } from "./mapLoader";

const payload: ChunkPayload = { preset: "island", seed: 1, painted: false, heights: "AA==" };

const setup = (capacity = 10, onFetched?: (coord: ChunkCoord, chunk: ChunkPayload) => void) => {
  const calls: ChunkCoord[][] = [];
  const loader = createMapLoader({
    capacity,
    onFetched,
    readChunks: async (coords) => {
      calls.push(coords);
      return coords.map((c) => (c.x >= 0 ? payload : null));
    },
  });
  return { loader, calls };
};

const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("createMapLoader", () => {
  test("request fetches missing coords in a single batch call", async () => {
    const { loader, calls } = setup();
    loader.request([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
    ]);
    await settled();
    expect(calls.length).toBe(1);
    expect(calls[0]!.length).toBe(3);
  });

  test("already cached coords are not fetched again", async () => {
    const { loader, calls } = setup();
    loader.request([{ x: 0, y: 0 }]);
    await settled();
    loader.request([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ]);
    await settled();
    expect(calls[1]).toEqual([{ x: 1, y: 0 }]);
  });

  test("in-flight coords are not requested twice", async () => {
    const { loader, calls } = setup();
    loader.request([{ x: 0, y: 0 }]);
    loader.request([{ x: 0, y: 0 }]);
    await settled();
    expect(calls.length).toBe(1);
  });

  test("onLoaded fires after a batch resolves and get returns the payload", async () => {
    const { loader } = setup();
    let fired = 0;
    loader.onLoaded(() => fired++);
    loader.request([{ x: 0, y: 0 }]);
    await settled();
    expect(fired).toBe(1);
    expect(loader.get({ x: 0, y: 0 })).toEqual(payload);
  });

  test("a null result is cached as absent and not refetched", async () => {
    const { loader, calls } = setup();
    loader.request([{ x: -1, y: 0 }]);
    await settled();
    loader.request([{ x: -1, y: 0 }]);
    await settled();
    expect(calls.length).toBe(1);
    expect(loader.get({ x: -1, y: 0 })).toBeUndefined();
  });

  test("never holds more than capacity chunks", async () => {
    const { loader } = setup(2);
    loader.request([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
    ]);
    await settled();
    const held = [0, 1, 2].filter((x) => loader.get({ x, y: 0 }));
    expect(held.length).toBeLessThanOrEqual(2);
  });

  test("a failed fetch can be retried by a later request", async () => {
    let fail = true;
    const loader = createMapLoader({
      capacity: 5,
      readChunks: async (coords) => {
        if (fail) throw new Error("boom");
        return coords.map(() => payload);
      },
    });
    loader.request([{ x: 0, y: 0 }]);
    await settled();
    fail = false;
    loader.request([{ x: 0, y: 0 }]);
    await settled();
    expect(loader.get({ x: 0, y: 0 })).toEqual(payload);
  });
});

describe("createMapLoader batching", () => {
  test("splits large requests into batches of at most 64", async () => {
    const { loader, calls } = setup(500);
    loader.request(Array.from({ length: 150 }, (_, x) => ({ x, y: 0 })));
    await settled();
    expect(calls.map((c) => c.length)).toEqual([64, 64, 22]);
  });

  test("onFetched sees every fetched chunk even beyond the cache capacity", async () => {
    const seen: string[] = [];
    const { loader } = setup(2, (coord) => seen.push(`${coord.x}`));
    loader.request([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 3, y: 0 },
    ]);
    await settled();
    expect(seen).toEqual(["0", "1", "2", "3"]);
  });
});
