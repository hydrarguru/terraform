import { describe, expect, test } from "bun:test";
import { LruCache } from "./chunkCache";

describe("LruCache", () => {
  test("evicts the least recently used entry past capacity", () => {
    const cache = new LruCache<number>(2);
    cache.set("a", 1);
    cache.set("b", 2);
    cache.set("c", 3);
    expect(cache.has("a")).toBe(false);
    expect(cache.has("b") && cache.has("c")).toBe(true);
  });

  test("get refreshes recency so the touched key survives", () => {
    const cache = new LruCache<number>(2);
    cache.set("a", 1);
    cache.set("b", 2);
    cache.get("a");
    cache.set("c", 3);
    expect(cache.has("a")).toBe(true);
    expect(cache.has("b")).toBe(false);
  });

  test("onEvict receives the evicted key and value", () => {
    const evicted: [string, number][] = [];
    const cache = new LruCache<number>(1, (key, value) => evicted.push([key, value]));
    cache.set("a", 1);
    cache.set("b", 2);
    expect(evicted).toEqual([["a", 1]]);
  });

  test("size never exceeds capacity", () => {
    const cache = new LruCache<number>(3);
    for (let i = 0; i < 20; i++) cache.set(String(i), i);
    expect(cache.size).toBe(3);
  });

  test("overwriting a key does not evict anything", () => {
    const cache = new LruCache<number>(2);
    cache.set("a", 1);
    cache.set("b", 2);
    cache.set("a", 9);
    expect(cache.size).toBe(2);
    expect(cache.get("a")).toBe(9);
  });
});
