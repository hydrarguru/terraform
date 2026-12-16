import type { Bounds } from "./bezier";

const LARGE_SHAPE_CELLS = 64;
const MAX_QUERY_CELLS = 100_000;

type Entry = { bounds: Bounds; cells: string[] | null };

const overlaps = (a: Bounds, b: Bounds) =>
  a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;

const isFinite4 = ({ minX, minY, maxX, maxY }: Bounds) =>
  [minX, minY, maxX, maxY].every(Number.isFinite);

export function createGridIndex(cellSize: number) {
  const entries = new Map<string, Entry>();
  const cells = new Map<string, Set<string>>();
  const large = new Set<string>();

  const cellRange = (bounds: Bounds) => ({
    x0: Math.floor(bounds.minX / cellSize),
    x1: Math.floor(bounds.maxX / cellSize),
    y0: Math.floor(bounds.minY / cellSize),
    y1: Math.floor(bounds.maxY / cellSize),
  });

  const cellCount = (range: ReturnType<typeof cellRange>) =>
    (range.x1 - range.x0 + 1) * (range.y1 - range.y0 + 1);

  function remove(id: string) {
    const entry = entries.get(id);
    if (!entry) return;
    entries.delete(id);
    if (entry.cells === null) {
      large.delete(id);
      return;
    }
    for (const key of entry.cells) {
      const members = cells.get(key);
      members?.delete(id);
      if (members?.size === 0) cells.delete(key);
    }
  }

  return {
    insert(id: string, bounds: Bounds) {
      remove(id);
      if (!isFinite4(bounds)) return;
      const range = cellRange(bounds);
      if (cellCount(range) > LARGE_SHAPE_CELLS) {
        entries.set(id, { bounds, cells: null });
        large.add(id);
        return;
      }
      const keys: string[] = [];
      for (let y = range.y0; y <= range.y1; y++) {
        for (let x = range.x0; x <= range.x1; x++) {
          const key = `${x},${y}`;
          keys.push(key);
          const members = cells.get(key) ?? new Set<string>();
          members.add(id);
          cells.set(key, members);
        }
      }
      entries.set(id, { bounds, cells: keys });
    },

    remove,

    query(bounds: Bounds): string[] {
      const range = cellRange(bounds);
      const found = new Set<string>();
      if (!isFinite4(bounds)) return [];
      if (cellCount(range) > MAX_QUERY_CELLS) {
        for (const [id, entry] of entries) if (overlaps(entry.bounds, bounds)) found.add(id);
        return [...found];
      }
      for (let y = range.y0; y <= range.y1; y++) {
        for (let x = range.x0; x <= range.x1; x++) {
          for (const id of cells.get(`${x},${y}`) ?? []) found.add(id);
        }
      }
      for (const id of large) found.add(id);
      return [...found].filter((id) => overlaps(entries.get(id)!.bounds, bounds));
    },

    clear() {
      entries.clear();
      cells.clear();
      large.clear();
    },
  };
}
