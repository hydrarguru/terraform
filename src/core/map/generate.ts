import { fitClosedCurve } from "../geometry/fit";
import { type Preset, SEA_LEVEL, type TerrainStyle, generateChunk } from "./terrain";
import { assembleRegions } from "../geometry/rings";
import { type Point, ringArea, traceContours } from "../geometry/trace";
import { type Shape, type TerrainSpec, newId } from "./vector";

export const CELL_SIZE = 4;
export const rollSeed = () => Math.floor(Math.random() * 1_000_000);
export const LAND_FILL = "#6a9a55";
export const WATER_FILL = "#2c62a8";
const COAST = "#2d4a28";
const SHORE = "#1f4a80";
const DEFAULT_FIT_ERROR_CELLS = 0.75;
const MIN_RING_AREA_CELLS = 4;

export function generateIsland(
  params: {
    preset: Preset;
    seed: number;
    size?: number;
    cellSize?: number;
    fitErrorCells?: number;
    origin: Point;
  } & Partial<TerrainStyle>,
): Shape[] {
  const {
    preset,
    seed,
    size = 128,
    cellSize = CELL_SIZE,
    fitErrorCells = DEFAULT_FIT_ERROR_CELLS,
    origin,
    ...style
  } = params;
  const group = newId();
  const isLake = preset === "lake";
  const definedStyle: Partial<TerrainStyle> = Object.fromEntries(
    Object.entries(style).filter(([, value]) => value !== undefined),
  );
  const terrain: TerrainSpec = { preset, seed, size, origin, ...definedStyle };
  const heights = generateChunk({ x: 0, y: 0, seed, preset, chunkSize: size, ...definedStyle });
  const centre = (size - 1) / 2;
  const rings = traceContours(heights, size, SEA_LEVEL).filter(
    (ring) => Math.abs(ringArea(ring)) >= MIN_RING_AREA_CELLS,
  );
  const toAnchors = (ring: Point[]) =>
    fitClosedCurve(
      ring.map((p) => ({
        x: origin.x + (p.x - centre) * cellSize,
        y: origin.y + (p.y - centre) * cellSize,
      })),
      fitErrorCells * cellSize,
    );
  return assembleRegions(rings).map(({ outer, holes }) => ({
    id: newId(),
    anchors: toAnchors(outer),
    ...(holes.length > 0 && { holes: holes.map(toAnchors) }),
    closed: true,
    fill: isLake ? WATER_FILL : LAND_FILL,
    stroke: isLake ? SHORE : COAST,
    strokeWidth: 1,
    group,
    terrain,
    ...(isLake && { role: "lake" as const }),
  }));
}
