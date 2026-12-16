import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { generateIsland } from "../src/core/map/generate";
import { moveShape } from "../src/core/map/ops";
import { serializeSvg } from "../src/core/map/svg";
import { PRESETS } from "../src/core/map/terrain";
import { type Shape, newId } from "../src/core/map/vector";

const [outDir, countArg = "10000", sizeArg = "256", fitArg = "0.75"] = process.argv.slice(2);
const count = Number(countArg);
const size = Number(sizeArg);
const fitErrorCells = Number(fitArg);
if (
  !outDir ||
  !Number.isInteger(count) ||
  count < 1 ||
  !Number.isInteger(size) ||
  size < 16 ||
  !(fitErrorCells > 0)
) {
  console.error(
    "Usage: bun scripts/make-test-map.ts <world folder> [shape count = 10000] [island size = 256] [fit error in cells = 0.75]",
  );
  process.exit(1);
}

const POOL_SIZE = 64;
const CELL_SIZE = 4;
const SPACING = size * CELL_SIZE * 0.6;

const pool = Array.from({ length: POOL_SIZE }, (_, i) =>
  generateIsland({
    preset: PRESETS[i % PRESETS.length]!,
    seed: i + 1,
    size,
    cellSize: CELL_SIZE,
    fitErrorCells,
    origin: { x: 0, y: 0 },
  }),
);

const side = Math.ceil(Math.sqrt(count));
const shapes: Shape[] = [];
for (let i = 0; shapes.length < count; i++) {
  const island = pool[i % POOL_SIZE]!;
  const dx = (i % side) * SPACING;
  const dy = Math.floor(i / side) * SPACING;
  for (const shape of island) {
    if (shapes.length >= count) break;
    shapes.push({ ...moveShape(shape, dx, dy), id: newId() });
  }
}

const doc = { layers: [{ id: newId(), name: "Land", visible: true, locked: false, shapes }] };
await mkdir(join(outDir, "maps"), { recursive: true });
await mkdir(join(outDir, "entries"), { recursive: true });
await writeFile(join(outDir, "maps", "map.svg"), serializeSvg(doc));
const anchors = shapes.reduce((total, shape) => total + shape.anchors.length, 0);
console.log(
  `Wrote ${shapes.length} shapes, ${anchors} anchors to ${join(outDir, "maps", "map.svg")}`,
);
