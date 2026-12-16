import { access, mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join, parse } from "node:path";
import { type Entry, isValidEntryName, parseEntry, serializeEntry } from "../core/entries/entry";

export { isValidEntryName };

const ENTRY_EXTENSION = ".md";
const MAPS_DIR = "maps";
const MAP_SVG_FILE = "map.svg";
const INTERIORS_DIR = "interiors";

export type World = {
  listEntries(): Promise<Entry[]>;
  hasEntry(name: string): Promise<boolean>;
  readEntry(name: string): Promise<Entry>;
  writeEntry(entry: Entry): Promise<void>;
  deleteEntry(name: string): Promise<void>;
  renameFile(oldName: string, newName: string): Promise<void>;
  saveImage(fileName: string, data: Uint8Array): Promise<string>;
  readImage(fileName: string): Promise<Uint8Array>;
  readMapSvg(name?: string): Promise<string | null>;
  writeMapSvg(text: string, name?: string): Promise<void>;
  renameMapSvg(oldName: string, newName: string): Promise<void>;
};

function assertValid(name: string): void {
  if (!isValidEntryName(name)) throw new Error(`Invalid name: ${JSON.stringify(name)}`);
}

async function exists(path: string): Promise<boolean> {
  try {
    await readFile(path);
    return true;
  } catch {
    return false;
  }
}

export async function openWorld(root: string): Promise<World> {
  const entriesDir = join(root, "entries");
  const imagesDir = join(root, "images");
  await mkdir(entriesDir, { recursive: true });
  await mkdir(imagesDir, { recursive: true });

  const entryPath = (name: string) => {
    assertValid(name);
    return join(entriesDir, name + ENTRY_EXTENSION);
  };

  const readEntry = async (name: string) =>
    parseEntry(name, await readFile(entryPath(name), "utf8"));

  const mapsDir = join(root, MAPS_DIR);
  const interiorsDir = join(mapsDir, INTERIORS_DIR);

  const mapPath = (name?: string) => {
    if (name === undefined) return join(mapsDir, MAP_SVG_FILE);
    assertValid(name);
    return join(interiorsDir, `${name}.svg`);
  };

  return {
    async readMapSvg(name) {
      try {
        return await readFile(mapPath(name), "utf8");
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw error;
      }
    },

    async writeMapSvg(text, name) {
      const target = mapPath(name);
      await mkdir(dirname(target), { recursive: true });
      const temp = `${target}.tmp`;
      await writeFile(temp, text);
      await rename(temp, target);
    },

    async renameMapSvg(oldName, newName) {
      const from = mapPath(oldName);
      const to = mapPath(newName);
      try {
        await rename(from, to);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
    },

    async listEntries() {
      const files = await readdir(entriesDir);
      const names = files
        .filter((file) => file.endsWith(ENTRY_EXTENSION))
        .map((file) => file.slice(0, -ENTRY_EXTENSION.length))
        .filter(isValidEntryName)
        .sort((a, b) => a.localeCompare(b));
      return Promise.all(names.map(readEntry));
    },

    readEntry,

    hasEntry: (name) =>
      access(entryPath(name)).then(
        () => true,
        () => false,
      ),

    async writeEntry(entry) {
      const target = entryPath(entry.name);
      const temp = `${target}.tmp`;
      await writeFile(temp, serializeEntry(entry));
      await rename(temp, target);
    },

    async deleteEntry(name) {
      await rm(entryPath(name));
    },

    async renameFile(oldName, newName) {
      const from = entryPath(oldName);
      const to = entryPath(newName);
      if (await exists(to)) throw new Error(`Entry already exists: ${newName}`);
      await rename(from, to);
    },

    async readImage(fileName) {
      assertValid(fileName);
      return readFile(join(imagesDir, fileName));
    },

    async saveImage(fileName, data) {
      assertValid(fileName);
      const { name, ext } = parse(fileName);
      for (let attempt = 0; ; attempt++) {
        const candidate = attempt === 0 ? fileName : `${name}-${attempt}${ext}`;
        try {
          await writeFile(join(imagesDir, candidate), data, { flag: "wx" });
          return candidate;
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
        }
      }
    },
  };
}
