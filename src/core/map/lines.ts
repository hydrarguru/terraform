import type { Shape } from "./vector";

export const LINE_KINDS = ["road", "highway", "track", "trail", "river", "border"] as const;

export type LineKind = (typeof LINE_KINDS)[number];

export const isLineKind = (value: unknown): value is LineKind =>
  LINE_KINDS.includes(value as LineKind);

export function nextLineKind(kind: LineKind, step: 1 | -1): LineKind {
  const count = LINE_KINDS.length;
  return LINE_KINDS[(LINE_KINDS.indexOf(kind) + step + count) % count]!;
}

type LinePreset = {
  stroke: string;
  strokeWidth: number;
  casing: { color: string; extra: number } | null;
  dash: readonly number[] | null;
  minZoom: number;
};

export const LINE_PRESETS: Record<LineKind, LinePreset> = {
  road: {
    stroke: "#c9a66b",
    strokeWidth: 3,
    casing: { color: "#5a4630", extra: 0.25 },
    dash: null,
    minZoom: 0,
  },
  highway: {
    stroke: "#e8d9a8",
    strokeWidth: 5,
    casing: { color: "#5a4630", extra: 0.25 },
    dash: null,
    minZoom: 0,
  },
  track: { stroke: "#8a6a3f", strokeWidth: 2, casing: null, dash: [6, 3], minZoom: 0.15 },
  trail: { stroke: "#6b5a43", strokeWidth: 1.5, casing: null, dash: [1, 3], minZoom: 0.25 },
  river: { stroke: "#4f8fd6", strokeWidth: 3, casing: null, dash: null, minZoom: 0 },
  border: { stroke: "#a33b3b", strokeWidth: 1.5, casing: null, dash: [8, 3, 1.5, 3], minZoom: 0 },
};

export function lineStyle(shape: Shape): LinePreset | null {
  return !shape.closed && !shape.role && shape.line ? LINE_PRESETS[shape.line] : null;
}

export type LineRenderOptions = { showAllKinds?: boolean };

type StrokePass = { color: string; width: number; dash: number[] };

export function strokePasses(
  shape: Shape,
  zoom: number,
  options?: LineRenderOptions,
): StrokePass[] {
  if (shape.stroke === null) return [];
  const preset = lineStyle(shape);
  if (preset && zoom < preset.minZoom && !options?.showAllKinds) return [];
  const width = Math.max(shape.strokeWidth, 1 / zoom);
  const core = {
    color: shape.stroke,
    width,
    dash: preset?.dash?.map((length) => length * width) ?? [],
  };
  if (!preset?.casing) return [core];
  const casing = Math.max(shape.strokeWidth * preset.casing.extra, 0.5 / zoom);
  return [{ color: preset.casing.color, width: width + 2 * casing, dash: [] }, core];
}
