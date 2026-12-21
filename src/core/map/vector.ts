import type { LineKind } from "./lines";
import type { MarkerType } from "./markerTypes";
import type { Preset, TerrainStyle } from "./terrain";

export type Anchor = {
  x: number;
  y: number;
  inX: number;
  inY: number;
  outX: number;
  outY: number;
};

export type TerrainSpec = {
  preset: Preset;
  seed: number;
  size: number;
  origin: { x: number; y: number };
} & Partial<TerrainStyle> & { topography?: number };

export const MAX_MATERIAL_TILE_LENGTH = 262144;

export type Material = { tile: string; size: number };

export type PaintStroke = {
  source: Material | string;
  width: number;
  opacity: number;
  points: { x: number; y: number }[];
};

export const INTERIOR_PARTS = ["floor", "wall", "detail"] as const;
export type InteriorPart = (typeof INTERIOR_PARTS)[number];

export type Shape = {
  part?: InteriorPart;
  modelPose?: { elevation: number; height: number; tilt: number; roll: number };
  id: string;
  anchors: Anchor[];
  holes?: Anchor[][];
  closed: boolean;
  fill: string | null;
  material?: Material;
  paint?: PaintStroke[];
  stroke: string | null;
  strokeWidth: number;
  line?: LineKind;
  group?: string;
  name?: string;
  role?: "sea" | "lake" | "contour";
  locked?: boolean;
  terrain?: TerrainSpec;
};

export const LAYER_COLORS = ["#e4572e", "#17bebb", "#a05cd6", "#f2a900", "#e0407b", "#7cb518"];

export type Marker = {
  id: string;
  x: number;
  y: number;
  type?: MarkerType;
  color?: string;
  entry?: string;
  label?: string;
};

export type Layer = {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  color?: string;
  shapes: Shape[];
  markers?: Marker[];
};

export type MapDocument = { interiorLinks?: [string, string][]; name?: string; layers: Layer[] };

export const corner = (x: number, y: number): Anchor => ({
  x,
  y,
  inX: 0,
  inY: 0,
  outX: 0,
  outY: 0,
});

export const newId = (): string => crypto.randomUUID();

export const emptyDocument = (): MapDocument => ({
  layers: [{ id: newId(), name: "Layer 1", visible: true, locked: false, shapes: [] }],
});

export const layerColor = (layer: Layer, index: number): string =>
  layer.color ?? LAYER_COLORS[index % LAYER_COLORS.length]!;
