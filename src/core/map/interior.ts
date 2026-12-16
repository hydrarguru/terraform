import { type Marker, type Shape, corner, newId } from "./vector";

export const INTERIOR_KINDS = ["tavern", "house", "shop", "keep", "city block"] as const;
export type InteriorKind = (typeof INTERIOR_KINDS)[number];

export const INTERIOR_SIZES = ["small", "medium", "large"] as const;
export type InteriorSize = (typeof INTERIOR_SIZES)[number];

export type Room = { x: number; y: number; w: number; h: number };
export type Opening = { x: number; y: number; horizontal: boolean };
export type FixtureType = "bar" | "hearth" | "stairs";
export type Fixture = { type: FixtureType; x: number; y: number };
export type Layout = {
  width: number;
  height: number;
  rooms: Room[];
  doors: Opening[];
  fixtures: Fixture[];
};

type Spec = { width: number; height: number; minSide: number; maxArea: number };

const SPECS: Record<InteriorKind, Spec> = {
  tavern: { width: 16, height: 12, minSide: 3, maxArea: 36 },
  house: { width: 10, height: 8, minSide: 3, maxArea: 36 },
  shop: { width: 10, height: 8, minSide: 3, maxArea: 36 },
  keep: { width: 24, height: 24, minSide: 3, maxArea: 64 },
  "city block": { width: 32, height: 32, minSide: 5, maxArea: 80 },
};

const SCALES: Record<InteriorSize, number> = { small: 1, medium: 1.5, large: 2 };

type Rng = () => number;

function mulberry32(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const randomInt = (rng: Rng, min: number, max: number) => min + Math.floor(rng() * (max - min + 1));

type Footprint = { width: number; height: number };

function cutDirection(room: Room, spec: Spec, footprint: Footprint): boolean | null {
  const top = room.y === 0;
  const bottom = room.y + room.h === footprint.height;
  const left = room.x === 0;
  const right = room.x + room.w === footprint.width;
  // Only cuts that leave both halves on the outer wall, so every room can have an outside door.
  const canCutVertically = room.w >= spec.minSide * 2 && (top || bottom || (left && right));
  const canCutHorizontally = room.h >= spec.minSide * 2 && (left || right || (top && bottom));
  if (canCutVertically && (room.w >= room.h || !canCutHorizontally)) return true;
  return canCutHorizontally ? false : null;
}

function subdivide(room: Room, spec: Spec, rng: Rng, connect: boolean, layout: Layout): void {
  const vertical = cutDirection(room, spec, layout);
  if (room.w * room.h <= spec.maxArea || vertical === null) {
    layout.rooms.push(room);
    return;
  }
  const length = vertical ? room.w : room.h;
  const cut = randomInt(rng, spec.minSide, length - spec.minSide);
  const [first, second]: [Room, Room] = vertical
    ? [
        { ...room, w: cut },
        { ...room, x: room.x + cut, w: room.w - cut },
      ]
    : [
        { ...room, h: cut },
        { ...room, y: room.y + cut, h: room.h - cut },
      ];
  // A door on every dividing wall keeps all rooms connected by induction.
  if (connect)
    layout.doors.push(
      vertical
        ? { x: second.x, y: room.y + randomInt(rng, 0, room.h - 1), horizontal: false }
        : { x: room.x + randomInt(rng, 0, room.w - 1), y: second.y, horizontal: true },
    );
  subdivide(first, spec, rng, connect, layout);
  subdivide(second, spec, rng, connect, layout);
}

function outerDoor(room: Room, layout: Layout, rng: Rng): Opening {
  const alongX = () => room.x + randomInt(rng, 0, room.w - 1);
  const alongY = () => room.y + randomInt(rng, 0, room.h - 1);
  const candidates = [
    room.y === 0 && (() => ({ x: alongX(), y: 0, horizontal: true })),
    room.y + room.h === layout.height &&
      (() => ({ x: alongX(), y: layout.height, horizontal: true })),
    room.x === 0 && (() => ({ x: 0, y: alongY(), horizontal: false })),
    room.x + room.w === layout.width &&
      (() => ({ x: layout.width, y: alongY(), horizontal: false })),
  ].filter((candidate) => candidate !== false);
  return candidates[randomInt(rng, 0, candidates.length - 1)]!();
}

const FIXTURES: Record<InteriorKind, FixtureType[]> = {
  tavern: ["bar", "hearth"],
  house: ["hearth"],
  shop: ["bar"],
  keep: ["stairs"],
  "city block": [],
};

function placeFixture(type: FixtureType, largest: Room, corner: Room): Fixture {
  if (type === "stairs") return { type, x: corner.x, y: corner.y };
  if (type === "bar") return { type, x: largest.x, y: largest.y };
  return { type, x: largest.x + largest.w - 1, y: largest.y + largest.h - 1 };
}

export function layoutInterior(params: {
  kind: InteriorKind;
  size: InteriorSize;
  seed: number;
}): Layout {
  const spec = SPECS[params.kind];
  const scale = SCALES[params.size];
  const rng = mulberry32(params.seed);
  const layout: Layout = {
    width: Math.round(spec.width * scale),
    height: Math.round(spec.height * scale),
    rooms: [],
    doors: [],
    fixtures: [],
  };
  const isBlock = params.kind === "city block";
  subdivide({ x: 0, y: 0, w: layout.width, h: layout.height }, spec, rng, !isBlock, layout);
  if (isBlock) {
    layout.doors = layout.rooms.map((lot) => outerDoor(lot, layout, rng));
    return layout;
  }
  const largest = layout.rooms.reduce((best, room) =>
    room.w * room.h > best.w * best.h ? room : best,
  );
  layout.doors.push(outerDoor(largest, layout, rng));
  layout.fixtures = FIXTURES[params.kind].map((type) =>
    placeFixture(type, largest, layout.rooms[0]!),
  );
  return layout;
}

export const TILE_SIZE = 8;

export type Interior = { floors: Shape[]; walls: Shape[]; markers: Marker[] };

const FLOOR_FILL = "#d8c7a4";
const LOT_FILL = "#b9b2a4";
const WALL_STROKE = "#3b2f26";
const WALL_WIDTH = 2;

export function generateInterior(params: {
  kind: InteriorKind;
  size: InteriorSize;
  seed: number;
  origin: { x: number; y: number };
}): Interior {
  const layout = layoutInterior(params);
  const left = params.origin.x - (layout.width * TILE_SIZE) / 2;
  const top = params.origin.y - (layout.height * TILE_SIZE) / 2;
  const at = (x: number, y: number) => ({ x: left + x * TILE_SIZE, y: top + y * TILE_SIZE });
  const group = newId();
  const outline = (room: Room) =>
    [
      at(room.x, room.y),
      at(room.x + room.w, room.y),
      at(room.x + room.w, room.y + room.h),
      at(room.x, room.y + room.h),
    ].map((point) => corner(point.x, point.y));
  const roomShape = (room: Room, style: Pick<Shape, "fill" | "stroke" | "strokeWidth">): Shape => ({
    id: newId(),
    anchors: outline(room),
    closed: true,
    group,
    ...style,
  });
  const floorFill = params.kind === "city block" ? LOT_FILL : FLOOR_FILL;
  const doorMarkers = layout.doors.map((door) => ({
    id: newId(),
    type: "door" as const,
    ...(door.horizontal ? at(door.x + 0.5, door.y) : at(door.x, door.y + 0.5)),
  }));
  const fixtureMarkers = layout.fixtures.map((fixture) => ({
    id: newId(),
    type: fixture.type,
    ...at(fixture.x + 0.5, fixture.y + 0.5),
  }));
  return {
    floors: layout.rooms.map((room) =>
      roomShape(room, { fill: floorFill, stroke: null, strokeWidth: 0 }),
    ),
    walls: layout.rooms.map((room) =>
      roomShape(room, { fill: null, stroke: WALL_STROKE, strokeWidth: WALL_WIDTH }),
    ),
    markers: [...doorMarkers, ...fixtureMarkers],
  };
}
