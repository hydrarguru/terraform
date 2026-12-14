import { type Bounds, shapeBounds } from "../core/bezier";
import { lodLevel, lodPolyline } from "../core/simplify";
import { createGridIndex } from "../core/spatial";
import type { MapDocument, Shape } from "../core/vector";
import { type Camera, type Viewport, viewBounds } from "../core/viewCamera";

const GRID_CELL = 256;
const MIN_SCREEN_PIXELS = 0.5;
const LAYER_STRIDE = 1_000_000_000;
const EXACT_LEVEL = -1;

type Placement = { shape: Shape; bounds: Bounds; layerVisible: boolean; order: number };

export function createSceneRenderer() {
  const index = createGridIndex(GRID_CELL);
  const placements = new Map<string, Placement>();
  const paths = new WeakMap<Shape, Map<number, Path2D>>();

  function exactPath(shape: Shape): Path2D {
    const path = new Path2D();
    const { anchors, closed } = shape;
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
    return path;
  }

  function simplifiedPath(shape: Shape, level: number): Path2D {
    const points = lodPolyline(shape, level);
    const path = new Path2D();
    path.moveTo(points[0]!, points[1]!);
    for (let i = 2; i < points.length; i += 2) path.lineTo(points[i]!, points[i + 1]!);
    if (shape.closed) path.closePath();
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
          const order = layerIndex * LAYER_STRIDE + shapeIndex;
          const previous = placements.get(shape.id);
          if (previous?.shape === shape) {
            previous.order = order;
            previous.layerVisible = layer.visible;
            return;
          }
          const bounds = shapeBounds(shape);
          if (shape.anchors.length >= 2) index.insert(shape.id, bounds);
          else index.remove(shape.id);
          placements.set(shape.id, { shape, bounds, layerVisible: layer.visible, order });
        });
      });
      for (const id of placements.keys()) {
        if (seen.has(id)) continue;
        index.remove(id);
        placements.delete(id);
      }
    },

    query: (bounds: Bounds) => index.query(bounds),

    draw(
      ctx: CanvasRenderingContext2D,
      camera: Camera,
      viewport: Viewport,
      ratio: number,
      background: string,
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
      for (const { shape, bounds } of visible) {
        const onScreen =
          Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY) * camera.zoom;
        if (onScreen < MIN_SCREEN_PIXELS) continue;
        const path = pathFor(shape, level);
        if (shape.fill !== null) {
          ctx.fillStyle = shape.fill;
          ctx.fill(path);
        }
        if (shape.stroke !== null) {
          ctx.strokeStyle = shape.stroke;
          ctx.lineWidth = Math.max(shape.strokeWidth, 1 / camera.zoom);
          ctx.stroke(path);
        }
      }
    },
  };
}
