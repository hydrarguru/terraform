import type { Preset, TerrainStyle } from "../../core/map/terrain";
import type { Shape } from "../../core/map/vector";

export type GenerateParams = {
  preset: Preset;
  seed: number;
  size: number;
  origin: { x: number; y: number };
  topography?: number;
  material?: Shape["material"];
} & Partial<TerrainStyle>;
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
    const { origin, material, ...rest } = params;
    getWorker().postMessage({
      id,
      ...rest,
      ...(material && { material: { ...material } }),
      origin: { x: origin.x, y: origin.y },
    } satisfies WorkerRequest);
    pending.set(id, { resolve, reject });
  });
}
