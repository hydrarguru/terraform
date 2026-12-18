import type {
  DownloadedPatchMaterial,
  PatchMaterialPage,
  SavedPatchMaterial,
} from "./patchMaterials";
import type { Entry, EntryType } from "../core/entries/entry";
import type { SearchFilter } from "../core/entries/index";

export type EntrySummary = { name: string; type: EntryType; tags: string[] };

export type Failure = { error: string };

export type UpdateCheck = { available: string | null } | Failure;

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
  readMapSvg(params: { name?: string }): Promise<string | null>;
  writeMapSvg(params: { svg: string; name?: string }): Promise<void>;
  searchPatchMaterials(params: { query: string; cursor?: string }): Promise<PatchMaterialPage>;
  listPatchMaterials(params: {}): Promise<SavedPatchMaterial[]>;
  readPatchMaterial(params: { id: string }): Promise<DownloadedPatchMaterial>;
  deletePatchMaterial(params: { id: string }): Promise<void>;
  downloadPatchMaterial(params: { id: string }): Promise<SavedPatchMaterial>;
  tags(params: {}): Promise<{ tag: string; count: number }[]>;
  search(params: { query: string; filter?: SearchFilter }): Promise<string[]>;
  addImage(params: { fileName: string; base64: string }): Promise<string>;
  readImage(params: { fileName: string }): Promise<string>;
  setZoom(params: { level: number }): Promise<void>;
  minimizeWindow(params: Record<string, never>): Promise<void>;
  toggleMaximizeWindow(params: Record<string, never>): Promise<void>;
  closeWindow(params: Record<string, never>): Promise<void>;
  appVersion(params: {}): Promise<{ version: string; updatesEnabled: boolean }>;
  checkForUpdate(params: {}): Promise<UpdateCheck>;
  downloadUpdate(params: {}): Promise<{ ok: true } | Failure>;
  applyUpdate(params: {}): Promise<void>;
};
