import type { Preset } from "../core/terrain";

export type GenerateParams = {
  x: number;
  y: number;
  seed: number;
  preset: Preset;
  chunkSize: number;
};
export type WorkerRequest = GenerateParams & { id: number };

let worker: Worker | null = null;
let nextId = 0;
const pending = new Map<number, (heights: Uint8Array) => void>();

function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL("./terrain.worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (event: MessageEvent<{ id: number; heights: Uint8Array }>) => {
    pending.get(event.data.id)?.(event.data.heights);
    pending.delete(event.data.id);
  };
  return worker;
}

export function generateInWorker(params: GenerateParams): Promise<Uint8Array> {
  const id = nextId++;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    getWorker().postMessage({ id, ...params } satisfies WorkerRequest);
  });
}
