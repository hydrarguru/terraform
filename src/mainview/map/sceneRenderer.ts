import { type Bounds, contourShapes, shapeBounds } from "../../core/geometry/bezier";
import { lodLevel, lodPolyline } from "../../core/geometry/simplify";
import { createGridIndex } from "../../core/geometry/spatial";
import { type LineRenderOptions, strokePasses } from "../../core/map/lines";
import type { MapDocument, Material, PaintStroke, Shape } from "../../core/map/vector";
import { type Camera, type Viewport, viewBounds } from "../../core/geometry/viewCamera";

const GRID_CELL = 256;
const MIN_SCREEN_PIXELS = 0.5;
const LAYER_STRIDE = 1_000_000_000;
const SEA_DEPTH = 1_000 * LAYER_STRIDE;
const EXACT_LEVEL = -1;
const DIMMED_ALPHA = 0.3;

type Placement = {
  shape: Shape;
  bounds: Bounds;
  layerVisible: boolean;
  layer: number;
  order: number;
};

export function createSceneRenderer(onMaterialLoad: () => void, lineOptions?: LineRenderOptions) {
  const index = createGridIndex(GRID_CELL);
  const placements = new Map<string, Placement>();
  const paths = new WeakMap<Shape, Map<number, Path2D>>();

  const textures = new Map<
    string,
    { image: HTMLImageElement; patterns: Map<number, CanvasPattern> }
  >();

  function patternFor(
    ctx: CanvasRenderingContext2D,
    { tile, size }: Material,
    decoded?: HTMLImageElement,
  ) {
    let texture = textures.get(tile);
    if (!texture) {
      const image = decoded ?? new Image();
      texture = { image, patterns: new Map() };
      textures.set(tile, texture);
      if (!decoded) {
        image.onload = onMaterialLoad;
        image.src = tile;
      }
    }
    const { image, patterns } = texture;
    if (!image.complete || !image.naturalWidth) return null;
    const existing = patterns.get(size);
    if (existing) return existing;
    const pattern = ctx.createPattern(image, "repeat");
    if (pattern) {
      pattern.setTransform(
        new DOMMatrix().scale(size / image.naturalWidth, size / image.naturalHeight),
      );
      patterns.set(size, pattern);
    }
    return pattern;
  }

  function exactPath(shape: Shape): Path2D {
    const path = new Path2D();
    for (const contour of contourShapes(shape)) addExactContour(path, contour);
    return path;
  }

  function addExactContour(path: Path2D, { anchors, closed }: Shape) {
    path.moveTo(anchors[0]!.x, anchors[0]!.y);
    const curveTo = (from: (typeof anchors)[number], to: (typeof anchors)[number]) =>
      path.bezierCurveTo(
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
      path.closePath();
    }
  }

  function simplifiedPath(shape: Shape, level: number): Path2D {
    const path = new Path2D();
    for (const contour of contourShapes(shape)) {
      const points = lodPolyline(contour, level);
      path.moveTo(points[0]!, points[1]!);
      for (let i = 2; i < points.length; i += 2) path.lineTo(points[i]!, points[i + 1]!);
      if (contour.closed) path.closePath();
    }
    return path;
  }

  function pathFor(shape: Shape, level: number | null): Path2D {
    const key = level ?? EXACT_LEVEL;
    let byLevel = paths.get(shape);
    if (!byLevel) paths.set(shape, (byLevel = new Map()));
    let path = byLevel.get(key);
    if (!path) {
      path = level === null ? exactPath(shape) : simplifiedPath(shape, level);
      byLevel.set(key, path);
    }
    return path;
  }

  return {
    setDocument(doc: MapDocument) {
      const seen = new Set<string>();
      doc.layers.forEach((layer, layerIndex) => {
        layer.shapes.forEach((shape, shapeIndex) => {
          seen.add(shape.id);
          const order =
            layerIndex * LAYER_STRIDE + shapeIndex - (shape.role === "sea" ? SEA_DEPTH : 0);
          const previous = placements.get(shape.id);
          if (previous?.shape === shape) {
            previous.order = order;
            previous.layer = layerIndex;
            previous.layerVisible = layer.visible;
            return;
          }
          const bounds = shapeBounds(shape);
          if (shape.anchors.length >= 2) index.insert(shape.id, bounds);
          else index.remove(shape.id);
          placements.set(shape.id, {
            shape,
            bounds,
            layerVisible: layer.visible,
            layer: layerIndex,
            order,
          });
        });
      });
      for (const id of placements.keys()) {
        if (seen.has(id)) continue;
        index.remove(id);
        placements.delete(id);
      }
    },

    dispose() {
      for (const { image } of textures.values()) image.onload = null;
      textures.clear();
    },

    query: (bounds: Bounds) => index.query(bounds),

    draw(
      ctx: CanvasRenderingContext2D,
      camera: Camera,
      viewport: Viewport,
      ratio: number,
      background: string,
      focusLayer: number | null = null,
      preview?: { ids: Set<string>; material: Material; image: HTMLImageElement },
      brush?: { ids: Set<string>; stroke: PaintStroke },
    ) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, viewport.width * ratio, viewport.height * ratio);
      const visible = index
        .query(viewBounds(camera, viewport))
        .map((id) => placements.get(id)!)
        .filter((placement) => placement.layerVisible)
        .sort((a, b) => a.order - b.order);
      ctx.setTransform(
        camera.zoom * ratio,
        0,
        0,
        camera.zoom * ratio,
        -camera.x * camera.zoom * ratio,
        -camera.y * camera.zoom * ratio,
      );
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      const level = lodLevel(camera.zoom);
      for (const { shape, bounds, layer } of visible) {
        const onScreen =
          Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY) * camera.zoom;
        if (onScreen < MIN_SCREEN_PIXELS) continue;
        ctx.globalAlpha = focusLayer !== null && layer !== focusLayer ? DIMMED_ALPHA : 1;
        const path = pathFor(shape, level);
        if (shape.fill !== null) {
          const hover = preview?.ids.has(shape.id) ? preview : undefined;
          const material = hover?.material ?? shape.material;
          ctx.fillStyle = (material && patternFor(ctx, material, hover?.image)) || shape.fill;
          ctx.fill(path, "evenodd");
          const live = brush?.ids.has(shape.id) ? brush.stroke : undefined;
          if (shape.paint || live) {
            ctx.save();
            ctx.clip(path, "evenodd");
            const alpha = ctx.globalAlpha;
            const strokes = shape.paint ?? [];
            for (const { points, width, opacity, source } of live ? [...strokes, live] : strokes) {
              const ink = typeof source === "string" ? source : patternFor(ctx, source);
              if (!ink) continue;
              ctx.globalAlpha = alpha * opacity;
              const start = points[0]!;
              ctx.beginPath();
              if (points.length === 1) {
                ctx.fillStyle = ink;
                ctx.arc(start.x, start.y, width / 2, 0, Math.PI * 2);
                ctx.fill();
              } else {
                ctx.strokeStyle = ink;
                ctx.lineWidth = width;
                ctx.moveTo(start.x, start.y);
                for (let i = 1; i < points.length; i++) ctx.lineTo(points[i]!.x, points[i]!.y);
                ctx.stroke();
              }
            }
            ctx.restore();
          }
        }
        for (const { color, width, dash } of strokePasses(shape, camera.zoom, lineOptions)) {
          ctx.strokeStyle = color;
          ctx.lineWidth = width;
          if (dash.length) ctx.setLineDash(dash);
          ctx.stroke(path);
          if (dash.length) ctx.setLineDash([]);
        }
      }
      ctx.globalAlpha = 1;
    },
  };
}
