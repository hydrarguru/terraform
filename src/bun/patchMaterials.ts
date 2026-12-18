import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { MAX_MATERIAL_TILE_LENGTH } from "../core/map/vector";
import type {
  DownloadedPatchMaterial,
  PatchMaterialPage,
  SavedPatchMaterial,
} from "../shared/patchMaterials";

const CATALOG = "https://patch.gg/api/v1/assets/";
const ASSET_HOST = "https://assets.patchusercontent.com";
const JPEG_PREFIX = "data:image/jpeg;base64,";
const MAX_BYTES = 3 * Math.floor((MAX_MATERIAL_TILE_LENGTH - JPEG_PREFIX.length) / 4);
const ID = /^[a-z0-9_-]+:[a-z0-9_.-]+$/i;
const sha256 = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");
const missing = (error: unknown) => (error as NodeJS.ErrnoException).code === "ENOENT";

type CatalogHit = {
  id: string;
  type: string;
  title: string;
  source: string;
  license: string;
  thumbnail_url?: string;
};
type AssetFile = { role: string; content_type: string; url: string; sha256: string; size: number };
type CatalogAsset = {
  id: string;
  title: string;
  credit: string;
  type: string;
  license?: { spdx: string };
  variants?: { files: AssetFile[] }[];
};

function thumbnail(value: string | undefined) {
  return value &&
    /^https:\/\/assets\.patchusercontent\.com\/sha256\/[a-f0-9]{64}\/thumbnail\.(png|jpe?g|webp)$/.test(
      value,
    )
    ? value
    : null;
}

function baseColor(asset: CatalogAsset) {
  return asset.variants
    ?.flatMap(({ files }) => files)
    .find(
      (file) =>
        file.role === "baseColor" &&
        file.content_type === "image/jpeg" &&
        Number.isInteger(file.size) &&
        file.size > 0 &&
        file.size <= MAX_BYTES &&
        /^[a-f0-9]{64}$/.test(file.sha256) &&
        file.url.startsWith(`${ASSET_HOST}/sha256/${file.sha256}/`),
    );
}

export function createPatchMaterials(
  directory: string,
  request: (url: URL, init: RequestInit) => Promise<Response> = fetch,
) {
  const pending = new Map<string, Promise<DownloadedPatchMaterial>>();

  async function get(url: URL, signal: AbortSignal) {
    const response = await request(url, { signal, redirect: "error" });
    if (!response.ok) throw new Error(`Patch returned HTTP ${response.status}. Try again.`);
    return response;
  }

  async function read(path: string): Promise<DownloadedPatchMaterial | null> {
    try {
      return JSON.parse(await readFile(path, "utf8")) as DownloadedPatchMaterial;
    } catch (error) {
      if (missing(error)) return null;
      throw error;
    }
  }

  function materialPath(id: string) {
    if (!ID.test(id) || id.length > 300) throw new Error("Invalid Patch material ID.");
    return join(directory, `${sha256(id)}.json`);
  }

  async function fetchMaterial(id: string, path: string): Promise<DownloadedPatchMaterial> {
    const saved = await read(path);
    if (saved) return saved;

    const signal = AbortSignal.timeout(24000);
    const response = await get(new URL(encodeURIComponent(id), CATALOG), signal);
    const asset = (await response.json()) as CatalogAsset;
    if (asset.id !== id || asset.type !== "material" || asset.license?.spdx !== "CC0-1.0") {
      throw new Error("Only CC0 Patch materials can be downloaded.");
    }
    const file = baseColor(asset);
    if (!file) throw new Error("Patch has no compatible base-color texture for this material.");

    const image = await get(new URL(file.url), signal);
    const reader = image.body?.getReader();
    if (!reader) throw new Error("Patch returned an empty texture.");
    const bytes = Buffer.alloc(file.size);
    let offset = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.length > bytes.length) {
        await reader.cancel();
        throw new Error("Patch texture failed size verification.");
      }
      bytes.set(value, offset);
      offset += value.length;
    }
    if (
      offset !== bytes.length ||
      bytes[0] !== 255 ||
      bytes[1] !== 216 ||
      sha256(bytes) !== file.sha256
    ) {
      throw new Error("Patch texture failed verification.");
    }

    const material = {
      id,
      title: asset.title,
      credit: asset.credit,
      tile: JPEG_PREFIX + bytes.toString("base64"),
    };
    await mkdir(directory, { recursive: true });
    const temp = `${path}.${randomUUID()}.tmp`;
    try {
      await writeFile(temp, JSON.stringify(material));
      await rename(temp, path);
    } finally {
      await rm(temp, { force: true });
    }
    return material;
  }

  return {
    async search(query: string, cursor?: string): Promise<PatchMaterialPage> {
      const url = new URL("search", CATALOG);
      url.search = new URLSearchParams({
        q: query.trim().slice(0, 200),
        type: "material",
        license: "CC0-1.0",
        prep: "ready",
        limit: "12",
        ...(cursor && { cursor }),
      }).toString();
      const response = await get(url, AbortSignal.timeout(12000));
      const data = (await response.json()) as { hits: CatalogHit[]; next_cursor?: string };
      return {
        hits: data.hits
          .filter((hit) => hit.type === "material" && hit.license === "CC0-1.0" && ID.test(hit.id))
          .map(({ id, title, source, thumbnail_url }) => ({
            id,
            title,
            source,
            thumbnail: thumbnail(thumbnail_url),
          })),
        nextCursor: data.next_cursor ?? null,
      };
    },

    async list(): Promise<SavedPatchMaterial[]> {
      const files = await readdir(directory).catch((error: unknown) => {
        if (missing(error)) return [];
        throw error;
      });
      const saved: SavedPatchMaterial[] = [];
      for (const file of files) {
        if (!/^[a-f0-9]{64}\.json$/.test(file)) continue;
        const material = await read(join(directory, file));
        if (material)
          saved.push({ id: material.id, title: material.title, credit: material.credit });
      }
      return saved.sort((a, b) => a.title.localeCompare(b.title));
    },

    async remove(id: string): Promise<void> {
      await rm(materialPath(id), { force: true });
    },

    async readSaved(id: string): Promise<DownloadedPatchMaterial> {
      const saved = await read(materialPath(id));
      if (!saved) throw new Error("This material is not downloaded in this world.");
      return saved;
    },

    async download(id: string): Promise<DownloadedPatchMaterial> {
      const path = materialPath(id);
      const existing = pending.get(id);
      if (existing) return existing;
      const task = fetchMaterial(id, path).finally(() => pending.delete(id));
      pending.set(id, task);
      return task;
    },
  };
}
