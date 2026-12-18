import { afterEach, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPatchMaterials } from "./patchMaterials";

const id = "polyhaven:grass_ground";
const metadata = { id, title: "Grass Ground", credit: "Grass Ground by Charlotte Baglioni" };
const bytes = Buffer.from([255, 216, 255, 217]);
const sha256 = createHash("sha256").update(bytes).digest("hex");
const cdn = `https://assets.patchusercontent.com/sha256/${sha256}/grass.jpg`;
const asset = {
  ...metadata,
  type: "material",
  license: { spdx: "CC0-1.0" },
  variants: [
    {
      files: [
        { role: "baseColor", content_type: "image/jpeg", size: bytes.length, sha256, url: cdn },
      ],
    },
  ],
};
const folders: string[] = [];

afterEach(async () => {
  await Promise.all(
    folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })),
  );
});

async function library(request: (url: URL) => Response) {
  const folder = await mkdtemp(join(tmpdir(), "terra-patch-"));
  folders.push(folder);
  return createPatchMaterials(join(folder, "materials"), async (url) =>
    request(new URL(String(url))),
  );
}

test("search sends catalog filters and preserves the next page cursor", async () => {
  const materials = await library((url) => {
    expect(url.origin + url.pathname).toBe("https://patch.gg/api/v1/assets/search");
    expect(url.searchParams.get("q")).toBe("grass & dirt");
    expect(url.searchParams.get("type")).toBe("material");
    expect(url.searchParams.get("license")).toBe("CC0-1.0");
    expect(url.searchParams.get("cursor")).toBe("page2");
    return Response.json({
      hits: [
        { id, title: metadata.title, type: "material", license: "CC0-1.0", source: "Poly Haven" },
      ],
      next_cursor: "page3",
    });
  });
  expect(await materials.search("grass & dirt", "page2")).toEqual({
    hits: [{ id, title: metadata.title, source: "Poly Haven", thumbnail: null }],
    nextCursor: "page3",
  });
});

test("downloads the base color once and reuses it with a fresh offline library instance", async () => {
  let downloaded = 0;
  let offline = false;
  const materials = await library((url) => {
    if (offline) throw Error("offline");
    if (url.href === cdn) {
      downloaded++;
      return new Response(bytes);
    }
    expect(decodeURIComponent(url.pathname)).toBe(`/api/v1/assets/${id}`);
    return Response.json(asset);
  });
  expect(await materials.list()).toEqual([]);
  const [tile, sameTile] = await Promise.all([materials.download(id), materials.download(id)]);
  expect(tile).toEqual({ ...metadata, tile: `data:image/jpeg;base64,${bytes.toString("base64")}` });
  expect(sameTile).toEqual(tile);
  expect(downloaded).toBe(1);
  offline = true;
  const reopened = createPatchMaterials(join(folders.at(-1)!, "materials"), async () => {
    throw Error("offline");
  });
  expect(await reopened.list()).toEqual([metadata]);
  expect(await reopened.readSaved(id)).toEqual(tile);
  await expect(reopened.remove("../secret")).rejects.toThrow("Invalid Patch material");
  await reopened.remove(id);
  expect(await reopened.list()).toEqual([]);
  await expect(reopened.readSaved(id)).rejects.toThrow("not downloaded");
  await reopened.remove(id);
  await expect(reopened.search("grass")).rejects.toThrow("offline");
});

test("failed downloads leave no saved entry and can be retried", async () => {
  let corrupted = true;
  const materials = await library((url) =>
    url.href === cdn
      ? new Response(corrupted ? Uint8Array.of(255, 216, 0, 0) : bytes)
      : Response.json(asset),
  );
  await expect(materials.download(id)).rejects.toThrow("verification");
  expect(await materials.list()).toEqual([]);
  corrupted = false;
  expect((await materials.download(id)).id).toBe(id);
});

test("rejects invalid IDs, unsupported licenses and non-Patch download URLs", async () => {
  let details: unknown = { ...asset, license: { spdx: "CC-BY-4.0" } };
  const materials = await library((url) => {
    expect(url.hostname).toBe("patch.gg");
    return Response.json(details);
  });
  await expect(materials.download("../secret")).rejects.toThrow("Invalid Patch material");
  await expect(materials.download(id)).rejects.toThrow("CC0");
  details = {
    ...asset,
    variants: [
      { files: [{ ...asset.variants[0]!.files[0], url: "https://example.test/grass.jpg" }] },
    ],
  };
  await expect(materials.download(id)).rejects.toThrow("compatible");
  expect(await materials.list()).toEqual([]);
});

test("reading a missing saved material never fetches it from Patch", async () => {
  let requests = 0;
  const materials = await library(() => {
    requests++;
    return Response.json(asset);
  });
  await expect(materials.readSaved(id)).rejects.toThrow("not downloaded");
  expect(requests).toBe(0);
});
