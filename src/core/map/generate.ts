import { fitClosedCurve } from "../geometry/fit";
import { type Preset, SEA_LEVEL, type TerrainStyle, generateChunk } from "./terrain";
import { assembleRegions } from "../geometry/rings";
import { type Point, ringArea, traceContours } from "../geometry/trace";
import { type Shape, type TerrainSpec, newId } from "./vector";

export const CELL_SIZE = 4;
export const DEFAULT_TOPOGRAPHY_LEVELS = 4;
export const MIN_TOPOGRAPHY_LEVELS = 2;
export const MAX_TOPOGRAPHY_LEVELS = 8;
export const rollSeed = () => Math.floor(Math.random() * 1_000_000);
export const LAND_FILL = "#6a9a55";
export const WATER_FILL = "#2c62a8";
const COAST = "#2d4a28";
const SHORE = "#1f4a80";
export const BAND_STROKE = "#4a4036";
export const BAND_FILLS = [
  "#86a85a",
  "#a1b061",
  "#bfb36b",
  "#c9a766",
  "#a98255",
  "#8a6a4d",
  "#b5aca3",
  "#e6e2dc",
];
const DEFAULT_FIT_ERROR_CELLS = 0.75;
const MIN_RING_AREA_CELLS = 4;

export const bandFill = (index: number, levels: number): string =>
  BAND_FILLS[Math.round((index * (BAND_FILLS.length - 1)) / (levels - 1))]!;

export function generateIsland(
  params: {
    preset: Preset;
    seed: number;
    size?: number;
    cellSize?: number;
    fitErrorCells?: number;
    origin: Point;
    topography?: number;
    material?: Shape["material"];
  } & Partial<TerrainStyle>,
): Shape[] {
  const {
    preset,
    seed,
    size = 128,
    cellSize = CELL_SIZE,
    fitErrorCells = DEFAULT_FIT_ERROR_CELLS,
    origin,
    topography,
    material,
    ...style
  } = params;
  const group = newId();
  const isLake = preset === "lake";
  const definedStyle: Partial<TerrainStyle> = Object.fromEntries(
    Object.entries(style).filter(([, value]) => value !== undefined),
  );
  const terrain: TerrainSpec = {
    preset,
    seed,
    size,
    origin,
    ...definedStyle,
    ...(topography !== undefined && { topography }),
  };
  const heights = generateChunk({ x: 0, y: 0, seed, preset, chunkSize: size, ...definedStyle });
  const centre = (size - 1) / 2;
  const toAnchors = (ring: Point[]) =>
    fitClosedCurve(
      ring.map((p) => ({
        x: origin.x + (p.x - centre) * cellSize,
        y: origin.y + (p.y - centre) * cellSize,
      })),
      fitErrorCells * cellSize,
    );
  const shapesAt = (
    level: number,
    look: Pick<Shape, "fill" | "stroke" | "strokeWidth" | "role" | "material">,
  ) =>
    assembleRegions(
      traceContours(heights, size, level).filter(
        (ring) => Math.abs(ringArea(ring)) >= MIN_RING_AREA_CELLS,
      ),
    ).map(({ outer, holes }) => ({
      id: newId(),
      anchors: toAnchors(outer),
      ...(holes.length > 0 && { holes: holes.map(toAnchors) }),
      closed: true,
      ...look,
      group,
      terrain,
    }));
  const coast = shapesAt(SEA_LEVEL, {
    fill: isLake ? WATER_FILL : LAND_FILL,
    stroke: isLake ? SHORE : COAST,
    strokeWidth: 1,
    ...(isLake ? { role: "lake" as const } : material && { material }),
  });
  if (topography === undefined || isLake) return coast;
  const levels = Math.max(MIN_TOPOGRAPHY_LEVELS, Math.round(topography));
  const peak = heights.reduce((max, height) => Math.max(max, height), 0);
  const bands = Array.from({ length: levels }, (_, i) =>
    peak > SEA_LEVEL
      ? shapesAt(SEA_LEVEL + ((i + 1) * (peak - SEA_LEVEL)) / (levels + 1), {
          fill: bandFill(i, levels),
          stroke: BAND_STROKE,
          strokeWidth: 0.5,
          role: "contour",
        })
      : [],
  );
  return [...coast, ...bands.flat()];
}
