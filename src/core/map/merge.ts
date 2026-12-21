import { fitClosedCurve } from "../geometry/fit";
import {
  type Bounds,
  contourShapes,
  flatten,
  insidePolygon,
  shapeBounds,
} from "../geometry/bezier";
import { assembleRegions } from "../geometry/rings";
import { type Point, traceContours } from "../geometry/trace";
import { crossesBounds } from "./paint";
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
  extent: number;
};

export function mergeableShapes(shapes: Shape[]): Shape[] {
  const candidates = shapes.filter(
    (shape) =>
      shape.closed && (shape.role === undefined || shape.role === "lake" || shape.role === "sea"),
  );
  const hasSea = candidates.some((shape) => shape.role === "sea");
  return hasSea && candidates.some((shape) => shape.role !== "sea") ? [] : candidates;
}

export function rasterise(shapes: Shape[], subtract: Shape[] = [], bounds?: Bounds): Raster {
  const outlines = shapes.map(outline);
  const cuts = subtract.map(outline);
  const minX = bounds?.minX ?? Math.min(...outlines.map((o) => o.minX));
  const minY = bounds?.minY ?? Math.min(...outlines.map((o) => o.minY));
  const maxX = bounds?.maxX ?? Math.max(...outlines.map((o) => o.maxX));
  const maxY = bounds?.maxY ?? Math.max(...outlines.map((o) => o.maxY));
  const extent = Math.max(maxX - minX, maxY - minY);
  const cell = Math.max(extent, 1e-6) / GRID;
  const size = GRID + 2 * PADDING_CELLS + 1;
  const originX = minX - PADDING_CELLS * cell;
  const originY = minY - PADDING_CELLS * cell;
  const mask = new Uint8Array(size * size);
  function paint(outline: Outline, value: number) {
    const firstX = Math.max(0, Math.floor((outline.minX - originX) / cell));
    const firstY = Math.max(0, Math.floor((outline.minY - originY) / cell));
    const lastX = Math.min(size - 1, Math.ceil((outline.maxX - originX) / cell));
    const lastY = Math.min(size - 1, Math.ceil((outline.maxY - originY) / cell));
    for (let y = firstY; y <= lastY; y++) {
      const wy = originY + y * cell;
      if (wy < outline.minY || wy > outline.maxY) continue;
      for (let x = firstX; x <= lastX; x++) {
        const wx = originX + x * cell;
        if (wx < outline.minX || wx > outline.maxX) continue;
        if (
          insidePolygon(outline.points, wx, wy) &&
          !outline.holes.some((hole) => insidePolygon(hole, wx, wy))
        ) {
          mask[y * size + x] = value;
        }
      }
    }
  }
  for (const outline of outlines) paint(outline, FULL);
  for (const cut of cuts) paint(cut, 0);
  return { mask, size, originX, originY, cell, extent };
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
// shortcut: carried paint is clipped to the merged outline, so stroke parts that were hidden outside
// their own shape can show over the other shapes; clip each stroke to its source outline if that shows.
function carriedPaint(shapes: Shape[]) {
  const strokes = shapes.flatMap((shape) => shape.paint ?? []);
  return [...new Map(strokes.map((stroke) => [JSON.stringify(stroke), stroke])).values()];
}

export function unionShapes(shapes: Shape[], subtract: Shape[] = []): Shape[] {
  const raster = rasterise(shapes, subtract);
  const { fill, material, stroke, strokeWidth, role, part } = shapes[0]!;
  const strokes = carriedPaint(shapes);
  const regions = assembleRegions(traceContours(raster.mask, raster.size, THRESHOLD));
  const group = regions.length > 1 ? newId() : undefined;
  return regions.map((region) => {
    const shape: Shape = {
      id: newId(),
      ...regionShape(region, raster),
      fill,
      ...(material && { material }),
      stroke,
      strokeWidth,
      ...(group && { group }),
      ...(role && { role }),
      ...(part && { part }),
    };
    const paint = strokes.filter((paint) => crossesBounds(paint, shapeBounds(shape)));
    return paint.length > 0 ? { ...shape, paint } : shape;
  });
}
