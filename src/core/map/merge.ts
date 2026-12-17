import { fitClosedCurve } from "../geometry/fit";
import { contourShapes, flatten, insidePolygon } from "../geometry/bezier";
import { assembleRegions } from "../geometry/rings";
import { type Point, traceContours } from "../geometry/trace";
import { type Shape, newId } from "./vector";

const GRID = 256;
const PADDING_CELLS = 2;
const FLATTEN_TOLERANCE = 0.25;
const FIT_ERROR_CELLS = 0.75;
const FULL = 255;
const THRESHOLD = 128;

type Outline = {
  points: Float64Array;
  holes: Float64Array[];
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
};

function outline(shape: Shape): Outline {
  const [points, ...holes] = contourShapes(shape).map((contour) =>
    flatten(contour, FLATTEN_TOLERANCE),
  );
  const xs = points.filter((_, i) => i % 2 === 0);
  const ys = points.filter((_, i) => i % 2 === 1);
  return {
    points: points!,
    holes,
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
  };
}

export type Raster = {
  mask: Uint8Array;
  size: number;
  originX: number;
  originY: number;
  cell: number;
};

export function rasterise(shapes: Shape[], subtract: Shape[] = []): Raster {
  const outlines = shapes.map(outline);
  const cuts = subtract.map(outline);
  const minX = Math.min(...outlines.map((o) => o.minX));
  const minY = Math.min(...outlines.map((o) => o.minY));
  const extent = Math.max(
    ...outlines.map((o) => o.maxX - minX),
    ...outlines.map((o) => o.maxY - minY),
  );
  const cell = Math.max(extent, 1e-6) / GRID;
  const size = GRID + 2 * PADDING_CELLS + 1;
  const originX = minX - PADDING_CELLS * cell;
  const originY = minY - PADDING_CELLS * cell;
  const mask = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const wx = originX + x * cell;
      const wy = originY + y * cell;
      const covers = (o: Outline) =>
        wx >= o.minX &&
        wx <= o.maxX &&
        wy >= o.minY &&
        wy <= o.maxY &&
        insidePolygon(o.points, wx, wy) &&
        !o.holes.some((hole) => insidePolygon(hole, wx, wy));
      if (outlines.some(covers) && !cuts.some(covers)) mask[y * size + x] = FULL;
    }
  }
  return { mask, size, originX, originY, cell };
}

export const regionShape = (
  { outer, holes }: { outer: Point[]; holes: Point[][] },
  { originX, originY, cell }: Raster,
): Pick<Shape, "anchors" | "holes" | "closed"> => {
  const toAnchors = (ring: Point[]) =>
    fitClosedCurve(
      ring.map((p) => ({ x: originX + p.x * cell, y: originY + p.y * cell })),
      FIT_ERROR_CELLS * cell,
    );
  return {
    anchors: toAnchors(outer),
    ...(holes.length > 0 && { holes: holes.map(toAnchors) }),
    closed: true,
  };
};

// Parts that do not touch (islands) stay separate shapes but share a group, so they act as one object.
// shortcut: the result is resampled on a 256-cell grid, so
// curves are refitted rather than preserved; upgrade to exact polygon clipping if that shows.
export function unionShapes(shapes: Shape[], subtract: Shape[] = []): Shape[] {
  const raster = rasterise(shapes, subtract);
  const { fill, material, stroke, strokeWidth, role } = shapes[0]!;
  const regions = assembleRegions(traceContours(raster.mask, raster.size, THRESHOLD));
  const group = regions.length > 1 ? newId() : undefined;
  return regions.map((region) => ({
    id: newId(),
    ...regionShape(region, raster),
    fill,
    ...(material && { material }),
    stroke,
    strokeWidth,
    ...(group && { group }),
    ...(role && { role }),
  }));
}
