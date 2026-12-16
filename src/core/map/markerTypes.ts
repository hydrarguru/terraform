export const ENTRY_MARKER_TYPES = [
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

export const INTERIOR_MARKER_TYPES = ["door", "stairs", "hearth", "bar"] as const;

export const MARKER_TYPES = [...ENTRY_MARKER_TYPES, ...INTERIOR_MARKER_TYPES] as const;

export type MarkerType = (typeof MARKER_TYPES)[number];

export const DEFAULT_MARKER_TYPE: MarkerType = "place";

export const isMarkerType = (value: unknown): value is MarkerType =>
  MARKER_TYPES.includes(value as MarkerType);

export function nextMarkerType(type: MarkerType, step: 1 | -1): MarkerType {
  const count = MARKER_TYPES.length;
  return MARKER_TYPES[(MARKER_TYPES.indexOf(type) + step + count) % count]!;
}
