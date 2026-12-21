import { test, expect } from "bun:test";
import { generateInterior } from "../../core/map/interior";
import { addInterior, destinations } from "../../core/map/ops";
import type { MapDocument } from "../../core/map/vector";
import { connectionAction, disconnectAction } from "./connectionMenu";

test("the second right-click connects floors once and resets the menu", () => {
  let doc: MapDocument = { layers: [] };
  let source: string | null = null;
  const floor = (x: number) => {
    const plan = generateInterior({ kind: "house", size: "small", seed: 1, origin: { x, y: 0 } });
    doc = addInterior(doc, plan);
    return plan.floors[0]!.id;
  };
  const a = floor(0),
    b = floor(800);
  const menu = (id: string) =>
    connectionAction(
      doc,
      source,
      id,
      (value) => (source = value),
      (next) => (doc = next),
    );
  expect(menu(a).label).toBe("Start connection");
  menu(a).run();
  expect(menu(a).disabled).toBe(true);
  expect(menu(b).label).toBe("Connect");
  expect(menu(b).disabled).toBe(false);
  menu(b).run();
  expect(destinations(doc, a)).toEqual([b]);
  expect(menu(b).label).toBe("Start connection");
  menu(b).run();
  expect(menu(a).disabled).toBe(true);
  menu(a).run();
  expect(destinations(doc, a)).toEqual([b]);
  source = "deleted";
  expect(menu(a).label).toBe("Start connection");
});

test("Disconnect lists multiple destinations, then removes the last link directly", () => {
  let doc: MapDocument = { layers: [] };
  const ids = [0, 800, 1600].map((x) => {
    const plan = generateInterior({ kind: "house", size: "small", seed: 1, origin: { x, y: 0 } });
    doc = addInterior(doc, plan);
    return plan.floors[0]!.id;
  });
  const a = ids[0]!,
    b = ids[1]!,
    c = ids[2]!;
  doc.interiorLinks = [
    [a, b],
    [c, a],
  ];
  const menu = () => disconnectAction(doc, a, (next) => (doc = next));
  const multiple = menu();
  expect(multiple?.children?.map((child) => child.label)).toEqual([
    expect.stringContaining("Layer 4"),
    expect.stringContaining("Layer 7"),
  ]);
  multiple?.children?.[1]!.run();
  expect(destinations(doc, a)).toEqual([b]);
  expect(destinations(doc, c)).toEqual([]);
  const single = menu();
  expect(single?.label).toBe("Disconnect");
  expect(single?.children).toBeUndefined();
  single?.run?.();
  expect(destinations(doc, b)).toEqual([]);
  expect(menu()).toBeNull();
});
