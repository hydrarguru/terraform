import { describe, expect, test } from "bun:test";
import {
  MAX_ZOOM,
  centerOn,
  MIN_ZOOM,
  panBy,
  screenToWorld,
  viewBounds,
  worldToScreen,
  zoomAt,
} from "./viewCamera";

const camera = { x: 100, y: -50, zoom: 2 };

describe("viewCamera", () => {
  test("screenToWorld and worldToScreen are inverses", () => {
    const world = screenToWorld(camera, 30, 70);
    const screen = worldToScreen(camera, world.x, world.y);
    expect(screen.x).toBeCloseTo(30);
    expect(screen.y).toBeCloseTo(70);
  });

  test("zoomAt keeps the world point under the cursor fixed", () => {
    const before = screenToWorld(camera, 200, 120);
    const zoomed = zoomAt(camera, 200, 120, 3);
    const after = screenToWorld(zoomed, 200, 120);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
    expect(zoomed.zoom).toBeCloseTo(6);
  });

  test("zoomAt clamps to the zoom limits", () => {
    expect(zoomAt(camera, 0, 0, 1e9).zoom).toBe(MAX_ZOOM);
    expect(zoomAt(camera, 0, 0, 1e-9).zoom).toBe(MIN_ZOOM);
  });

  test("viewBounds far from the origin is finite with the expected width", () => {
    const bounds = viewBounds({ x: 1e7, y: -1e7, zoom: 0.5 }, { width: 800, height: 600 });
    expect(bounds.maxX - bounds.minX).toBeCloseTo(1600, 3);
    expect(Number.isFinite(bounds.minY)).toBe(true);
  });

  test("panBy moves by pixels divided by zoom", () => {
    expect(panBy(camera, 20, -10)).toEqual({ x: 90, y: -45, zoom: 2 });
  });
});

describe("centerOn", () => {
  test("puts the world point in the middle of the viewport", () => {
    const centred = centerOn(camera, { width: 800, height: 600 }, { x: 10, y: 20 });
    expect(screenToWorld(centred, 400, 300)).toEqual({ x: 10, y: 20 });
    expect(centred.zoom).toBe(camera.zoom);
  });
});
