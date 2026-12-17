import { expect, test } from "bun:test";
import { generateInWorker } from "./generateWorker";

test("generates terrain with a material passed through a reactive proxy", async () => {
  const tile = "data:image/jpeg;base64,AA==";
  const material = new Proxy({ tile, size: 96 }, {});
  const shapes = await generateInWorker({
    preset: "island",
    seed: 1,
    size: 64,
    origin: { x: 0, y: 0 },
    material,
  });
  expect(shapes[0]?.material).toEqual({ tile, size: 96 });
});
