import { fitClosedCurve } from "./fit";
import { type Preset, SEA_LEVEL, generateChunk } from "./terrain";
import { type Point, ringArea, traceContours } from "./trace";
import { type Shape, newId } from "./vector";

const LAND_FILL = "#6a9a55";
const WATER_FILL = "#2c62a8";
const COAST = "#2d4a28";
const DEFAULT_FIT_ERROR_CELLS = 0.75;
const MIN_RING_AREA_CELLS = 4;

export function generateIsland(params: {
  preset: Preset;
  seed: number;
  size?: number;
  cellSize?: number;
  fitErrorCells?: number;
  origin: Point;
}): Shape[] {
  const {
    preset,
    seed,
    size = 128,
    cellSize = 4,
    fitErrorCells = DEFAULT_FIT_ERROR_CELLS,
    origin,
  } = params;
  const heights = generateChunk({ x: 0, y: 0, seed, preset, chunkSize: size });
  const centre = (size - 1) / 2;
  const rings = traceContours(heights, size, SEA_LEVEL).filter(
    (ring) => Math.abs(ringArea(ring)) >= MIN_RING_AREA_CELLS,
  );
  const toShape = (ring: Point[], fill: string): Shape => ({
    id: newId(),
    anchors: fitClosedCurve(
      ring.map((p) => ({
        x: origin.x + (p.x - centre) * cellSize,
        y: origin.y + (p.y - centre) * cellSize,
      })),
      fitErrorCells * cellSize,
    ),
    closed: true,
    fill,
    stroke: COAST,
    strokeWidth: 1,
  });
  const lands = rings.filter((ring) => ringArea(ring) > 0).map((ring) => toShape(ring, LAND_FILL));
  const lakes = rings.filter((ring) => ringArea(ring) < 0).map((ring) => toShape(ring, WATER_FILL));
  return [...lands, ...lakes];
}
