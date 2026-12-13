import { describe, expect, test } from "bun:test";
import { type Chunk, decodeChunk, encodeChunk } from "./chunk";

const SIZE = 4;
const sample = (): Chunk => ({
  preset: "island",
  seed: 7,
  painted: true,
  heights: Uint8Array.from({ length: SIZE * SIZE }, (_, i) => i * 16),
});

describe("chunk codec", () => {
  test("encode then decode round-trips heights and flags", () => {
    expect(decodeChunk(encodeChunk(sample()), SIZE)).toEqual(sample());
  });

  test("decode returns null for wrong length", () => {
    expect(decodeChunk(encodeChunk(sample()), SIZE + 1)).toBeNull();
  });

  test("decode returns null for unknown preset", () => {
    const text = encodeChunk(sample()).replace("island", "volcano");
    expect(decodeChunk(text, SIZE)).toBeNull();
  });

  test("decode returns null for non-JSON", () => {
    expect(decodeChunk("not json", SIZE)).toBeNull();
  });
});
