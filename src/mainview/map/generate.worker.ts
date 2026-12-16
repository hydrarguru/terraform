import { generateIsland } from "../../core/map/generate";
import type { WorkerRequest } from "./generateWorker";

self.addEventListener("message", (event: MessageEvent<WorkerRequest>) => {
  const { id, ...params } = event.data;
  try {
    self.postMessage({ id, shapes: generateIsland(params) });
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
});
