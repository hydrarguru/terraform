export type SavedPatchMaterial = { id: string; title: string; credit: string };
export type PatchMaterialHit = {
  id: string;
  title: string;
  source: string;
  thumbnail: string | null;
};
export type PatchMaterialPage = { hits: PatchMaterialHit[]; nextCursor: string | null };
export type DownloadedPatchMaterial = SavedPatchMaterial & { tile: string };
