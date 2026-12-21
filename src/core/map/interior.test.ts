import { describe, expect, test } from "bun:test";
import {
  INTERIOR_KINDS,
  INTERIOR_SIZES,
  type InteriorKind,
  type InteriorSize,
  type Layout,
  type Opening,
  type Room,
  FURNITURE_TYPES,
  TILE_SIZE,
  drawnPart,
  furnitureShapes,
  generateInterior,
  nextFurnitureType,
  layoutInterior,
} from "./interior";
import type { Shape } from "./vector";

const SEEDS = [0, 1, 7, 42, 2 ** 31];
const BUILDINGS = INTERIOR_KINDS.filter((kind) => kind !== "city block");

const plan = (kind: InteriorKind, size: InteriorSize, seed: number) =>
  layoutInterior({ kind, size, seed });

const everyPlan = (
  check: (layout: Layout, kind: InteriorKind) => void,
  kinds: readonly InteriorKind[] = INTERIOR_KINDS,
) => {
  for (const kind of kinds)
    for (const size of INTERIOR_SIZES)
      for (const seed of SEEDS) check(plan(kind, size, seed), kind);
};

const area = (room: Room) => room.w * room.h;

const overlaps = (a: Room, b: Room) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const roomAt = (layout: Layout, x: number, y: number): number =>
  layout.rooms.findIndex(
    (room) => x >= room.x && x < room.x + room.w && y >= room.y && y < room.y + room.h,
  );

const sides = (layout: Layout, door: Opening): [number, number] =>
  door.horizontal
    ? [roomAt(layout, door.x, door.y - 1), roomAt(layout, door.x, door.y)]
    : [roomAt(layout, door.x - 1, door.y), roomAt(layout, door.x, door.y)];

const onBoundary = (layout: Layout, door: Opening) =>
  door.horizontal
    ? door.y === 0 || door.y === layout.height
    : door.x === 0 || door.x === layout.width;

describe("layoutInterior", () => {
  test("same inputs give the same layout", () => {
    for (const seed of [0, 7, 2 ** 31])
      expect(plan("tavern", "medium", seed)).toEqual(plan("tavern", "medium", seed));
  });

  test("different seeds give different layouts", () => {
    expect(plan("tavern", "medium", 1)).not.toEqual(plan("tavern", "medium", 2));
  });

  test("rooms tile the footprint", () => {
    everyPlan((layout) => {
      expect(layout.rooms.length).toBeGreaterThan(0);
      expect(layout.rooms.reduce((sum, room) => sum + area(room), 0)).toBe(
        layout.width * layout.height,
      );
      layout.rooms.forEach((a, i) =>
        layout.rooms.slice(i + 1).forEach((b) => expect(overlaps(a, b)).toBe(false)),
      );
    });
  });

  test("rooms respect the minimum side", () => {
    everyPlan((layout, kind) => {
      const min = kind === "city block" ? 5 : 3;
      for (const room of layout.rooms) expect(Math.min(room.w, room.h)).toBeGreaterThanOrEqual(min);
    });
  });

  test("every room is reachable from the entrance", () => {
    everyPlan((layout) => {
      const entrance = layout.doors.find((door) => onBoundary(layout, door))!;
      const start = sides(layout, entrance).find((room) => room >= 0)!;
      const links = layout.doors.map((door) => sides(layout, door));
      const seen = new Set([start]);
      for (let grew = true; grew;) {
        grew = false;
        for (const [a, b] of links) {
          if (seen.has(a) !== seen.has(b) && a >= 0 && b >= 0) {
            seen.add(a);
            seen.add(b);
            grew = true;
          }
        }
      }
      expect(seen.size).toBe(layout.rooms.length);
    }, BUILDINGS);
  });

  test("a building has exactly one entrance on the footprint boundary", () => {
    everyPlan((layout) => {
      expect(layout.doors.filter((door) => onBoundary(layout, door))).toHaveLength(1);
      layout.doors.forEach((door) => {
        const [a, b] = sides(layout, door);
        expect(a >= 0 || b >= 0).toBe(true);
      });
    }, BUILDINGS);
  });

  test("every city block lot has one door facing the footprint edge", () => {
    everyPlan(
      (layout) => {
        expect(layout.doors).toHaveLength(layout.rooms.length);
        const lots = layout.doors.map((door) => {
          expect(onBoundary(layout, door)).toBe(true);
          return sides(layout, door).find((room) => room >= 0);
        });
        expect(new Set(lots).size).toBe(layout.rooms.length);
      },
      ["city block"],
    );
  });

  test("fixtures match the kind", () => {
    const types = (kind: InteriorKind) =>
      plan(kind, "medium", 3)
        .fixtures.map((fixture) => fixture.type)
        .sort();
    expect(types("tavern")).toEqual(["bar", "hearth"]);
    expect(types("keep")).toEqual(["stairs"]);
    expect(types("house")).toEqual(["hearth"]);
    expect(types("shop")).toEqual(["bar"]);
    expect(types("city block")).toEqual([]);
  });

  test("fixtures sit inside the footprint on distinct tiles", () => {
    everyPlan((layout) => {
      const tiles = layout.fixtures.map((fixture) => `${fixture.x},${fixture.y}`);
      expect(new Set(tiles).size).toBe(tiles.length);
      for (const { x, y } of layout.fixtures)
        expect(roomAt(layout, x, y)).toBeGreaterThanOrEqual(0);
    });
  });

  test("furniture sits inside a room on a free tile, clear of doors and fixtures", () => {
    everyPlan((layout) => {
      const blocked = new Set(layout.fixtures.map((fixture) => `${fixture.x},${fixture.y}`));
      for (const door of layout.doors)
        for (const [x, y] of door.horizontal
          ? [
              [door.x, door.y - 1],
              [door.x, door.y],
            ]
          : [
              [door.x - 1, door.y],
              [door.x, door.y],
            ])
          blocked.add(`${x},${y}`);
      const seen = new Set<string>();
      for (const { x, y } of layout.furniture) {
        const key = `${x},${y}`;
        expect(roomAt(layout, x, y)).toBeGreaterThanOrEqual(0);
        expect(blocked.has(key)).toBe(false);
        expect(seen.has(key)).toBe(false);
        seen.add(key);
      }
    });
  });

  test("buildings are furnished and city blocks are not", () => {
    everyPlan((layout) => expect(layout.furniture.length).toBeGreaterThan(0), BUILDINGS);
    everyPlan((layout) => expect(layout.furniture).toEqual([]), ["city block"]);
  });

  test("every chair sits beside a table", () => {
    everyPlan((layout) => {
      for (const chair of layout.furniture.filter((item) => item.type === "chair"))
        expect(
          layout.furniture.some(
            (item) =>
              item.type === "table" && item.y === chair.y && Math.abs(item.x - chair.x) === 1,
          ),
        ).toBe(true);
    }, BUILDINGS);
  });

  test("larger sizes give a larger footprint", () => {
    for (const kind of INTERIOR_KINDS) {
      const [small, medium, large] = INTERIOR_SIZES.map((size) => {
        const { width, height } = plan(kind, size, 1);
        return width * height;
      });
      expect(small).toBeLessThan(medium!);
      expect(medium).toBeLessThan(large!);
    }
  });
});

describe("generateInterior", () => {
  const params = { kind: "tavern", size: "medium", seed: 9 } as const;
  const origin = { x: 1000, y: -500 };
  const layout = layoutInterior(params);
  const interior = generateInterior({ ...params, origin });
  const left = origin.x - (layout.width * TILE_SIZE) / 2;
  const top = origin.y - (layout.height * TILE_SIZE) / 2;

  const bounds = (shape: Shape) => {
    const xs = shape.anchors.map((anchor) => anchor.x);
    const ys = shape.anchors.map((anchor) => anchor.y);
    return { x: Math.min(...xs), y: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys) };
  };

  const roomBounds = (room: Room) => ({
    x: left + room.x * TILE_SIZE,
    y: top + room.y * TILE_SIZE,
    x2: left + (room.x + room.w) * TILE_SIZE,
    y2: top + (room.y + room.h) * TILE_SIZE,
  });

  test("floors are one closed shape per room, in world units centred on the origin", () => {
    expect(interior.floors).toHaveLength(layout.rooms.length);
    interior.floors.forEach((floor, i) => {
      expect(floor.closed).toBe(true);
      expect(floor.fill).not.toBeNull();
      expect(bounds(floor)).toEqual(roomBounds(layout.rooms[i]!));
    });
  });

  test("walls outline every room with a stroke and no fill", () => {
    expect(interior.walls).toHaveLength(layout.rooms.length);
    interior.walls.forEach((wall, i) => {
      expect(wall.closed).toBe(true);
      expect(wall.fill).toBeNull();
      expect(wall.stroke).not.toBeNull();
      expect(wall.strokeWidth).toBeGreaterThan(0);
      expect(bounds(wall)).toEqual(roomBounds(layout.rooms[i]!));
    });
  });

  const named = (name: string) => interior.details.filter((shape) => shape.name === name);
  const centre = (shape: Shape) => {
    const box = bounds(shape);
    return { x: (box.x + box.x2) / 2, y: (box.y + box.y2) / 2 };
  };

  test("there are no markers, only shapes", () => {
    expect(Object.keys(interior).sort()).toEqual(["details", "floors", "walls"]);
  });

  test("each door is a floor-coloured gap in the wall framed by two jambs", () => {
    const gaps = named("Door").filter((shape) => shape.closed);
    const jambs = named("Door").filter((shape) => !shape.closed);
    expect(gaps.map(centre)).toEqual(
      layout.doors.map((door) => ({
        x: left + (door.x + (door.horizontal ? 0.5 : 0)) * TILE_SIZE,
        y: top + (door.y + (door.horizontal ? 0 : 0.5)) * TILE_SIZE,
      })),
    );
    for (const gap of gaps) {
      expect(gap.fill).toBe(interior.floors[0]!.fill);
      expect(gap.stroke).toBeNull();
    }
    expect(jambs).toHaveLength(layout.doors.length * 2);
    for (const jamb of jambs) expect(jamb.stroke).not.toBeNull();
  });

  test("fixtures are drawn inside their tiles", () => {
    expect(layout.fixtures.map((fixture) => fixture.type).sort()).toEqual(["bar", "hearth"]);
    for (const fixture of layout.fixtures) {
      const shapes = named(fixture.type[0]!.toUpperCase() + fixture.type.slice(1));
      expect(shapes.length).toBeGreaterThan(0);
      const span = fixture.type === "bar" ? 2 : 1;
      for (const box of shapes.map(bounds)) {
        expect(box.x).toBeGreaterThanOrEqual(left + fixture.x * TILE_SIZE);
        expect(box.x2).toBeLessThanOrEqual(left + (fixture.x + span) * TILE_SIZE);
        expect(box.y).toBeGreaterThanOrEqual(top + fixture.y * TILE_SIZE);
        expect(box.y2).toBeLessThanOrEqual(top + (fixture.y + 1) * TILE_SIZE);
      }
    }
  });

  test("furniture is drawn as named details inside its tile", () => {
    expect(layout.furniture.length).toBeGreaterThan(0);
    for (const item of layout.furniture) {
      const name = item.type[0]!.toUpperCase() + item.type.slice(1);
      const inTile = named(name)
        .map(bounds)
        .filter(
          (box) => box.x >= left + item.x * TILE_SIZE && box.x2 <= left + (item.x + 1) * TILE_SIZE,
        )
        .filter(
          (box) => box.y >= top + item.y * TILE_SIZE && box.y2 <= top + (item.y + 1) * TILE_SIZE,
        );
      expect(inTile.length).toBeGreaterThan(0);
    }
  });

  test("a keep's stairs are drawn as a flight of steps", () => {
    const keep = generateInterior({ kind: "keep", size: "small", seed: 2, origin });
    const stairs = keep.details.filter((shape) => shape.name === "Stairs");
    expect(stairs.filter((shape) => shape.closed)).toHaveLength(1);
    expect(stairs.filter((shape) => !shape.closed).length).toBeGreaterThan(1);
  });

  test("the plan shares one group and each furniture piece has its own", () => {
    const furniture = new Set(["Table", "Chair", "Bed", "Chest", "Shelf", "Barrel"]);
    const parts = interior.details.filter((shape) => !furniture.has(shape.name ?? ""));
    const planGroups = new Set(
      [...interior.floors, ...interior.walls, ...parts].map((s) => s.group),
    );
    expect(planGroups.size).toBe(1);
    const pieces = interior.details.filter((shape) => furniture.has(shape.name ?? ""));
    expect(pieces.length).toBeGreaterThan(0);
    expect(pieces.every((shape) => shape.group !== [...planGroups][0])).toBe(true);
  });

  test("city blocks use a different floor colour", () => {
    const block = generateInterior({ kind: "city block", size: "small", seed: 1, origin });
    expect(block.floors[0]!.fill).not.toBe(interior.floors[0]!.fill);
  });
});

describe("interior options", () => {
  const base = { kind: "house", size: "large", seed: 3 } as const;
  const doorKey = (door: Opening) => `${door.x},${door.y},${door.horizontal}`;
  const outer = (layout: Layout) => layout.doors.filter((door) => onBoundary(layout, door));

  test("defaults leave the layout unchanged and add no windows", () => {
    expect(layoutInterior({ ...base, exits: 1, extraDoors: 0, windows: 0, roomSize: 1 })).toEqual(
      layoutInterior(base),
    );
    expect(layoutInterior(base).windows).toEqual([]);
  });

  test("larger rooms mean fewer rooms", () => {
    const small = layoutInterior({ ...base, roomSize: 0.5 }).rooms.length;
    const big = layoutInterior({ ...base, roomSize: 2 }).rooms.length;
    expect(big).toBeLessThan(small);
  });

  test("exits sets the number of outside doors, capped by the room count", () => {
    for (const seed of SEEDS) {
      const layout = layoutInterior({ ...base, seed, exits: 3 });
      expect(outer(layout).length).toBe(Math.min(3, layout.rooms.length));
    }
  });

  test("extra doors add connections between neighbouring rooms without duplicates", () => {
    const none = layoutInterior(base);
    const more = layoutInterior({ ...base, extraDoors: 1 });
    expect(more.doors.length).toBeGreaterThan(none.doors.length);
    expect(new Set(more.doors.map(doorKey)).size).toBe(more.doors.length);
    for (const door of more.doors.filter((candidate) => !onBoundary(more, candidate))) {
      const [a, b] = sides(more, door);
      expect(a).toBeGreaterThanOrEqual(0);
      expect(b).toBeGreaterThanOrEqual(0);
      expect(a).not.toBe(b);
    }
  });

  test("windows sit on the outer wall, never on a door, and scale with density", () => {
    const few = layoutInterior({ ...base, windows: 0.2 });
    const many = layoutInterior({ ...base, windows: 1 });
    expect(many.windows.length).toBeGreaterThan(few.windows.length);
    const doors = new Set(many.doors.map(doorKey));
    for (const window of many.windows) {
      expect(onBoundary(many, window)).toBe(true);
      expect(doors.has(doorKey(window))).toBe(false);
    }
  });

  test("windows are drawn as named details", () => {
    const interior = generateInterior({ ...base, windows: 1, origin: { x: 0, y: 0 } });
    expect(interior.details.filter((shape) => shape.name === "Window").length).toBe(
      layoutInterior({ ...base, windows: 1 }).windows.length,
    );
  });

  test("rooms asks for a room count and tiles the footprint with it", () => {
    for (const kind of INTERIOR_KINDS)
      for (const seed of SEEDS) {
        const layout = layoutInterior({ kind, size: "large", seed, rooms: 4 });
        expect(layout.rooms).toHaveLength(4);
        expect(layout.rooms.reduce((sum, room) => sum + area(room), 0)).toBe(
          layout.width * layout.height,
        );
        layout.rooms.forEach((room, i) =>
          layout.rooms.slice(i + 1).forEach((other) => expect(overlaps(room, other)).toBe(false)),
        );
      }
  });

  test("rooms is a cap when the footprint cannot be split that far", () => {
    const layout = layoutInterior({ kind: "house", size: "small", seed: 1, rooms: 16 });
    expect(layout.rooms.length).toBeGreaterThan(1);
    expect(layout.rooms.length).toBeLessThan(16);
  });

  test("rooms ignores room size, and the plan stays connected", () => {
    const a = layoutInterior({ ...base, rooms: 5, roomSize: 0.5 });
    expect(a).toEqual(layoutInterior({ ...base, rooms: 5, roomSize: 2 }));
    const inner = a.doors.filter((door) => !onBoundary(a, door));
    expect(inner).toHaveLength(a.rooms.length - 1);
  });
});

describe("placing furniture", () => {
  const topLeft = { x: 100, y: -40 };

  test("every type draws named shapes inside its tile", () => {
    for (const type of FURNITURE_TYPES) {
      const shapes = furnitureShapes(type, topLeft);
      expect(shapes.length).toBeGreaterThan(0);
      for (const shape of shapes) {
        expect(shape.name).toBe(type[0]!.toUpperCase() + type.slice(1));
        for (const { x, y } of shape.anchors) {
          expect(x).toBeGreaterThanOrEqual(topLeft.x);
          expect(x).toBeLessThanOrEqual(topLeft.x + TILE_SIZE);
          expect(y).toBeGreaterThanOrEqual(topLeft.y);
          expect(y).toBeLessThanOrEqual(topLeft.y + TILE_SIZE);
        }
      }
    }
  });

  test("the shapes of one piece share a group of their own", () => {
    const [bed, other] = [furnitureShapes("bed", topLeft), furnitureShapes("bed", topLeft)];
    expect(new Set(bed.map((shape) => shape.group)).size).toBe(1);
    expect(bed[0]!.group).not.toBe(other[0]!.group);
  });

  test("cycling wraps in both directions", () => {
    expect(nextFurnitureType(FURNITURE_TYPES.at(-1)!, 1)).toBe(FURNITURE_TYPES[0]);
    expect(nextFurnitureType(FURNITURE_TYPES[0], -1)).toBe(FURNITURE_TYPES.at(-1));
  });
});

test("drawn interior shapes default to walls when unfilled and details when filled", () => {
  const drawn = (closed: boolean, fill: string | null) => ({ closed, fill });
  expect(drawnPart(drawn(false, null))).toBe("wall");
  expect(drawnPart(drawn(true, null))).toBe("wall");
  expect(drawnPart(drawn(true, "#aa8855"))).toBe("detail");
});
