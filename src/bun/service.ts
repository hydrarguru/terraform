import { type Entry, isValidEntryName, parseEntry } from "../core/entry";
import { buildIndex, planRename } from "../core/index";
import type { Api } from "../shared/api";
import type { World } from "./files";

export function createService(world: World): Omit<Api, "currentWorld" | "pickWorld"> {
  const index = async () => buildIndex(await world.listEntries());

  return {
    async list() {
      const entries = await world.listEntries();
      return entries.map(({ name, type, tags }) => ({ name, type, tags }));
    },

    read: ({ name }) => world.readEntry(name),

    save: ({ entry }) => world.writeEntry(entry),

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
      for (const entry of plan) await world.writeEntry(entry);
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

    addImage: ({ fileName, base64 }) => world.saveImage(fileName, Buffer.from(base64, "base64")),
  };
}
