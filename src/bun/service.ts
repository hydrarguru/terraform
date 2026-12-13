import { fromPayload, toPayload } from "../core/chunk";
import { type Entry, isValidEntryName, parseEntry } from "../core/entry";
import { buildIndex, planRename } from "../core/index";
import type { Api } from "../shared/api";
import type { World } from "./files";

const MIME_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
};

const mimeTypeFor = (fileName: string) =>
  MIME_TYPES[fileName.split(".").pop()!.toLowerCase()] ?? "application/octet-stream";

export function createService(world: World): Omit<Api, "currentWorld" | "pickWorld" | "setZoom"> {
  const index = async () => buildIndex(await world.listEntries());

  return {
    async list() {
      const entries = await world.listEntries();
      return entries.map(({ name, type, tags }) => ({ name, type, tags }));
    },

    read: ({ name }) => world.readEntry(name),

    async save({ entry }) {
      const stored = (await world.hasEntry(entry.name)) && (await world.readEntry(entry.name));
      await world.writeEntry(stored ? { ...entry, type: stored.type } : entry);
    },

    async create({ name, type }) {
      if (!isValidEntryName(name)) return { error: "invalid" };
      const entries = await world.listEntries();
      if (entries.some((e) => e.name.toLowerCase() === name.toLowerCase())) {
        return { error: "exists" };
      }
      const entry: Entry = { ...parseEntry(name, ""), type };
      await world.writeEntry(entry);
      return entry;
    },

    async rename({ oldName, newName }) {
      const entries = await world.listEntries();
      if (!entries.some((e) => e.name === oldName)) return { error: "missing" };
      const plan = planRename(entries, oldName, newName);
      if ("error" in plan) return plan;
      const [renamed, ...linking] = plan;
      for (const entry of linking) await world.writeEntry(entry);
      await world.writeEntry(renamed!);
      await world.deleteEntry(oldName);
      return { ok: true };
    },

    remove: ({ name }) => world.deleteEntry(name),

    async backlinks({ name }) {
      return (await index()).backlinks(name);
    },

    async unresolved() {
      return (await index()).unresolved();
    },

    async tags() {
      return (await index()).tags();
    },

    async search({ query, filter }) {
      return (await index()).search(query, filter);
    },

    mapInfo: () => world.readMap(),

    async readChunks({ coords }) {
      const chunks = await world.readChunks(coords);
      return chunks.map((chunk) => (chunk ? toPayload(chunk) : null));
    },

    async saveChunk({ coord, chunk }) {
      const { chunkSize } = await world.readMap();
      const decoded = fromPayload(chunk, chunkSize);
      if (!decoded) throw new Error("Invalid chunk");
      await world.writeChunk(coord, decoded);
    },

    removeChunk: ({ coord }) => world.deleteChunk(coord),

    addImage: ({ fileName, base64 }) => world.saveImage(fileName, Buffer.from(base64, "base64")),

    async readImage({ fileName }) {
      const bytes = await world.readImage(fileName);
      return `data:${mimeTypeFor(fileName)};base64,${Buffer.from(bytes).toString("base64")}`;
    },
  };
}
