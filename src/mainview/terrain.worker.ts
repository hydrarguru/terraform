import { generateChunk } from "../core/terrain";
import type { WorkerRequest } from "./terrainWorker";

self.addEventListener("message", (event: MessageEvent<WorkerRequest>) => {
  const { id, ...params } = event.data;
  const heights = generateChunk(params);
  self.postMessage({ id, heights }, { transfer: [heights.buffer] });
});
