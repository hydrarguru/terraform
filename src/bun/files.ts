import { access, mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { join, parse } from "node:path";
import { parseChunkKey, chunkKey, type ChunkCoord } from "../core/camera";
import { type Chunk, type MapInfo, decodeChunk, encodeChunk } from "../core/chunk";
import { CHUNK_SIZE, SEA_LEVEL } from "../core/terrain";
import { type Entry, isValidEntryName, parseEntry, serializeEntry } from "../core/entry";

export { isValidEntryName };

const ENTRY_EXTENSION = ".md";

export type World = {
  listEntries(): Promise<Entry[]>;
  hasEntry(name: string): Promise<boolean>;
  readEntry(name: string): Promise<Entry>;
  writeEntry(entry: Entry): Promise<void>;
  deleteEntry(name: string): Promise<void>;
  renameFile(oldName: string, newName: string): Promise<void>;
  saveImage(fileName: string, data: Uint8Array): Promise<string>;
  readImage(fileName: string): Promise<Uint8Array>;
  readMap(): Promise<MapInfo>;
  readChunks(coords: ChunkCoord[]): Promise<(Chunk | null)[]>;
  writeChunk(coord: ChunkCoord, chunk: Chunk): Promise<void>;
  deleteChunk(coord: ChunkCoord): Promise<void>;
};

const MAP_FILE = "map.json";
const CHUNK_EXTENSION = ".json";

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

  const mapsDir = join(root, "maps");
  const chunkPath = (coord: ChunkCoord) => join(mapsDir, chunkKey(coord) + CHUNK_EXTENSION);

  const writeAtomic = async (target: string, text: string) => {
    const temp = `${target}.tmp`;
    await writeFile(temp, text);
    await rename(temp, target);
  };

  const readChunk = async (coord: ChunkCoord, chunkSize: number) => {
    try {
      return decodeChunk(await readFile(chunkPath(coord), "utf8"), chunkSize);
    } catch {
      return null;
    }
  };

  const scanChunkFiles = async (): Promise<ChunkCoord[]> => {
    const files = await readdir(mapsDir).catch(() => []);
    return files
      .filter((file) => file !== MAP_FILE && file.endsWith(CHUNK_EXTENSION))
      .flatMap((file) => parseChunkKey(file.slice(0, -CHUNK_EXTENSION.length)) ?? [])
      .sort((a, b) => a.y - b.y || a.x - b.x);
  };

  const defaultMap = (): MapInfo => ({
    chunkSize: CHUNK_SIZE,
    seaLevel: SEA_LEVEL,
    seed: 1,
    chunks: [],
  });

  const loadStoredMap = async (): Promise<MapInfo> => {
    try {
      return { ...defaultMap(), ...JSON.parse(await readFile(join(mapsDir, MAP_FILE), "utf8")) };
    } catch {
      return defaultMap();
    }
  };

  const sameChunks = (index: ChunkCoord[], files: ChunkCoord[]) =>
    index.length === files.length &&
    new Set(index.map(chunkKey)).size === files.length &&
    files.every((coord) => index.some((c) => c.x === coord.x && c.y === coord.y));

  let mapState: Promise<MapInfo> | null = null;
  let mapWrites: Promise<unknown> = Promise.resolve();

  const loadMap = (): Promise<MapInfo> =>
    (mapState ??= (async () => {
      const stored = await loadStoredMap();
      const files = await scanChunkFiles();
      if (sameChunks(stored.chunks, files)) return stored;
      const chunks = await Promise.all(
        files.map(async (coord) => ({
          ...coord,
          painted: (await readChunk(coord, stored.chunkSize))?.painted ?? false,
        })),
      );
      return { ...stored, chunks };
    })());

  const updateMap = (change: (map: MapInfo) => void): Promise<void> => {
    const run = async () => {
      const map = await loadMap();
      change(map);
      await mkdir(mapsDir, { recursive: true });
      await writeAtomic(join(mapsDir, MAP_FILE), JSON.stringify(map));
    };
    const result = mapWrites.then(run);
    mapWrites = result.catch(() => {});
    return result;
  };

  const withoutChunk = (map: MapInfo, coord: ChunkCoord) =>
    map.chunks.filter((c) => c.x !== coord.x || c.y !== coord.y);

  return {
    async readMap() {
      await mapWrites;
      return structuredClone(await loadMap());
    },

    async readChunks(coords) {
      const { chunkSize } = await loadMap();
      return Promise.all(coords.map((coord) => readChunk(coord, chunkSize)));
    },

    async writeChunk(coord, chunk) {
      await mkdir(mapsDir, { recursive: true });
      await writeAtomic(chunkPath(coord), encodeChunk(chunk));
      await updateMap((map) => {
        map.chunks = [...withoutChunk(map, coord), { ...coord, painted: chunk.painted }].sort(
          (a, b) => a.y - b.y || a.x - b.x,
        );
      });
    },

    async deleteChunk(coord) {
      await rm(chunkPath(coord), { force: true });
      await updateMap((map) => {
        map.chunks = withoutChunk(map, coord);
      });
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
