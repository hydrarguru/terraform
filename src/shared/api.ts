import type { ChunkCoord } from "../core/camera";
import type { ChunkPayload, MapInfo } from "../core/chunk";
import type { Entry, EntryType } from "../core/entry";
import type { SearchFilter } from "../core/index";

export type EntrySummary = { name: string; type: EntryType; tags: string[] };

export type Failure = { error: string };

export type Api = {
  currentWorld(params: {}): Promise<string | null>;
  pickWorld(params: {}): Promise<string | null>;
  list(params: {}): Promise<EntrySummary[]>;
  read(params: { name: string }): Promise<Entry>;
  save(params: { entry: Entry }): Promise<void>;
  create(params: { name: string; type: EntryType }): Promise<Entry | Failure>;
  rename(params: { oldName: string; newName: string }): Promise<{ ok: true } | Failure>;
  remove(params: { name: string }): Promise<void>;
  backlinks(params: { name: string }): Promise<string[]>;
  unresolved(params: {}): Promise<{ from: string; target: string }[]>;
  tags(params: {}): Promise<{ tag: string; count: number }[]>;
  search(params: { query: string; filter?: SearchFilter }): Promise<string[]>;
  addImage(params: { fileName: string; base64: string }): Promise<string>;
  readImage(params: { fileName: string }): Promise<string>;
  mapInfo(params: {}): Promise<MapInfo>;
  readChunks(params: { coords: ChunkCoord[] }): Promise<(ChunkPayload | null)[]>;
  saveChunk(params: { coord: ChunkCoord; chunk: ChunkPayload }): Promise<void>;
  removeChunk(params: { coord: ChunkCoord }): Promise<void>;
  setZoom(params: { level: number }): Promise<void>;
};
