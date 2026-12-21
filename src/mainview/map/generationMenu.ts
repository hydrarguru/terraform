import type { Point } from "../../core/geometry/trace";

export function generationAction(
  origin: Point,
  terrain: (point: Point) => void,
  interior?: (point: Point) => void,
) {
  return {
    label: interior ? "Generate interior" : "Generate terrain",
    run: () => (interior ?? terrain)(origin),
  };
}
