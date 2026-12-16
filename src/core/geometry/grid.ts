import type { Bounds } from "./bezier";

export const MIN_GRID_PIXELS = 8;

export type GridLines = { xs: number[]; ys: number[] };

const multiples = (low: number, high: number, step: number) => {
  const lines: number[] = [];
  for (let at = Math.ceil(low / step) * step; at <= high; at += step) lines.push(at);
  return lines;
};

export function gridLines(view: Bounds, spacing: number, zoom: number): GridLines {
  if (spacing * zoom < MIN_GRID_PIXELS) return { xs: [], ys: [] };
  return {
    xs: multiples(view.minX, view.maxX, spacing),
    ys: multiples(view.minY, view.maxY, spacing),
  };
}
