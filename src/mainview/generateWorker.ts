import type { Preset } from "../core/terrain";
import type { Shape } from "../core/vector";

export type GenerateParams = {
  preset: Preset;
  seed: number;
  size: number;
  origin: { x: number; y: number };
  roughness?: number;
  warp?: number;
};
export type WorkerRequest = GenerateParams & { id: number };
type WorkerResponse = { id: number; shapes?: Shape[]; error?: string };

let worker: Worker | null = null;
let nextId = 0;
const pending = new Map<
  number,
  { resolve: (shapes: Shape[]) => void; reject: (error: Error) => void }
>();

function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL("./generate.worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
    const { id, shapes, error } = event.data;
    const request = pending.get(id);
    pending.delete(id);
    if (error !== undefined) request?.reject(new Error(error));
    else request?.resolve(shapes ?? []);
  };
  return worker;
}

export function generateInWorker(params: GenerateParams): Promise<Shape[]> {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    const { preset, seed, size, origin, roughness, warp } = params;
    getWorker().postMessage({
      id,
      preset,
      seed,
      size,
      origin: { x: origin.x, y: origin.y },
      roughness,
      warp,
    } satisfies WorkerRequest);
  });
}
