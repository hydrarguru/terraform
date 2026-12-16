export type Point = { x: number; y: number };

export function ringArea(ring: Point[]): number {
  let area = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % ring.length]!;
    area += a.x * b.y - b.x * a.y;
  }
  return area / 2;
}

export function traceContours(heights: Uint8Array, size: number, level: number): Point[][] {
  const sample = (x: number, y: number) =>
    x < 0 || y < 0 || x >= size || y >= size ? 0 : heights[y * size + x]!;
  const above = (x: number, y: number) => sample(x, y) >= level;
  const positions = new Map<string, Point>();
  const next = new Map<string, string>();

  const crossing = (x0: number, y0: number, x1: number, y1: number): string => {
    const horizontal = y0 === y1;
    const key = horizontal ? `h${x0},${y0}` : `v${x0},${y0}`;
    if (!positions.has(key)) {
      const v0 = sample(x0, y0);
      const t = (level - v0) / (sample(x1, y1) - v0);
      positions.set(key, { x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t });
    }
    return key;
  };

  for (let y = -1; y < size; y++) {
    for (let x = -1; x < size; x++) {
      const corners = [above(x, y), above(x + 1, y), above(x + 1, y + 1), above(x, y + 1)];
      if (corners.every(Boolean) || !corners.some(Boolean)) continue;
      const sides: [number, number, number, number][] = [
        [x, y, x + 1, y],
        [x + 1, y, x + 1, y + 1],
        [x, y + 1, x + 1, y + 1],
        [x, y, x, y + 1],
      ];
      const keys: string[] = [];
      const entering: boolean[] = [];
      sides.forEach(([x0, y0, x1, y1], side) => {
        const from = corners[side]!;
        const to = corners[(side + 1) % 4]!;
        if (from === to) return;
        keys.push(crossing(x0, y0, x1, y1));
        entering.push(to);
      });
      const centerAbove =
        (sample(x, y) + sample(x + 1, y) + sample(x + 1, y + 1) + sample(x, y + 1)) / 4 >= level;
      const count = keys.length;
      for (let i = 0; i < count; i++) {
        if (!entering[i]) continue;
        const partner = count === 4 && centerAbove ? (i + count - 1) % count : (i + 1) % count;
        next.set(keys[partner]!, keys[i]!);
      }
    }
  }

  const rings: Point[][] = [];
  const visited = new Set<string>();
  for (const start of next.keys()) {
    if (visited.has(start)) continue;
    const ring: Point[] = [];
    let key: string | undefined = start;
    while (key !== undefined && !visited.has(key)) {
      visited.add(key);
      ring.push(positions.get(key)!);
      key = next.get(key);
    }
    if (ring.length >= 3) rings.push(ring);
  }
  return rings;
}
