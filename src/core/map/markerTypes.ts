export const MARKER_TYPES = [
  "place",
  "character",
  "faction",
  "event",
  "city",
  "castle",
  "port",
  "ruins",
  "village",
  "temple",
  "tavern",
  "dungeon",
  "battle",
  "mountain",
  "forest",
  "camp",
] as const;

export type MarkerType = (typeof MARKER_TYPES)[number];

export const DEFAULT_MARKER_TYPE: MarkerType = "place";

export const isMarkerType = (value: unknown): value is MarkerType =>
  MARKER_TYPES.includes(value as MarkerType);

export function nextMarkerType(type: MarkerType, step: 1 | -1): MarkerType {
  const count = MARKER_TYPES.length;
  return MARKER_TYPES[(MARKER_TYPES.indexOf(type) + step + count) % count]!;
}

export const INTERIOR_TYPES: readonly string[] = [
  "place",
  "city",
  "castle",
  "port",
  "ruins",
  "village",
  "temple",
  "tavern",
  "dungeon",
];

export const canHaveInterior = (type: string): boolean => INTERIOR_TYPES.includes(type);
