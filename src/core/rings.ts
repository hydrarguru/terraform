import { type Point, ringArea } from "./trace";

export type Region = { outer: Point[]; holes: Point[][] };

function contains(ring: Point[], point: Point): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]!;
    const b = ring[j]!;
    if (
      a.y > point.y !== b.y > point.y &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x
    ) {
      inside = !inside;
    }
  }
  return inside;
}

export function assembleRegions(rings: Point[][]): Region[] {
  const regions = rings
    .filter((ring) => ringArea(ring) > 0)
    .map((outer) => ({ outer, holes: [] as Point[][] }));
  for (const hole of rings.filter((ring) => ringArea(ring) < 0)) {
    const parents = regions.filter((region) => contains(region.outer, hole[0]!));
    const parent = parents.sort((a, b) => ringArea(a.outer) - ringArea(b.outer))[0];
    parent?.holes.push(hole);
  }
  return regions;
}
