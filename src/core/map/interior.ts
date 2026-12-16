import { type Shape, corner, newId } from "./vector";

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
  windows: Opening[];
  fixtures: Fixture[];
};

export type InteriorOptions = {
  roomSize?: number;
  rooms?: number;
  exits?: number;
  extraDoors?: number;
  windows?: number;
};

export const INTERIOR_LIMITS = {
  roomSize: { min: 0.5, max: 2 },
  rooms: { min: 0, max: 16 },
  exits: { min: 1, max: 4 },
  extraDoors: { min: 0, max: 1 },
  windows: { min: 0, max: 1 },
} as const;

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

function cut(
  room: Room,
  vertical: boolean,
  spec: Spec,
  rng: Rng,
  connect: boolean,
  layout: Layout,
): [Room, Room] {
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
  return [first, second];
}

function subdivide(room: Room, spec: Spec, rng: Rng, connect: boolean, layout: Layout): void {
  const vertical = cutDirection(room, spec, layout);
  if (room.w * room.h <= spec.maxArea || vertical === null) {
    layout.rooms.push(room);
    return;
  }
  for (const half of cut(room, vertical, spec, rng, connect, layout))
    subdivide(half, spec, rng, connect, layout);
}

function subdivideToCount(
  whole: Room,
  count: number,
  spec: Spec,
  rng: Rng,
  connect: boolean,
  layout: Layout,
): void {
  let rooms = [whole];
  while (rooms.length < count) {
    const splittable = rooms.filter((room) => cutDirection(room, spec, layout) !== null);
    if (splittable.length === 0) break;
    const largest = splittable.reduce((best, room) =>
      room.w * room.h > best.w * best.h ? room : best,
    );
    const halves = cut(largest, cutDirection(largest, spec, layout)!, spec, rng, connect, layout);
    rooms = [...rooms.filter((room) => room !== largest), ...halves];
  }
  layout.rooms.push(...rooms);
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

const OPTION_SEED = 0x9e3779b9;

function sharedWalls(rooms: Room[]): Opening[] {
  const walls: Opening[] = [];
  for (const a of rooms)
    for (const b of rooms) {
      const [top, bottom] = [Math.max(a.y, b.y), Math.min(a.y + a.h, b.y + b.h)];
      const [left, right] = [Math.max(a.x, b.x), Math.min(a.x + a.w, b.x + b.w)];
      if (a.x + a.w === b.x)
        for (let y = top; y < bottom; y++) walls.push({ x: b.x, y, horizontal: false });
      if (a.y + a.h === b.y)
        for (let x = left; x < right; x++) walls.push({ x, y: b.y, horizontal: true });
    }
  return walls;
}

function perimeter({ width, height }: Footprint): Opening[] {
  const across = (length: number) => Array.from({ length }, (_, i) => i);
  return [
    ...across(width).flatMap((x) => [
      { x, y: 0, horizontal: true },
      { x, y: height, horizontal: true },
    ]),
    ...across(height).flatMap((y) => [
      { x: 0, y, horizontal: false },
      { x: width, y, horizontal: false },
    ]),
  ];
}

const openingKey = (opening: Opening) => `${opening.x},${opening.y},${opening.horizontal}`;

function shuffled<T>(items: T[], rng: Rng): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(rng, 0, i);
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}

function applyOptions(layout: Layout, options: InteriorOptions, isBlock: boolean, seed: number) {
  const rng = mulberry32(seed ^ OPTION_SEED);
  const taken = new Set(layout.doors.map(openingKey));
  if (!isBlock) {
    const others = layout.rooms
      .filter(
        (room) =>
          !layout.doors.some((door) => {
            const tile = insideTile(door, layout);
            return tile && contains(room, tile);
          }),
      )
      .sort((a, b) => b.w * b.h - a.w * a.h);
    for (const room of others.slice(0, Math.max(0, (options.exits ?? 1) - 1))) {
      const door = outerDoor(room, layout, rng);
      layout.doors.push(door);
      taken.add(openingKey(door));
    }
    const candidates = shuffled(
      sharedWalls(layout.rooms).filter((wall) => !taken.has(openingKey(wall))),
      rng,
    );
    const extra = Math.round((options.extraDoors ?? 0) * layout.rooms.length);
    layout.doors.push(...candidates.slice(0, extra));
  }
  const density = options.windows ?? 0;
  layout.windows = perimeter(layout).filter(
    (tile) =>
      !layout.doors.some((door) => openingKey(door) === openingKey(tile)) && rng() < density,
  );
}

function insideTile(opening: Opening, footprint: Footprint): { x: number; y: number } | null {
  const { x, y, horizontal } = opening;
  if (horizontal && (y === 0 || y === footprint.height)) return { x, y: y === 0 ? 0 : y - 1 };
  if (!horizontal && (x === 0 || x === footprint.width)) return { x: x === 0 ? 0 : x - 1, y };
  return null;
}

const contains = (room: Room, tile: { x: number; y: number }) =>
  tile.x >= room.x && tile.x < room.x + room.w && tile.y >= room.y && tile.y < room.y + room.h;

export function layoutInterior(
  params: {
    kind: InteriorKind;
    size: InteriorSize;
    seed: number;
  } & InteriorOptions,
): Layout {
  const spec = { ...SPECS[params.kind] };
  spec.maxArea = Math.round(spec.maxArea * (params.roomSize ?? 1));
  const scale = SCALES[params.size];
  const rng = mulberry32(params.seed);
  const layout: Layout = {
    width: Math.round(spec.width * scale),
    height: Math.round(spec.height * scale),
    rooms: [],
    doors: [],
    windows: [],
    fixtures: [],
  };
  const isBlock = params.kind === "city block";
  const whole = { x: 0, y: 0, w: layout.width, h: layout.height };
  if (params.rooms) subdivideToCount(whole, params.rooms, spec, rng, !isBlock, layout);
  else subdivide(whole, spec, rng, !isBlock, layout);
  if (isBlock) {
    layout.doors = layout.rooms.map((lot) => outerDoor(lot, layout, rng));
    applyOptions(layout, params, true, params.seed);
    return layout;
  }
  const largest = layout.rooms.reduce((best, room) =>
    room.w * room.h > best.w * best.h ? room : best,
  );
  layout.doors.push(outerDoor(largest, layout, rng));
  layout.fixtures = FIXTURES[params.kind].map((type) =>
    placeFixture(type, largest, layout.rooms[0]!),
  );
  applyOptions(layout, params, false, params.seed);
  return layout;
}

export const TILE_SIZE = 8;

export type Interior = { floors: Shape[]; walls: Shape[]; details: Shape[] };

const FLOOR_FILL = "#d8c7a4";
const LOT_FILL = "#b9b2a4";
const WALL_STROKE = "#3b2f26";
const WALL_WIDTH = 2;
const DETAIL_WIDTH = 1;
const BAR_FILL = "#8a5a3b";
const HEARTH_FILL = "#7a6f66";
const EMBER_FILL = "#d9622b";
const STAIRS_FILL = "#cbb994";
const DOOR_INSET = 0.15;
const STEPS = 4;
const WINDOW_FILL = "#a9c7d8";
const WINDOW_INSET = 0.25;

type Point = { x: number; y: number };
type Style = Pick<Shape, "fill" | "stroke" | "strokeWidth">;

const WALL: Style = { fill: null, stroke: WALL_STROKE, strokeWidth: WALL_WIDTH };
const LINE: Style = { fill: null, stroke: WALL_STROKE, strokeWidth: DETAIL_WIDTH };
const solid = (fill: string): Style => ({ fill, stroke: WALL_STROKE, strokeWidth: DETAIL_WIDTH });

export function generateInterior(
  params: {
    kind: InteriorKind;
    size: InteriorSize;
    seed: number;
    origin: { x: number; y: number };
  } & InteriorOptions,
): Interior {
  const layout = layoutInterior(params);
  const left = params.origin.x - (layout.width * TILE_SIZE) / 2;
  const top = params.origin.y - (layout.height * TILE_SIZE) / 2;
  const at = (x: number, y: number): Point => ({
    x: left + x * TILE_SIZE,
    y: top + y * TILE_SIZE,
  });
  const group = newId();
  const shape = (points: Point[], closed: boolean, style: Style, name?: string): Shape => ({
    id: newId(),
    anchors: points.map((point) => corner(point.x, point.y)),
    closed,
    group,
    ...(name && { name }),
    ...style,
  });
  const box = (a: Point, b: Point, style: Style, name?: string) =>
    shape([a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }], true, style, name);
  const roomBox = (room: Room, style: Style) =>
    box(at(room.x, room.y), at(room.x + room.w, room.y + room.h), style);
  const floor: Style = {
    fill: params.kind === "city block" ? LOT_FILL : FLOOR_FILL,
    stroke: null,
    strokeWidth: 0,
  };

  const wallPoint = (opening: Opening) => (along: number, across: number) => {
    // Swap axes so one drawing works for walls running along x or along y.
    const tile = opening.horizontal
      ? at(opening.x + along, opening.y)
      : at(opening.x, opening.y + along);
    return opening.horizontal
      ? { x: tile.x, y: tile.y + across }
      : { x: tile.x + across, y: tile.y };
  };

  const window = (opening: Opening): Shape[] => {
    const point = wallPoint(opening);
    return [
      box(
        point(WINDOW_INSET, -WALL_WIDTH),
        point(1 - WINDOW_INSET, WALL_WIDTH),
        solid(WINDOW_FILL),
        "Window",
      ),
    ];
  };

  const door = (opening: Opening): Shape[] => {
    const point = wallPoint(opening);
    const [start, end, half] = [DOOR_INSET, 1 - DOOR_INSET, WALL_WIDTH];
    const jamb = (along: number) =>
      shape([point(along, -half), point(along, half)], false, WALL, "Door");
    return [box(point(start, -half), point(end, half), floor, "Door"), jamb(start), jamb(end)];
  };

  const fixture = ({ type, x, y }: Fixture): Shape[] => {
    if (type === "bar") return [box(at(x, y + 0.55), at(x + 2, y + 0.95), solid(BAR_FILL), "Bar")];
    if (type === "hearth")
      return [
        box(at(x + 0.1, y + 0.1), at(x + 0.9, y + 0.9), solid(HEARTH_FILL), "Hearth"),
        box(at(x + 0.3, y + 0.3), at(x + 0.7, y + 0.7), solid(EMBER_FILL), "Hearth"),
      ];
    const steps = Array.from({ length: STEPS - 1 }, (_, i) => {
      const along = y + 0.1 + ((i + 1) * 0.8) / STEPS;
      return shape([at(x + 0.1, along), at(x + 0.9, along)], false, LINE, "Stairs");
    });
    return [
      box(at(x + 0.1, y + 0.1), at(x + 0.9, y + 0.9), solid(STAIRS_FILL), "Stairs"),
      ...steps,
    ];
  };

  return {
    floors: layout.rooms.map((room) => roomBox(room, floor)),
    walls: layout.rooms.map((room) => roomBox(room, WALL)),
    details: [
      ...layout.doors.flatMap(door),
      ...layout.windows.flatMap(window),
      ...layout.fixtures.flatMap(fixture),
    ],
  };
}
