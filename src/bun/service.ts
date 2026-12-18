import { type Entry, isValidEntryName, parseEntry } from "../core/entries/entry";
import { buildIndex, planRename } from "../core/entries/index";
import { parseSvg, serializeSvg } from "../core/map/svg";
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

export function createService(
  world: World,
): Omit<
  Api,
  | "currentWorld"
  | "pickWorld"
  | "setZoom"
  | "minimizeWindow"
  | "toggleMaximizeWindow"
  | "closeWindow"
  | "appVersion"
  | "checkForUpdate"
  | "downloadUpdate"
  | "applyUpdate"
  | "searchPatchMaterials"
  | "listPatchMaterials"
  | "readPatchMaterial"
  | "deletePatchMaterial"
  | "downloadPatchMaterial"
> {
  const index = async () => buildIndex(await world.listEntries());

  async function relinkMarkers(mapName: string | undefined, oldName: string, newName: string) {
    const svg = await world.readMapSvg(mapName);
    if (svg === null) return;
    const doc = parseSvg(svg);
    const markers = doc.layers.flatMap((layer) => layer.markers ?? []);
    if (!markers.some((marker) => marker.entry === oldName)) return;
    for (const marker of markers) if (marker.entry === oldName) marker.entry = newName;
    await world.writeMapSvg(serializeSvg(doc), mapName);
  }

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
      // Moved first: a retry after a later failure finds the map already in place.
      await world.renameMapSvg(oldName, newName);
      const mapNames = entries.map((e) => (e.name === oldName ? newName : e.name));
      for (const mapName of [undefined, ...mapNames]) {
        await relinkMarkers(mapName, oldName, newName);
      }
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

    readMapSvg: ({ name }) => world.readMapSvg(name),

    writeMapSvg: ({ svg, name }) => world.writeMapSvg(svg, name),

    async tags() {
      return (await index()).tags();
    },

    async search({ query, filter }) {
      return (await index()).search(query, filter);
    },

    addImage: ({ fileName, base64 }) => world.saveImage(fileName, Buffer.from(base64, "base64")),

    async readImage({ fileName }) {
      const bytes = await world.readImage(fileName);
      return `data:${mimeTypeFor(fileName)};base64,${Buffer.from(bytes).toString("base64")}`;
    },
  };
}
