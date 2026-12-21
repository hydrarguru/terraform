import { LINE_PRESETS, type LineKind } from "./lines";
import { type Bounds, shapeBounds } from "../geometry/bezier";

import type { Interior } from "./interior";
import { crossesBounds, thinStroke } from "./paint";
import { bandsFor } from "./topography";
import {
  type Anchor,
  LAYER_COLORS,
  type Layer,
  type MapDocument,
  type Material,
  type PaintStroke,
  type Shape,
  emptyDocument,
  layerColor,
  newId,
} from "./vector";

export type AnchorPart = "anchor" | "in" | "out";

const mapLayer = (
  doc: MapDocument,
  layerId: string,
  change: (layer: Layer) => Layer,
): MapDocument => ({
  ...doc,
  layers: doc.layers.map((layer) => (layer.id === layerId ? change(layer) : layer)),
});

export function findShape(
  doc: MapDocument,
  shapeId: string,
): { layer: Layer; shape: Shape } | null {
  for (const layer of doc.layers) {
    const shape = layer.shapes.find((candidate) => candidate.id === shapeId);
    if (shape) return { layer, shape };
  }
  return null;
}

export const addShape = (doc: MapDocument, layerId: string, shape: Shape): MapDocument =>
  mapLayer(doc, layerId, (layer) => ({ ...layer, shapes: [...layer.shapes, shape] }));

export function removeShape(doc: MapDocument, shapeId: string): MapDocument {
  const found = findShape(doc, shapeId);
  if (!found || found.shape.locked) return doc;
  return mapLayer(doc, found.layer.id, (layer) => ({
    ...layer,
    shapes: layer.shapes.filter((shape) => shape.id !== shapeId),
  }));
}

function mapShape(doc: MapDocument, shapeId: string, change: (shape: Shape) => Shape): MapDocument {
  const found = findShape(doc, shapeId);
  if (!found) return doc;
  return mapLayer(doc, found.layer.id, (layer) => ({
    ...layer,
    shapes: layer.shapes.map((shape) => (shape.id === shapeId ? change(shape) : shape)),
  }));
}

export const updateShape = (
  doc: MapDocument,
  shapeId: string,
  change: (shape: Shape) => Shape,
): MapDocument => (findShape(doc, shapeId)?.shape.locked ? doc : mapShape(doc, shapeId, change));

export function setShapeLineKind(
  doc: MapDocument,
  id: string,
  line: LineKind | undefined,
): MapDocument {
  const found = findShape(doc, id);
  if (
    !found ||
    found.layer.locked ||
    found.shape.closed ||
    found.shape.role ||
    found.shape.line === line
  ) {
    return doc;
  }
  return updateShape(doc, id, (shape) => {
    if (!line) {
      const plain = { ...shape };
      delete plain.line;
      return plain;
    }
    const paint = shape.line
      ? {}
      : { stroke: LINE_PRESETS[line].stroke, strokeWidth: LINE_PRESETS[line].strokeWidth };
    return { ...shape, ...paint, line, fill: null, material: undefined };
  });
}

export const setShapesLocked = (doc: MapDocument, ids: string[], locked: boolean): MapDocument =>
  ids.reduce((next, id) => mapShape(next, id, (shape) => ({ ...shape, locked })), doc);

const shiftAnchors = (anchors: Shape["anchors"], dx: number, dy: number) =>
  anchors.map((anchor) => ({ ...anchor, x: anchor.x + dx, y: anchor.y + dy }));

function mapPaint(shape: Shape, mapPoint: (point: Point) => Point, scale = 1) {
  return (
    shape.paint && {
      paint: shape.paint.map((stroke) => ({
        ...stroke,
        width: stroke.width * scale,
        points: stroke.points.map(mapPoint),
      })),
    }
  );
}

export const moveShape = (shape: Shape, dx: number, dy: number): Shape => ({
  ...shape,
  ...mapPaint(shape, ({ x, y }) => ({ x: x + dx, y: y + dy })),
  anchors: shiftAnchors(shape.anchors, dx, dy),
  ...(shape.holes && { holes: shape.holes.map((hole) => shiftAnchors(hole, dx, dy)) }),
  ...(shape.terrain && {
    terrain: {
      ...shape.terrain,
      origin: { x: shape.terrain.origin.x + dx, y: shape.terrain.origin.y + dy },
    },
  }),
});

type Point = { x: number; y: number };
type Turn = (x: number, y: number) => Point;

function transformAnchors(anchors: Shape["anchors"], pivot: Point, turn: Turn) {
  return anchors.map((anchor) => {
    const at = turn(anchor.x - pivot.x, anchor.y - pivot.y);
    const handleIn = turn(anchor.inX, anchor.inY);
    const handleOut = turn(anchor.outX, anchor.outY);
    return {
      x: pivot.x + at.x,
      y: pivot.y + at.y,
      inX: handleIn.x,
      inY: handleIn.y,
      outX: handleOut.x,
      outY: handleOut.y,
    };
  });
}

export function selectionBounds(doc: MapDocument, ids: string[]): Bounds | null {
  const bounds = ids.flatMap((id) => findShape(doc, id)?.shape ?? []).map(shapeBounds);
  if (bounds.length === 0) return null;
  return {
    minX: Math.min(...bounds.map((b) => b.minX)),
    minY: Math.min(...bounds.map((b) => b.minY)),
    maxX: Math.max(...bounds.map((b) => b.maxX)),
    maxY: Math.max(...bounds.map((b) => b.maxY)),
  };
}

export function selectionCenter(doc: MapDocument, ids: string[]): Point | null {
  const bounds = selectionBounds(doc, ids);
  return bounds && { x: (bounds.minX + bounds.maxX) / 2, y: (bounds.minY + bounds.maxY) / 2 };
}

export function transformShapes(
  doc: MapDocument,
  ids: string[],
  { angle = 0, scale = 1 }: { angle?: number; scale?: number },
): MapDocument {
  const pivot = selectionCenter(doc, ids);
  if (!pivot || !(scale > 0)) return doc;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const turn: Turn = (x, y) => ({ x: (x * cos - y * sin) * scale, y: (x * sin + y * cos) * scale });
  return ids.reduce(
    (next, id) =>
      updateShape(next, id, ({ terrain, holes, ...shape }) => {
        return {
          ...shape,
          ...mapPaint(
            shape,
            ({ x, y }) => {
              const offset = turn(x - pivot.x, y - pivot.y);
              return { x: pivot.x + offset.x, y: pivot.y + offset.y };
            },
            scale,
          ),
          anchors: transformAnchors(shape.anchors, pivot, turn),
          ...(holes && { holes: holes.map((hole) => transformAnchors(hole, pivot, turn)) }),
          ...(terrain &&
            angle === 0 && {
              terrain: {
                ...terrain,
                size: terrain.size * scale,
                origin: scalePoint(terrain.origin, pivot, scale),
              },
            }),
        };
      }),
    doc,
  );
}

export function stretchShapes(
  doc: MapDocument,
  ids: string[],
  axis: "x" | "y",
  fixed: number,
  factor: number,
): MapDocument {
  if (!(factor > 0)) return doc;
  const stretch = (anchors: Shape["anchors"]) =>
    anchors.map((anchor) => ({
      ...anchor,
      [axis]: fixed + (anchor[axis] - fixed) * factor,
      [`in${axis.toUpperCase()}`]: anchor[axis === "x" ? "inX" : "inY"] * factor,
      [`out${axis.toUpperCase()}`]: anchor[axis === "x" ? "outX" : "outY"] * factor,
    }));
  return ids.reduce(
    (next, id) =>
      updateShape(next, id, (shape) => ({
        ...shape,
        ...mapPaint(shape, (point) => ({
          ...point,
          [axis]: fixed + (point[axis] - fixed) * factor,
        })),
        anchors: stretch(shape.anchors),
        ...(shape.holes && { holes: shape.holes.map(stretch) }),
      })),
    doc,
  );
}

const touches = (a: Shape, b: Shape): boolean => {
  const [p, q] = [shapeBounds(a), shapeBounds(b)];
  return p.minX <= q.maxX && q.minX <= p.maxX && p.minY <= q.maxY && q.minY <= p.maxY;
};

export function doorFrame(doc: MapDocument, shapeId: string): string[] | null {
  if (findShape(doc, shapeId)?.shape.name !== "Door") return null;
  const doors = doc.layers.flatMap((layer) =>
    layer.shapes.filter((shape) => shape.name === "Door"),
  );
  const frame = new Set([shapeId]);
  for (let grown = true; grown;) {
    const size = frame.size;
    const members = doors.filter((door) => frame.has(door.id));
    doors
      .filter((door) => members.some((member) => touches(member, door)))
      .forEach((door) => frame.add(door.id));
    grown = frame.size > size;
  }
  return [...frame];
}

const scalePoint = (point: Point, pivot: Point, scale: number): Point => ({
  x: pivot.x + (point.x - pivot.x) * scale,
  y: pivot.y + (point.y - pivot.y) * scale,
});

export const ungroupShapes = (doc: MapDocument, ids: string[]): MapDocument =>
  ids.reduce((next, id) => updateShape(next, id, ({ group: _group, ...shape }) => shape), doc);

export function expandToGroups(doc: MapDocument, ids: string[]): string[] {
  const groups = new Set(ids.flatMap((id) => findShape(doc, id)?.shape.group ?? []));
  const members = doc.layers.flatMap((layer) =>
    layer.shapes.filter((shape) => shape.group && groups.has(shape.group)),
  );
  return [...new Set([...ids, ...members.map((shape) => shape.id)])];
}

export function bandIdsOf(doc: MapDocument, shapes: Shape[]): string[] {
  const groups = new Set(shapes.flatMap((shape) => shape.group ?? []));
  return doc.layers.flatMap((layer) =>
    layer.shapes
      .filter((shape) => shape.role === "contour" && shape.group && groups.has(shape.group))
      .map((shape) => shape.id),
  );
}

export function addTopography(doc: MapDocument, ids: string[], levels: number): MapDocument {
  const all = doc.layers.flatMap((layer) => layer.shapes);
  const chosen = new Set(expandToGroups(doc, ids));
  const lands = all.filter((shape) => chosen.has(shape.id) && shape.closed && !shape.role);
  const objects = Map.groupBy(lands, (shape) => shape.group ?? shape.id);
  let next = doc;
  for (const members of objects.values()) {
    const group = members[0]!.group ?? newId();
    const terrain = members[0]!.terrain && { ...members[0]!.terrain, topography: levels };
    const bands = bandsFor(members, levels).map((band) => ({
      ...band,
      group,
      ...(terrain && { terrain }),
    }));
    const memberIds = new Set(members.map((shape) => shape.id));
    const top = next.layers.findLast((layer) => layer.shapes.some((s) => memberIds.has(s.id)))!;
    next = {
      ...next,
      layers: next.layers.map((layer) => {
        const kept = layer.shapes
          .filter((shape) => !(shape.group === group && shape.role === "contour"))
          .map((shape) =>
            memberIds.has(shape.id) ? { ...shape, group, ...(terrain && { terrain }) } : shape,
          );
        if (layer.id !== top.id) return { ...layer, shapes: kept };
        const last = kept.findLastIndex((shape) => memberIds.has(shape.id));
        return {
          ...layer,
          shapes: [...kept.slice(0, last + 1), ...bands, ...kept.slice(last + 1)],
        };
      }),
    };
  }
  return next;
}

export function moveAnchorPart(
  shape: Shape,
  index: number,
  part: AnchorPart,
  x: number,
  y: number,
): Shape {
  const anchors = shape.anchors.map((anchor, i) => {
    if (i !== index) return anchor;
    if (part === "anchor") return { ...anchor, x, y };
    const offsetX = x - anchor.x;
    const offsetY = y - anchor.y;
    const wasSymmetric =
      anchor.inX === -anchor.outX &&
      anchor.inY === -anchor.outY &&
      (anchor.outX !== 0 || anchor.outY !== 0);
    if (part === "out") {
      return wasSymmetric
        ? { ...anchor, outX: offsetX, outY: offsetY, inX: -offsetX, inY: -offsetY }
        : { ...anchor, outX: offsetX, outY: offsetY };
    }
    return wasSymmetric
      ? { ...anchor, inX: offsetX, inY: offsetY, outX: -offsetX, outY: -offsetY }
      : { ...anchor, inX: offsetX, inY: offsetY };
  });
  return { ...shape, anchors };
}

export const moveAnchors = (shape: Shape, indices: number[], dx: number, dy: number): Shape => ({
  ...shape,
  anchors: shape.anchors.map((anchor, i) =>
    indices.includes(i) ? { ...anchor, x: anchor.x + dx, y: anchor.y + dy } : anchor,
  ),
});

const SPLIT_SAMPLES = 64;

type Pair = readonly [number, number];
const lerp = ([ax, ay]: Pair, [bx, by]: Pair, t: number): Pair => [
  ax + (bx - ax) * t,
  ay + (by - ay) * t,
];

function splitSegment(from: Anchor, to: Anchor, t: number) {
  const p0: Pair = [from.x, from.y];
  const p1: Pair = [from.x + from.outX, from.y + from.outY];
  const p2: Pair = [to.x + to.inX, to.y + to.inY];
  const p3: Pair = [to.x, to.y];
  const q0 = lerp(p0, p1, t);
  const q1 = lerp(p1, p2, t);
  const q2 = lerp(p2, p3, t);
  const r0 = lerp(q0, q1, t);
  const r1 = lerp(q1, q2, t);
  const [x, y] = lerp(r0, r1, t);
  return {
    from: { ...from, outX: q0[0] - p0[0], outY: q0[1] - p0[1] },
    middle: { x, y, inX: r0[0] - x, inY: r0[1] - y, outX: r1[0] - x, outY: r1[1] - y },
    to: { ...to, inX: q2[0] - p3[0], inY: q2[1] - p3[1] },
  };
}

function nearestOnSegment(from: Anchor, to: Anchor, point: Point) {
  let best = { t: 0, distance: Infinity };
  for (let step = 0; step <= SPLIT_SAMPLES; step++) {
    const t = step / SPLIT_SAMPLES;
    const { middle } = splitSegment(from, to, t);
    const distance = Math.hypot(middle.x - point.x, middle.y - point.y);
    if (distance < best.distance) best = { t, distance };
  }
  return best;
}

export function insertAnchor(
  shape: Shape,
  point: Point,
  tolerance: number,
): { shape: Shape; index: number } | null {
  const { anchors } = shape;
  const segmentCount = shape.closed ? anchors.length : anchors.length - 1;
  let best: { segment: number; t: number; distance: number } | null = null;
  for (let segment = 0; segment < segmentCount; segment++) {
    const hit = nearestOnSegment(
      anchors[segment]!,
      anchors[(segment + 1) % anchors.length]!,
      point,
    );
    if (hit.distance <= tolerance && (!best || hit.distance < best.distance))
      best = { segment, ...hit };
  }
  if (!best || best.t === 0 || best.t === 1) return null;
  const toIndex = (best.segment + 1) % anchors.length;
  const split = splitSegment(anchors[best.segment]!, anchors[toIndex]!, best.t);
  const next = anchors.slice();
  next[best.segment] = split.from;
  next[toIndex] = split.to;
  next.splice(best.segment + 1, 0, split.middle);
  return { shape: { ...shape, anchors: next }, index: best.segment + 1 };
}

export function deleteAnchors(shape: Shape, indices: number[]): Shape | null {
  const anchors = shape.anchors.filter((_, i) => !indices.includes(i));
  if (anchors.length < 2) return null;
  return { ...shape, anchors, closed: shape.closed && anchors.length >= 3 };
}

export function replaceShapes(doc: MapDocument, removeIds: string[], added: Shape[]): MapDocument {
  const gone = new Set(removeIds);
  const topmost = doc.layers.findLast((layer) => layer.shapes.some((shape) => gone.has(shape.id)));
  if (!topmost) return doc;
  const at = topmost.shapes.findLastIndex((shape) => gone.has(shape.id));
  const insertAt = topmost.shapes.slice(0, at).filter((shape) => !gone.has(shape.id)).length;
  const without = removeIds.reduce(removeShape, doc);
  return mapLayer(without, topmost.id, (layer) => ({
    ...layer,
    shapes: [...layer.shapes.slice(0, insertAt), ...added, ...layer.shapes.slice(insertAt)],
  }));
}

export function moveShapesToLayer(doc: MapDocument, ids: string[], layerId: string): MapDocument {
  const moving = ids.flatMap((id) => findShape(doc, id)?.shape ?? []);
  const without = ids.reduce(removeShape, doc);
  return moving.reduce((next, shape) => addShape(next, layerId, shape), without);
}

export function renameShapes(doc: MapDocument, ids: string[], name: string): MapDocument {
  const trimmed = name.trim();
  return {
    ...doc,
    layers: doc.layers.map((layer) => ({
      ...layer,
      shapes: layer.shapes.map((shape) => {
        if (!ids.includes(shape.id)) return shape;
        const { name: _previous, ...rest } = shape;
        return trimmed ? { ...rest, name: trimmed } : rest;
      }),
    })),
  };
}

export const setLayerColor = (doc: MapDocument, layerId: string, color: string): MapDocument =>
  mapLayer(doc, layerId, (layer) => ({ ...layer, color }));

export const renameMap = (doc: MapDocument, name: string): MapDocument => ({ ...doc, name });

const freshLayerColor = (doc: MapDocument): string => {
  const used = new Set(doc.layers.map((layer, index) => layerColor(layer, index).toLowerCase()));
  return (
    LAYER_COLORS.find((color) => !used.has(color)) ??
    LAYER_COLORS[doc.layers.length % LAYER_COLORS.length]!
  );
};

export const addLayer = (doc: MapDocument, name: string): MapDocument => ({
  ...doc,
  layers: [
    ...doc.layers,
    {
      id: newId(),
      name,
      visible: true,
      locked: false,
      color: freshLayerColor(doc),
      shapes: [],
    },
  ],
});

export const renameLayer = (doc: MapDocument, layerId: string, name: string): MapDocument =>
  mapLayer(doc, layerId, (layer) => ({ ...layer, name }));

export const setLayerFlag = (
  doc: MapDocument,
  layerId: string,
  flag: "visible" | "locked",
  value: boolean,
): MapDocument => mapLayer(doc, layerId, (layer) => ({ ...layer, [flag]: value }));

export function reorderLayer(doc: MapDocument, layerId: string, toIndex: number): MapDocument {
  const from = doc.layers.findIndex((layer) => layer.id === layerId);
  if (from === -1 || doc.layers[from]!.locked) return doc;
  const layers = doc.layers.map((layer, index) => ({ ...layer, color: layerColor(layer, index) }));
  const [moved] = layers.splice(from, 1);
  layers.splice(Math.max(0, Math.min(layers.length, toIndex)), 0, moved!);
  return { ...doc, layers };
}

export function removeLayer(doc: MapDocument, layerId: string): MapDocument {
  if (!doc.layers.some((layer) => layer.id === layerId)) return doc;
  const layers = doc.layers.filter((layer) => layer.id !== layerId);
  return { ...doc, layers: layers.length > 0 ? layers : emptyDocument().layers };
}

function addFilledLayer(doc: MapDocument, name: string, content: Partial<Layer>): MapDocument {
  const added = addLayer(doc, name);
  const layer = added.layers.at(-1)!;
  return { ...added, layers: [...doc.layers, { ...layer, ...content }] };
}

export const FLOORS_LAYER = "Floors";
export const WALLS_LAYER = "Walls";
export const DETAILS_LAYER = "Doors & fixtures";

export function addInterior(doc: MapDocument, interior: Interior): MapDocument {
  const layers: [string, Partial<Layer>][] = [
    [FLOORS_LAYER, { shapes: interior.floors }],
    [WALLS_LAYER, { shapes: interior.walls }],
    [DETAILS_LAYER, { shapes: interior.details }],
  ];
  return layers.reduce((next, [name, content]) => addFilledLayer(next, name, content), doc);
}

export const replaceWithInterior = (doc: MapDocument, interior: Interior): MapDocument =>
  addInterior({ name: doc.name, layers: [] }, interior);

export function supportsMaterial(layer: Layer, shape: Shape, includeWalls = false) {
  return (
    !shape.locked &&
    (shape.fill !== null ||
      (includeWalls && layer.name === WALLS_LAYER && !!shape.stroke && shape.strokeWidth > 0))
  );
}

export function editMaterials(doc: MapDocument, ids: string[], change: Material | number | null) {
  const targets = new Set(ids);
  return {
    ...doc,
    layers: doc.layers.map((layer) => {
      if (layer.locked || !layer.visible) return layer;
      return {
        ...layer,
        shapes: layer.shapes.map((shape) => {
          if (!targets.has(shape.id) || !supportsMaterial(layer, shape, true)) return shape;
          if (typeof change === "number")
            return shape.material
              ? { ...shape, material: { ...shape.material, size: change } }
              : shape;
          return { ...shape, material: change ?? undefined };
        }),
      };
    }),
  };
}

export function paintShapes(doc: MapDocument, ids: string[], drawn: PaintStroke) {
  const targets = new Set(ids);
  const stroke = thinStroke(drawn);
  let changed = false;
  const layers = doc.layers.map((layer) => {
    if (!layer.visible || layer.locked) return layer;
    const shapes = layer.shapes.map((shape) => {
      if (
        !targets.has(shape.id) ||
        shape.locked ||
        shape.fill === null ||
        !crossesBounds(stroke, shapeBounds(shape))
      )
        return shape;
      changed = true;
      return { ...shape, paint: [...(shape.paint ?? []), stroke] };
    });
    return { ...layer, shapes };
  });
  return changed ? { ...doc, layers } : doc;
}

export function toggleInteriorLink(doc: MapDocument, a: string, b: string): MapDocument {
  if (a === b || !findShape(doc, a) || !findShape(doc, b)) return doc;
  const links = doc.interiorLinks ?? [];
  const remaining = links.filter((pair) => !pair.includes(a) || !pair.includes(b));
  if (remaining.length === links.length) remaining.push([a, b]);
  return { ...doc, interiorLinks: remaining };
}

export function destinations(doc: MapDocument, id: string): string[] {
  return (doc.interiorLinks ?? [])
    .flatMap(([a, b]) => (a === id ? [b] : b === id ? [a] : []))
    .filter((target) => findShape(doc, target));
}

export function interiorEndpoint(doc: MapDocument, ids: string[]): string | null {
  const first = ids[0] && findShape(doc, ids[0])?.shape;
  if (!first) return null;
  if (!first.group) return ids.length === 1 ? first.id : null;
  if (ids.some((id) => findShape(doc, id)?.shape.group !== first.group)) return null;
  for (const layer of doc.layers) {
    const member = layer.shapes.find((shape) => shape.group === first.group);
    if (member) return member.id;
  }
  return null;
}
export function bakeInterior(doc: MapDocument, ids: string[]): MapDocument {
  const selected = new Set(ids);
  if (
    selected.size < 2 ||
    ids.some((id) => {
      const found = findShape(doc, id);
      return !found || found.layer.locked || found.shape.locked;
    })
  )
    return doc;
  const group = newId();
  const layers = doc.layers.map((layer) => ({
    ...layer,
    shapes: layer.shapes.map((shape) => (selected.has(shape.id) ? { ...shape, group } : shape)),
  }));
  const baked = { ...doc, layers };
  if (!doc.interiorLinks?.length) return baked;
  const endpoint = interiorEndpoint(baked, ids)!;
  const targets = new Set<string>();
  const interiorLinks = doc.interiorLinks.filter(([a, b]) => {
    if (!selected.has(a) && !selected.has(b)) return true;
    if (!selected.has(a)) targets.add(a);
    if (!selected.has(b)) targets.add(b);
    return false;
  });
  for (const target of targets) interiorLinks.push([endpoint, target]);
  return { ...baked, interiorLinks };
}
export function connectionLines(doc: MapDocument): { from: Point; to: Point }[] {
  const center = (id: string) => {
    if (!findShape(doc, id)?.layer.visible) return null;
    return selectionCenter(
      doc,
      expandToGroups(doc, [id]).filter((member) => findShape(doc, member)?.layer.visible),
    );
  };
  return (doc.interiorLinks ?? []).flatMap(([a, b]) => {
    const from = center(a);
    const to = center(b);
    return from && to ? [{ from, to }] : [];
  });
}
