import { type Bounds, contourShapes, shapeBounds } from "../../core/geometry/bezier";
import type { Point } from "../../core/geometry/trace";
import type { PenState } from "../../core/map/pen";
import type { Anchor, Marker, Shape } from "../../core/map/vector";
import { DEFAULT_MARKER_TYPE } from "../../core/map/markerTypes";
import { gridLines } from "../../core/geometry/grid";
import { markerIconPaths } from "./markerIcons";

export type LayerOutline = { color: string; active: boolean; shapes: Shape[] };
import type { Camera, Viewport } from "../../core/geometry/viewCamera";

const ACCENT = "#2f7cf6";
const GRID = "rgba(128, 128, 128, 0.35)";
const LOCKED = "#f2a900";
const HANDLE_PIXELS = 4;
const ANCHOR_PIXELS = 4;
export const PEN_CLOSE_PIXELS = 8;
const MIN_ANCHORS_TO_CLOSE = 3;
const MARKER_PIXELS = 12;
const MARKER_ICON_PIXELS = 16;
const MARKER_LABEL_PIXELS = 12;

export type OverlayState = {
  camera: Camera;
  viewport: Viewport;
  ratio: number;
  gridSpacing: number | null;
  connections: { from: Point; to: Point }[];
  layerOutlines: LayerOutline[];
  selected: Shape[];
  lockedShapes: Shape[];
  markers: { marker: Marker; selected: boolean }[];
  showMarkerLabels: boolean;
  showSelectionOutline: boolean;
  emphasizeSelection: boolean;
  pivot: { x: number; y: number } | null;
  showAnchors: boolean;
  selectedAnchors: Record<string, number[]>;
  pen: PenState;
  penCanClose: boolean;
  cursor: { x: number; y: number } | null;
  marquee: { start: { x: number; y: number }; end: { x: number; y: number } } | null;
};

function drawGrid(ctx: CanvasRenderingContext2D, view: View, spacing: number, zoom: number) {
  const { xs, ys } = gridLines(view, spacing, zoom);
  ctx.strokeStyle = GRID;
  ctx.lineWidth = 1 / zoom;
  ctx.beginPath();
  for (const x of xs) {
    ctx.moveTo(x, view.minY);
    ctx.lineTo(x, view.maxY);
  }
  for (const y of ys) {
    ctx.moveTo(view.minX, y);
    ctx.lineTo(view.maxX, y);
  }
  ctx.stroke();
}

function tracePath(ctx: CanvasRenderingContext2D, anchors: Anchor[], closed: boolean) {
  ctx.beginPath();
  ctx.moveTo(anchors[0]!.x, anchors[0]!.y);
  const curveTo = (from: Anchor, to: Anchor) =>
    ctx.bezierCurveTo(
      from.x + from.outX,
      from.y + from.outY,
      to.x + to.inX,
      to.y + to.inY,
      to.x,
      to.y,
    );
  for (let i = 1; i < anchors.length; i++) curveTo(anchors[i - 1]!, anchors[i]!);
  if (closed) {
    curveTo(anchors[anchors.length - 1]!, anchors[0]!);
    ctx.closePath();
  }
}

function drawAnchors(
  ctx: CanvasRenderingContext2D,
  zoom: number,
  anchors: Anchor[],
  selectedIndices: number[],
) {
  const unit = 1 / zoom;
  ctx.lineWidth = unit;
  ctx.strokeStyle = ACCENT;
  anchors.forEach((anchor, index) => {
    for (const [dx, dy] of [
      [anchor.inX, anchor.inY],
      [anchor.outX, anchor.outY],
    ] as const) {
      if (dx === 0 && dy === 0) continue;
      ctx.beginPath();
      ctx.moveTo(anchor.x, anchor.y);
      ctx.lineTo(anchor.x + dx, anchor.y + dy);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(anchor.x + dx, anchor.y + dy, HANDLE_PIXELS * unit * 0.75, 0, Math.PI * 2);
      ctx.fillStyle = "#fff";
      ctx.fill();
      ctx.stroke();
    }
    const half = ANCHOR_PIXELS * unit;
    ctx.fillStyle = selectedIndices.includes(index) ? ACCENT : "#fff";
    ctx.fillRect(anchor.x - half, anchor.y - half, half * 2, half * 2);
    ctx.strokeRect(anchor.x - half, anchor.y - half, half * 2, half * 2);
  });
}

function strokeContours(ctx: CanvasRenderingContext2D, shape: Shape, color: string, width: number) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  for (const contour of contourShapes(shape)) {
    tracePath(ctx, contour.anchors, contour.closed);
    ctx.stroke();
  }
}

type View = { minX: number; minY: number; maxX: number; maxY: number };

const visibleCenter = (low: number, high: number, viewLow: number, viewHigh: number) =>
  (Math.max(low, viewLow) + Math.min(high, viewHigh)) / 2;

function mergedBounds(shapes: Shape[]): Bounds {
  const all = shapes.map(shapeBounds);
  return {
    minX: Math.min(...all.map((b) => b.minX)),
    minY: Math.min(...all.map((b) => b.minY)),
    maxX: Math.max(...all.map((b) => b.maxX)),
    maxY: Math.max(...all.map((b) => b.maxY)),
  };
}

function drawLockIcon(ctx: CanvasRenderingContext2D, bounds: Bounds, unit: number, view: View) {
  const { minX, minY, maxX, maxY } = bounds;
  const x = visibleCenter(minX, maxX, view.minX, view.maxX);
  const y = visibleCenter(minY, maxY, view.minY, view.maxY);
  const width = 14 * unit;
  const height = 10 * unit;
  const shackle = 4 * unit;
  ctx.lineWidth = 2 * unit;
  ctx.strokeStyle = "#fff";
  ctx.beginPath();
  ctx.arc(x, y - height / 2, shackle, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = LOCKED;
  ctx.beginPath();
  ctx.roundRect(x - width / 2, y - height / 2, width, height, 2 * unit);
  ctx.fill();
  ctx.lineWidth = 1 * unit;
  ctx.stroke();
  ctx.lineWidth = 1.5 * unit;
  ctx.strokeStyle = LOCKED;
  ctx.beginPath();
  ctx.arc(x, y - height / 2, shackle, Math.PI, 0);
  ctx.stroke();
}

function drawLocked(ctx: CanvasRenderingContext2D, shapes: Shape[], unit: number, view: View) {
  const landmasses = new Map<string, Shape[]>();
  for (const shape of shapes) {
    if (shape.anchors.length < 2) continue;
    const key = shape.group ?? shape.id;
    landmasses.set(key, [...(landmasses.get(key) ?? []), shape]);
  }
  ctx.setLineDash([6 * unit, 4 * unit]);
  for (const members of landmasses.values()) {
    for (const shape of members) strokeContours(ctx, shape, LOCKED, 2 * unit);
  }
  ctx.setLineDash([]);
  for (const members of landmasses.values()) {
    drawLockIcon(ctx, mergedBounds(members), unit, view);
  }
}

const iconCache = new Map<string, Path2D[]>();

function iconShapes(type: string, paths: string[]): Path2D[] {
  const cached = iconCache.get(type);
  if (cached) return cached;
  const shapes = paths.map((d) => new Path2D(d));
  iconCache.set(type, shapes);
  return shapes;
}

function drawMarkerIcon(ctx: CanvasRenderingContext2D, marker: Marker, unit: number) {
  const type = marker.type ?? DEFAULT_MARKER_TYPE;
  const scale = (MARKER_ICON_PIXELS * unit) / 24;
  ctx.save();
  ctx.translate(marker.x - 12 * scale, marker.y - 12 * scale);
  ctx.scale(scale, scale);
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#fff";
  for (const shape of iconShapes(type, markerIconPaths(type))) ctx.stroke(shape);
  ctx.restore();
}

function drawMarkerLabel(ctx: CanvasRenderingContext2D, marker: Marker, unit: number) {
  const text = marker.label ?? marker.entry;
  if (!text) return;
  ctx.font = `600 ${MARKER_LABEL_PIXELS * unit}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#1a1a1a";
  ctx.fillText(text, marker.x, marker.y + (MARKER_PIXELS + 4) * unit);
}

function drawLinkBadge(ctx: CanvasRenderingContext2D, marker: Marker, unit: number) {
  const offset = MARKER_PIXELS * 0.7 * unit;
  ctx.beginPath();
  ctx.arc(marker.x + offset, marker.y - offset, 4 * unit, 0, Math.PI * 2);
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.lineWidth = 1.5 * unit;
  ctx.strokeStyle = marker.color ?? ACCENT;
  ctx.stroke();
}

function drawMarker(
  ctx: CanvasRenderingContext2D,
  marker: Marker,
  selected: boolean,
  unit: number,
) {
  const radius = MARKER_PIXELS * unit;
  ctx.beginPath();
  ctx.arc(marker.x, marker.y, radius, 0, Math.PI * 2);
  ctx.fillStyle = marker.color ?? ACCENT;
  ctx.fill();
  ctx.lineWidth = 2 * unit;
  ctx.strokeStyle = "#fff";
  ctx.stroke();
  drawMarkerIcon(ctx, marker, unit);
  if (marker.entry) drawLinkBadge(ctx, marker, unit);
  if (!selected) return;
  ctx.beginPath();
  ctx.arc(marker.x, marker.y, radius + 3 * unit, 0, Math.PI * 2);
  ctx.lineWidth = 1.5 * unit;
  ctx.strokeStyle = marker.color ?? ACCENT;
  ctx.stroke();
}

export function drawOverlay(ctx: CanvasRenderingContext2D, state: OverlayState) {
  const { camera, viewport, ratio } = state;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, viewport.width * ratio, viewport.height * ratio);
  const scale = camera.zoom * ratio;
  ctx.setTransform(scale, 0, 0, scale, -camera.x * scale, -camera.y * scale);
  const unit = 1 / camera.zoom;
  const view = {
    minX: camera.x,
    minY: camera.y,
    maxX: camera.x + viewport.width / camera.zoom,
    maxY: camera.y + viewport.height / camera.zoom,
  };

  if (state.gridSpacing) drawGrid(ctx, view, state.gridSpacing, camera.zoom);

  if (state.connections.length) {
    ctx.save();
    ctx.beginPath();
    for (const { from, to } of state.connections) {
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
    }
    ctx.strokeStyle = "rgba(255,255,255,0.8)";
    ctx.lineWidth = 4 * unit;
    ctx.stroke();
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = 2 * unit;
    ctx.setLineDash([7 * unit, 4 * unit]);
    ctx.stroke();
    ctx.restore();
  }

  for (const { color, active, shapes } of state.layerOutlines) {
    ctx.strokeStyle = color;
    ctx.globalAlpha = active ? 1 : 0.7;
    ctx.lineWidth = (active ? 3.5 : 3) * unit;
    for (const shape of shapes) {
      if (shape.anchors.length < 2) continue;
      for (const contour of contourShapes(shape)) {
        tracePath(ctx, contour.anchors, contour.closed);
        ctx.stroke();
      }
    }
  }
  ctx.globalAlpha = 1;

  const lockedSelected = state.selected.filter((shape) => shape.locked);
  const locked = new Map(
    [...state.lockedShapes, ...lockedSelected].map((shape) => [shape.id, shape]),
  );
  drawLocked(ctx, [...locked.values()], unit, view);

  for (const { marker, selected } of state.markers) {
    drawMarker(ctx, marker, selected, unit);
    if (state.showMarkerLabels) drawMarkerLabel(ctx, marker, unit);
  }

  for (const shape of state.selected) {
    if (shape.anchors.length < 2) continue;
    if (shape.locked) continue;
    if (state.emphasizeSelection) {
      strokeContours(ctx, shape, ACCENT, 2 * unit);
    } else if (state.showSelectionOutline) {
      strokeContours(ctx, shape, ACCENT, 1.5 * unit);
    }
    if (state.showAnchors) {
      const selected = state.selectedAnchors[shape.id] ?? [];
      drawAnchors(ctx, camera.zoom, shape.anchors, selected);
    }
  }

  if (state.pivot) {
    const { x, y } = state.pivot;
    const arm = 6 * unit;
    ctx.lineWidth = unit;
    ctx.strokeStyle = ACCENT;
    ctx.beginPath();
    ctx.moveTo(x - arm, y);
    ctx.lineTo(x + arm, y);
    ctx.moveTo(x, y - arm);
    ctx.lineTo(x, y + arm);
    ctx.stroke();
  }

  const pen = state.pen;
  if (pen && pen.anchors.length > 0) {
    if (pen.anchors.length > 1) {
      tracePath(ctx, pen.anchors, false);
      ctx.lineWidth = 1.5 * unit;
      ctx.strokeStyle = ACCENT;
      ctx.stroke();
    }
    const last = pen.anchors[pen.anchors.length - 1]!;
    if (state.cursor) {
      ctx.setLineDash([4 * unit, 4 * unit]);
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(state.cursor.x, state.cursor.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    drawAnchors(ctx, camera.zoom, pen.anchors, [pen.anchors.length - 1]);
    if (state.penCanClose) {
      const first = pen.anchors[0]!;
      const closing =
        pen.anchors.length >= MIN_ANCHORS_TO_CLOSE &&
        state.cursor !== null &&
        Math.hypot(state.cursor.x - first.x, state.cursor.y - first.y) <= PEN_CLOSE_PIXELS * unit;
      ctx.beginPath();
      ctx.arc(first.x, first.y, PEN_CLOSE_PIXELS * unit, 0, Math.PI * 2);
      ctx.lineWidth = unit * 1.5;
      ctx.strokeStyle = ACCENT;
      if (closing) {
        ctx.fillStyle = `${ACCENT}44`;
        ctx.fill();
      }
      ctx.stroke();
    }
  }

  if (state.marquee) {
    const { start, end } = state.marquee;
    ctx.beginPath();
    ctx.rect(start.x, start.y, end.x - start.x, end.y - start.y);
    ctx.fillStyle = `${ACCENT}22`;
    ctx.fill();
    ctx.lineWidth = unit;
    ctx.strokeStyle = ACCENT;
    ctx.stroke();
  }
}
