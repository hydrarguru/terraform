import { describe, expect, test } from "bun:test";
import {
  addMarker,
  findMarker,
  markersInShapes,
  moveMarker,
  shiftMarkers,
  pickMarker,
  removeMarker,
  updateMarker,
} from "./markers";
import { type MapDocument, corner } from "./vector";

const docWith = (): MapDocument => ({
  layers: [
    { id: "a", name: "A", visible: true, locked: false, shapes: [], markers: [] },
    { id: "b", name: "B", visible: true, locked: false, shapes: [] },
  ],
});

describe("marker operations", () => {
  test("addMarker puts the marker on the named layer and returns its id", () => {
    const { doc, id } = addMarker(docWith(), "b", 3, 4);
    expect(doc.layers[1]!.markers).toEqual([{ id, x: 3, y: 4 }]);
    expect(doc.layers[0]!.markers).toEqual([]);
  });

  test("addMarker stores the given type", () => {
    const { doc, id } = addMarker(docWith(), "a", 0, 0, "port");
    expect(findMarker(doc, id)!.marker.type).toBe("port");
  });

  test("updateMarker sets the type", () => {
    const { doc, id } = addMarker(docWith(), "a", 0, 0);
    expect(findMarker(updateMarker(doc, id, { type: "ruins" }), id)!.marker.type).toBe("ruins");
  });

  test("moveMarker changes only the targeted marker", () => {
    const first = addMarker(docWith(), "a", 1, 1);
    const second = addMarker(first.doc, "a", 2, 2);
    const moved = moveMarker(second.doc, first.id, 9, 8);
    expect(findMarker(moved, first.id)!.marker).toMatchObject({ x: 9, y: 8 });
    expect(findMarker(moved, second.id)!.marker).toMatchObject({ x: 2, y: 2 });
  });

  test("updateMarker sets and clears entry and label", () => {
    const { doc, id } = addMarker(docWith(), "a", 0, 0);
    const linked = updateMarker(doc, id, { entry: "Aldermere", label: "Capital" });
    expect(findMarker(linked, id)!.marker).toMatchObject({ entry: "Aldermere", label: "Capital" });
    const cleared = updateMarker(linked, id, { entry: undefined, label: "" });
    const marker = findMarker(cleared, id)!.marker;
    expect("entry" in marker).toBe(false);
    expect("label" in marker).toBe(false);
  });

  test("removeMarker deletes it", () => {
    const { doc, id } = addMarker(docWith(), "a", 0, 0);
    expect(findMarker(removeMarker(doc, id), id)).toBeNull();
  });

  test("findMarker returns the owning layer", () => {
    const { doc, id } = addMarker(docWith(), "b", 0, 0);
    expect(findMarker(doc, id)!.layer.id).toBe("b");
  });
});

describe("pickMarker", () => {
  const picked = (mutate: (doc: MapDocument) => void = () => {}) => {
    const { doc, id } = addMarker(docWith(), "a", 10, 10);
    mutate(doc);
    return { doc, id };
  };

  test("hits within the radius and misses outside", () => {
    const { doc, id } = picked();
    expect(pickMarker(doc, 13, 14, 5)).toBe(id);
    expect(pickMarker(doc, 13, 14, 4.9)).toBeNull();
  });

  test("ignores locked and hidden layers", () => {
    expect(pickMarker(picked((d) => (d.layers[0]!.locked = true)).doc, 10, 10, 5)).toBeNull();
    expect(pickMarker(picked((d) => (d.layers[0]!.visible = false)).doc, 10, 10, 5)).toBeNull();
  });

  test("prefers the later marker when two overlap", () => {
    const first = addMarker(docWith(), "a", 10, 10);
    const second = addMarker(first.doc, "a", 10, 10);
    expect(pickMarker(second.doc, 10, 10, 5)).toBe(second.id);
  });
});

describe("markers on shapes", () => {
  const square = {
    id: "s",
    anchors: [corner(0, 0), corner(10, 0), corner(10, 10), corner(0, 10)],
    closed: true,
    fill: "#fff",
    stroke: null,
    strokeWidth: 1,
  };
  const docOn = (): MapDocument => ({
    layers: [
      {
        id: "a",
        name: "A",
        visible: true,
        locked: false,
        shapes: [square],
        markers: [
          { id: "in", x: 5, y: 5 },
          { id: "out", x: 50, y: 50 },
        ],
      },
    ],
  });

  test("markersInShapes returns only markers lying on the given shapes", () => {
    expect(markersInShapes(docOn(), ["s"])).toEqual(["in"]);
    expect(markersInShapes(docOn(), [])).toEqual([]);
  });

  test("selecting a contour on its own leaves markers attached to the land", () => {
    const doc = docOn();
    doc.layers[0]!.shapes.push({ ...square, id: "band", role: "contour" });
    expect(markersInShapes(doc, ["band"])).toEqual([]);
    expect(markersInShapes(doc, ["s", "band"])).toEqual(["in"]);
  });

  test("moving the sea carries markers over open water but not markers on land", () => {
    const doc = docOn();
    const sea = { ...square, id: "sea", role: "sea" as const };
    const bigSea = {
      ...sea,
      anchors: [corner(-100, -100), corner(100, -100), corner(100, 100), corner(-100, 100)],
    };
    doc.layers[0]!.shapes = [bigSea, square];
    expect(markersInShapes(doc, ["sea"])).toEqual(["out"]);
    expect(markersInShapes(doc, ["sea", "s"])).toEqual(["in", "out"]);
  });

  test("shiftMarkers moves only the listed markers", () => {
    const moved = shiftMarkers(docOn(), ["in"], 2, 3);
    expect(findMarker(moved, "in")!.marker).toMatchObject({ x: 7, y: 8 });
    expect(findMarker(moved, "out")!.marker).toMatchObject({ x: 50, y: 50 });
  });
});
