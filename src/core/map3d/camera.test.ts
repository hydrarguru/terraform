import { expect, test } from "bun:test";
import { CAMERA_DISTANCE_SCALE, cameraFitDistance } from "./camera";

test("starts the map camera closer than the full fit distance", () => {
  const fullDistance = 10 / Math.sin((38 * Math.PI) / 360);

  expect(cameraFitDistance(10, 38, 1)).toBeCloseTo(fullDistance * CAMERA_DISTANCE_SCALE);
  expect(cameraFitDistance(10, 38, 1)).toBeLessThan(fullDistance);
});
