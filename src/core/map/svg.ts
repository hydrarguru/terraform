import {
  type Anchor,
  type Layer,
  type Material,
  type PaintStroke,
  MAX_MATERIAL_TILE_LENGTH,
  INTERIOR_PARTS,
  type InteriorPart,
  type Marker,
  type MapDocument,
  type Shape,
  type TerrainSpec,
  corner,
  emptyDocument,
  newId,
} from "./vector";
import { PRESETS } from "./terrain";
import { isLineKind } from "./lines";
import { isMarkerType } from "./markerTypes";

const DEFAULT_STROKE_WIDTH = 1;
const TOKEN = /[MLCZ]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g;
const FOREIGN_CHARACTER = /[^MLCZ0-9eE+\-.,\s]/;
const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"' };

const round = (value: number) => Math.round(value * 1000) / 1000 || 0;

const escapeText = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const unescapeText = (text: string) =>
  text.replace(/&(?:amp|lt|gt|quot);/g, (entity) => ENTITIES[entity]!);

function segment(from: Anchor, to: Anchor): string {
  const values = [from.x + from.outX, from.y + from.outY, to.x + to.inX, to.y + to.inY, to.x, to.y];
  return `C ${values.map(round).join(" ")}`;
}

function contourData(anchors: Anchor[], closed: boolean): string {
  const first = anchors[0]!;
  const parts = [`M ${round(first.x)} ${round(first.y)}`];
  for (let i = 1; i < anchors.length; i++) parts.push(segment(anchors[i - 1]!, anchors[i]!));
  if (closed) parts.push(segment(anchors[anchors.length - 1]!, first), "Z");
  return parts.join(" ");
}

export const pathData = (shape: Shape): string =>
  [
    contourData(shape.anchors, shape.closed),
    ...(shape.holes ?? []).map((hole) => contourData(hole, true)),
  ].join(" ");

function serializeShape(shape: Shape, materialId?: string): string {
  const color = shape.fill ?? "none";
  const wallMaterial =
    materialId && shape.fill === null ? ` data-wall-material="${materialId}"` : "";
  const fill = materialId && shape.fill !== null ? `url(#${materialId}) ${color}` : color;
  const stroke = shape.stroke ?? "none";
  const line = !shape.closed && !shape.role && shape.line ? ` data-line="${shape.line}"` : "";
  const role = shape.role ? ` data-role="${shape.role}"` : "";
  const part = shape.part ? ` data-part="${shape.part}"` : "";
  const pose = shape.modelPose;
  const modelPose = pose
    ? ` data-model-pose="${pose.elevation} ${pose.height} ${pose.tilt} ${pose.roll}"`
    : "";
  const group = shape.group ? ` data-group="${escapeText(shape.group)}"` : "";
  const terrain = shape.terrain
    ? ` data-terrain="${escapeText(JSON.stringify(shape.terrain))}"`
    : "";
  const locked = shape.locked ? ' data-locked="true"' : "";
  const name = shape.name ? ` data-name="${escapeText(shape.name)}"` : "";
  return `<path data-id="${escapeText(shape.id)}"${name}${group}${modelPose}${part}${role}${line}${terrain}${locked}${wallMaterial} d="${pathData(shape)}" fill="${escapeText(fill)}" stroke="${escapeText(stroke)}" stroke-width="${round(shape.strokeWidth)}"${shape.holes?.length ? ' fill-rule="evenodd"' : ""}/>`;
}

function serializeMarker(marker: Marker): string {
  const type = marker.type ? ` data-type="${marker.type}"` : "";
  const entry = marker.entry ? ` data-entry="${escapeText(marker.entry)}"` : "";
  const label = marker.label ? ` data-label="${escapeText(marker.label)}"` : "";
  const color = marker.color ? ` data-color="${escapeText(marker.color)}"` : "";
  return `<circle data-id="${escapeText(marker.id)}" data-x="${round(marker.x)}" data-y="${round(marker.y)}"${type}${color}${entry}${label} r="4"/>`;
}

function serializeLayer(
  layer: Layer,
  materialId: (material: Material) => string,
  definitions: string[],
): string {
  const attributes = `data-layer-id="${escapeText(layer.id)}" data-name="${escapeText(layer.name)}" data-visible="${layer.visible}" data-locked="${layer.locked}"${layer.color ? ` data-color="${escapeText(layer.color)}"` : ""}`;
  return `<g ${attributes}>${layer.shapes
    .filter((s) => s.anchors.length >= 2)
    .map((shape) => {
      const base = serializeShape(shape, shape.material && materialId(shape.material));
      if (!shape.paint?.length || shape.fill === null) return base;
      const id = "paint-" + definitions.length;
      definitions.push(
        `<clipPath id="${id}"><path clip-rule="evenodd" d="${pathData(shape)}"/></clipPath>`,
      );
      return (
        base +
        shape.paint
          .map(({ points, width, opacity, source }) => {
            const color =
              typeof source === "string" ? escapeText(source) : `url(#${materialId(source)})`;
            const coords = points.map(({ x, y }) => `${round(x)},${round(y)}`).join(" ");
            return `<polyline data-owner="${escapeText(shape.id)}" clip-path="url(#${id})" points="${points.length === 1 ? coords + " " + coords : coords}" fill="none" stroke="${color}" stroke-width="${width}" stroke-opacity="${opacity}" stroke-linecap="round" stroke-linejoin="round"/>`;
          })
          .join("")
      );
    })
    .join("")}${(layer.markers ?? []).map(serializeMarker).join("")}</g>`;
}

export function serializeSvg(doc: MapDocument): string {
  const ids = new Map<string, string>();
  const patterns: string[] = [];
  const layers = doc.layers.map((layer) =>
    serializeLayer(
      layer,
      ({ tile, size }) => {
        const key = `${size}:${tile}`;
        const existing = ids.get(key);
        if (existing) return existing;
        const id = `material-${ids.size}`;
        ids.set(key, id);
        patterns.push(
          `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${size}" height="${size}"><image href="${escapeText(tile)}" width="${size}" height="${size}"/></pattern>`,
        );
        return id;
      },
      patterns,
    ),
  );
  const definitions = patterns.length ? `<defs>${patterns.join("")}</defs>` : "";
  const links =
    doc.interiorLinks
      ?.map(([a, b]) => `<metadata data-from="${escapeText(a)}" data-to="${escapeText(b)}"/>`)
      .join("") ?? "";
  return `<svg xmlns="http://www.w3.org/2000/svg"${doc.name ? ` data-name="${escapeText(doc.name)}"` : ""}>${links}${definitions}${layers.join("\n")}</svg>`;
}

function readAttributes(text: string): Record<string, string> {
  const attributes: Record<string, string> = {};
  for (const [, name, value] of text.matchAll(/([\w:-]+)="([^"]*)"/g)) {
    attributes[name!] = unescapeText(value!);
  }
  return attributes;
}

function takeNumbers(tokens: string[], at: number, count: number): number[] | null {
  const values = tokens.slice(at, at + count).map(Number);
  const complete = values.length === count && values.every(Number.isFinite);
  return complete ? values : null;
}

function parseContour(data: string): { anchors: Anchor[]; closed: boolean } | null {
  if (FOREIGN_CHARACTER.test(data)) return null;
  const tokens = data.match(TOKEN) ?? [];
  const anchors: Anchor[] = [];
  let closed = false;
  let at = 0;
  while (at < tokens.length) {
    const command = tokens[at++]!;
    if (command === "Z") {
      closed = true;
      continue;
    }
    const arity = command === "C" ? 6 : command === "M" || command === "L" ? 2 : 0;
    const values = arity ? takeNumbers(tokens, at, arity) : null;
    if (!values || (command === "M" && anchors.length > 0)) return null;
    at += arity;
    if (command === "C") {
      const previous = anchors[anchors.length - 1];
      if (!previous) return null;
      const [c1x, c1y, c2x, c2y, x, y] = values as [number, number, number, number, number, number];
      previous.outX = round(c1x - previous.x);
      previous.outY = round(c1y - previous.y);
      anchors.push({ ...corner(x, y), inX: round(c2x - x), inY: round(c2y - y) });
    } else {
      anchors.push(corner(values[0]!, values[1]!));
    }
  }
  const first = anchors[0];
  const last = anchors[anchors.length - 1];
  if (closed && first && last && anchors.length > 2 && last.x === first.x && last.y === first.y) {
    first.inX = last.inX;
    first.inY = last.inY;
    anchors.pop();
  }
  return anchors.length >= 2 ? { anchors, closed } : null;
}

function parsePath(
  data: string,
): { anchors: Anchor[]; closed: boolean; holes?: Anchor[][] } | null {
  const [outerData, ...holeData] = data.split(/(?=M)/);
  const outer = parseContour(outerData ?? "");
  const holes = holeData.map(parseContour);
  if (!outer || holes.some((hole) => !hole?.closed)) return null;
  return holes.length > 0 ? { ...outer, holes: holes.map((hole) => hole!.anchors) } : outer;
}

function parseTerrain(text: string | undefined): TerrainSpec | undefined {
  if (!text) return undefined;
  try {
    const value = JSON.parse(text) as TerrainSpec;
    const valid =
      PRESETS.includes(value.preset) &&
      Number.isFinite(value.seed) &&
      Number.isFinite(value.size) &&
      Number.isFinite(value.origin?.x) &&
      Number.isFinite(value.origin?.y);
    if (!valid) return undefined;
    if (value.topography !== undefined && !Number.isFinite(value.topography)) {
      delete value.topography;
    }
    return value;
  } catch {
    return undefined;
  }
}

// Maps saved before interior parts were tagged kept them on these three layers.
const LEGACY_PARTS = new Map<string, InteriorPart>([
  ["Floors", "floor"],
  ["Walls", "wall"],
  ["Doors & fixtures", "detail"],
]);

function parseShape(
  attributes: Record<string, string>,
  materials: Map<string, Material>,
  legacyPart?: InteriorPart,
): Shape | null {
  const path = parsePath(attributes.d ?? "");
  if (!path) return null;
  const width = Number(attributes["stroke-width"]);
  const terrain = parseTerrain(attributes["data-terrain"]);
  const values = attributes["data-model-pose"]?.trim().split(/\s+/).map(Number);
  const modelPose =
    values?.length === 4 && values.every(Number.isFinite) && values[1]! > 0
      ? { elevation: values[0]!, height: values[1]!, tilt: values[2]!, roll: values[3]! }
      : undefined;
  const group = attributes["data-group"] || undefined;
  const part = attributes["data-part"]
    ? INTERIOR_PARTS.find((value) => value === attributes["data-part"])
    : legacyPart;
  const role = ["sea", "lake", "contour"].includes(attributes["data-role"] ?? "")
    ? (attributes["data-role"] as Shape["role"])
    : undefined;
  const paint = (value: string | undefined) =>
    value === undefined || value === "none" ? null : value;
  const pattern = attributes.fill?.match(/^url\(#(material-\d+)\) (.*)$/);
  const materialId = pattern?.[1] ?? attributes["data-wall-material"];
  const material = materialId ? materials.get(materialId) : undefined;
  return {
    id: attributes["data-id"] || newId(),
    ...path,
    fill: paint(pattern ? pattern[2] : attributes.fill),
    ...(material && { material }),
    stroke: paint(attributes.stroke),
    strokeWidth: Number.isFinite(width) ? width : DEFAULT_STROKE_WIDTH,
    ...(attributes["data-name"] && { name: attributes["data-name"] }),
    ...(group && { group }),
    ...(modelPose && { modelPose }),
    ...(part && { part }),
    ...(role && { role }),
    ...(!path.closed &&
      !role &&
      isLineKind(attributes["data-line"]) && {
        line: attributes["data-line"],
      }),
    ...(terrain && { terrain }),
    ...(attributes["data-locked"] === "true" && { locked: true }),
  };
}

function parseMarker(attributes: Record<string, string>): Marker | null {
  const x = Number(attributes["data-x"]);
  const y = Number(attributes["data-y"]);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return {
    id: attributes["data-id"] || newId(),
    x,
    y,
    ...(isMarkerType(attributes["data-type"]) && { type: attributes["data-type"] }),
    ...(/^#[0-9a-f]{6}$/i.test(attributes["data-color"] ?? "") && {
      color: attributes["data-color"],
    }),
    ...(attributes["data-entry"] && { entry: attributes["data-entry"] }),
    ...(attributes["data-label"] && { label: attributes["data-label"] }),
  };
}

function parseStroke(
  attrs: Record<string, string>,
  materials: Map<string, Material>,
): PaintStroke | null {
  const color = attrs.stroke ?? "";
  const source = /^#[0-9a-f]{6}$/i.test(color)
    ? color
    : materials.get(color.match(/^url\(#(material-\d+)\)$/)?.[1] ?? "");
  const width = Number(attrs["stroke-width"]);
  const opacity = Number(attrs["stroke-opacity"]);
  if (!source || !(width > 0 && Number.isFinite(width)) || !(opacity > 0 && opacity <= 1))
    return null;
  const points: PaintStroke["points"] = [];
  for (const pair of (attrs.points ?? "").split(" ")) {
    const [x, y] = pair.split(",").map(Number);
    if (x === undefined || y === undefined || !Number.isFinite(x) || !Number.isFinite(y))
      return null;
    const last = points.at(-1);
    if (last?.x !== x || last.y !== y) points.push({ x, y });
  }
  return { source, width, opacity, points };
}

export function parseSvg(text: string): MapDocument {
  const materials = new Map<string, Material>();
  for (const [, pattern, image] of text.matchAll(
    /<pattern\b([^>]*)>\s*<image\b([^>]*)\/>\s*<\/pattern>/g,
  )) {
    const { id, width } = readAttributes(pattern!);
    const { href: tile } = readAttributes(image!);
    const size = Number(width);
    if (
      id &&
      tile &&
      tile.length <= MAX_MATERIAL_TILE_LENGTH &&
      /^data:image\/jpeg;base64,[a-z0-9+/]+={0,2}$/i.test(tile) &&
      size > 0 &&
      size <= 4096
    ) {
      materials.set(id, { size, tile });
    }
  }
  const layers: Layer[] = [];
  for (const [, openAttributes, body] of text.matchAll(/<g\b([^>]*)>([\s\S]*?)<\/g>/g)) {
    const attributes = readAttributes(openAttributes!);
    const legacyPart = LEGACY_PARTS.get(attributes["data-name"] ?? "");
    const shapes = [...body!.matchAll(/<path\b([^>]*?)\/?>/g)]
      .map(([, pathAttributes]) =>
        parseShape(readAttributes(pathAttributes!), materials, legacyPart),
      )
      .filter((shape): shape is Shape => shape !== null);
    const owners = new Map(shapes.map((shape) => [shape.id, shape]));
    for (const [, raw] of body!.matchAll(/<polyline\b([^>]*)\/>/g)) {
      const attrs = readAttributes(raw!);
      const owner = owners.get(attrs["data-owner"] ?? "");
      const stroke = parseStroke(attrs, materials);
      if (owner && stroke) (owner.paint ??= []).push(stroke);
    }
    const markers = [...body!.matchAll(/<circle\b([^>]*?)\/?>/g)]
      .map(([, circleAttributes]) => parseMarker(readAttributes(circleAttributes!)))
      .filter((marker): marker is Marker => marker !== null);
    layers.push({
      id: attributes["data-layer-id"] || newId(),
      name: attributes["data-name"] ?? "Layer",
      visible: attributes["data-visible"] !== "false",
      locked: attributes["data-locked"] === "true",
      ...(attributes["data-color"] && { color: attributes["data-color"] }),
      shapes,
      ...(markers.length > 0 && { markers }),
    });
  }
  const name = readAttributes(text.match(/<svg\b([^>]*)>/)?.[1] ?? "")["data-name"];
  const base = layers.length > 0 ? { layers } : emptyDocument();
  const interiorLinks: [string, string][] = [];
  const ids = new Set(layers.flatMap((layer) => layer.shapes.map((shape) => shape.id)));
  for (const match of text.matchAll(/<metadata\b([^>]*)>/g)) {
    const { "data-from": a, "data-to": b } = readAttributes(match[1]!);
    if (a && b && a !== b && ids.has(a) && ids.has(b)) interiorLinks.push([a, b]);
  }
  return { ...base, ...(name && { name }), ...(interiorLinks.length && { interiorLinks }) };
}
