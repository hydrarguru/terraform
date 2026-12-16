import { describe, expect, test } from "bun:test";
import {
  INTERIOR_KINDS,
  INTERIOR_SIZES,
  type InteriorKind,
  type InteriorSize,
  type Layout,
  type Opening,
  type Room,
  TILE_SIZE,
  generateInterior,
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

  test("a keep's stairs are drawn as a flight of steps", () => {
    const keep = generateInterior({ kind: "keep", size: "small", seed: 2, origin });
    const stairs = keep.details.filter((shape) => shape.name === "Stairs");
    expect(stairs.filter((shape) => shape.closed)).toHaveLength(1);
    expect(stairs.filter((shape) => !shape.closed).length).toBeGreaterThan(1);
  });

  test("all shapes share one group so the plan moves as a unit", () => {
    const shapes = [...interior.floors, ...interior.walls, ...interior.details];
    const groups = new Set(shapes.map((shape) => shape.group));
    expect(groups.size).toBe(1);
    expect([...groups][0]).toBeString();
  });

  test("city blocks use a different floor colour", () => {
    const block = generateInterior({ kind: "city block", size: "small", seed: 1, origin });
    expect(block.floors[0]!.fill).not.toBe(interior.floors[0]!.fill);
  });
});
