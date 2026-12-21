import { expect, test } from "bun:test";
import { generationAction } from "./generationMenu";

test("the interior menu generates at the right-click location", () => {
  const points: unknown[] = [];
  const action = generationAction(
    { x: -42, y: 17 },
    () => points.push("terrain"),
    (point) => points.push(point),
  );
  expect(action.label).toBe("Generate interior");
  action.run();
  expect(points).toEqual([{ x: -42, y: 17 }]);
});

test("the world menu still generates terrain at the right-click location", () => {
  const points: unknown[] = [];
  const action = generationAction({ x: 1, y: 2 }, (point) => points.push(point));
  expect(action.label).toBe("Generate terrain");
  action.run();
  expect(points).toEqual([{ x: 1, y: 2 }]);
});
