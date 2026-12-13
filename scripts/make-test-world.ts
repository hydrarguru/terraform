import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chunkKey } from "../src/core/camera";
import { encodeChunk } from "../src/core/chunk";
import { CHUNK_SIZE, SEA_LEVEL, generateChunk } from "../src/core/terrain";

const [outDir, sideArg = "100"] = process.argv.slice(2);
const side = Number(sideArg);
if (!outDir || !Number.isInteger(side) || side < 1) {
  console.error("Usage: bun scripts/make-test-world.ts <world folder> [side = 100]");
  process.exit(1);
}

const mapsDir = join(outDir, "maps");
await mkdir(mapsDir, { recursive: true });
await mkdir(join(outDir, "entries"), { recursive: true });

const chunks = [];
for (let y = 0; y < side; y++) {
  for (let x = 0; x < side; x++) {
    const heights = generateChunk({ x, y, seed: 1, preset: "continent" });
    await writeFile(
      join(mapsDir, `${chunkKey({ x, y })}.json`),
      encodeChunk({ preset: "continent", seed: 1, painted: false, heights }),
    );
    chunks.push({ x, y, painted: false });
  }
}

await writeFile(
  join(mapsDir, "map.json"),
  JSON.stringify({ chunkSize: CHUNK_SIZE, seaLevel: SEA_LEVEL, seed: 1, chunks }),
);
console.log(`Wrote ${chunks.length} chunks to ${mapsDir}`);
