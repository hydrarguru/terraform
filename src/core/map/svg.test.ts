import { describe, expect, test } from "bun:test";
import { parseSvg, serializeSvg } from "./svg";
import { type Anchor, type MapDocument, type Shape, corner, emptyDocument } from "./vector";

const smooth = (x: number, y: number, dx: number, dy: number): Anchor => ({
  x,
  y,
  inX: -dx,
  inY: -dy,
  outX: dx,
  outY: dy,
});

const shape = (
  id: string,
  anchors: Anchor[],
  closed: boolean,
  extra: Partial<Shape> = {},
): Shape => ({
  id,
  anchors,
  closed,
  fill: "#6a9a55",
  stroke: "#2d4a28",
  strokeWidth: 2,
  ...extra,
});

const sample = (): MapDocument => ({
  layers: [
    {
      id: "a",
      name: "Land",
      visible: true,
      locked: false,
      shapes: [
        shape(
          "s1",
          [smooth(0, 0, 5.456, 1.25), smooth(10.123, 4, 2, -3), smooth(3, 9, -1, 2)],
          true,
        ),
        shape("s2", [corner(1, 1), corner(5, 5.5)], false, { fill: null }),
      ],
    },
    { id: "b", name: "Hidden", visible: false, locked: true, shapes: [] },
  ],
});

const wrap = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
const group = (paths: string) => wrap(`<g data-layer-id="a" data-name="L">${paths}</g>`);

describe("svg round trip", () => {
  test("round-trips layers, flags, shapes and styling", () => {
    expect(parseSvg(serializeSvg(sample()))).toEqual(sample());
  });

  test("persists the kind of an open stroke without changing its style", () => {
    const doc = sample();
    const road = { ...doc.layers[0]!.shapes[1]!, line: "road" as const };
    doc.layers[0]!.shapes[1] = road;
    const svg = serializeSvg(doc);
    expect(svg).toContain('data-line="road"');
    expect(parseSvg(svg).layers[0]!.shapes[1]).toEqual(road);
  });

  test("ignores unsupported line metadata on open strokes and line metadata on closed shapes", () => {
    const svg = serializeSvg(sample());
    const annotated = svg
      .replace('data-id="s1"', 'data-id="s1" data-line="road"')
      .replace('data-id="s2"', 'data-id="s2" data-line="railway"');
    expect(serializeSvg(parseSvg(annotated))).toBe(svg);
  });

  test("keeps SVG without line metadata byte-identical across a round trip", () => {
    const svg = serializeSvg(sample());
    expect(svg).not.toContain("data-line");
    expect(serializeSvg(parseSvg(svg))).toBe(svg);
  });

  test("closed shape writes the closing curve before Z and keeps its anchor count", () => {
    const text = serializeSvg(sample());
    expect(text).toMatch(/C[^MZ]*Z/);
    expect(parseSvg(text).layers[0]!.shapes[0]!.anchors.length).toBe(3);
  });

  test("escapes quotes and angle brackets in layer names", () => {
    const doc = emptyDocument();
    doc.layers[0]!.name = `a "b" <c> & d`;
    expect(parseSvg(serializeSvg(doc)).layers[0]!.name).toBe(`a "b" <c> & d`);
  });
});

describe("parseSvg robustness", () => {
  test("returns an empty document for empty, garbage and group-less input", () => {
    for (const text of ["", "garbage", wrap("")]) {
      const doc = parseSvg(text);
      expect(doc.layers.length).toBe(1);
      expect(doc.layers[0]!.shapes).toEqual([]);
    }
  });

  test("skips paths with unknown commands or fewer than 2 points and keeps the others", () => {
    const doc = parseSvg(
      group(
        `<path data-id="bad" d="M 0 0 Q 1 1 2 2"/><path data-id="one" d="M 0 0"/><path data-id="ok" d="M 0 0 L 4 4"/>`,
      ),
    );
    expect(doc.layers[0]!.shapes.map((s) => s.id)).toEqual(["ok"]);
  });

  test("skips coordinates that are not finite", () => {
    const doc = parseSvg(
      group(`<path data-id="x" d="M 0 0 L 1e999 4"/><path data-id="y" d="M 0 0 L 3 4"/>`),
    );
    expect(doc.layers[0]!.shapes.map((s) => s.id)).toEqual(["y"]);
  });

  test("skips a truncated path", () => {
    const doc = parseSvg(group(`<path data-id="t" d="M 0 0 C 1 1 2"/>`));
    expect(doc.layers[0]!.shapes).toEqual([]);
  });

  test("accepts L as corner segments", () => {
    const [only] = parseSvg(group(`<path data-id="l" d="M 0 0 L 4 0 L 4 4 Z"/>`)).layers[0]!.shapes;
    expect(only!.closed).toBe(true);
    expect(only!.anchors).toEqual([corner(0, 0), corner(4, 0), corner(4, 4)]);
  });
});

describe("terrain metadata", () => {
  test("survives a round trip and invalid metadata is dropped", () => {
    const terrain = {
      preset: "bay" as const,
      seed: 3,
      size: 64,
      origin: { x: 1.5, y: -2 },
    };
    const doc: MapDocument = {
      layers: [
        {
          id: "l",
          name: "L",
          visible: true,
          locked: false,
          shapes: [
            shape("a", [corner(0, 0), corner(5, 0), corner(5, 5)], true, {
              group: "g1",
              name: "Isle & Co",
              terrain,
            }),
          ],
        },
      ],
    };
    const svg = serializeSvg(doc);
    const parsed = parseSvg(svg).layers[0]!.shapes[0]!;
    expect(parsed.terrain).toEqual(terrain);
    expect(parsed.name).toBe("Isle & Co");
    expect(parsed.group).toBe("g1");
    const broken = svg.replace("&quot;bay&quot;", "&quot;nope&quot;");
    expect(parseSvg(broken).layers[0]!.shapes[0]!.terrain).toBeUndefined();
  });
});

describe("locked shapes", () => {
  test("survive a round trip", () => {
    const doc: MapDocument = {
      layers: [
        {
          id: "l",
          name: "L",
          visible: true,
          locked: false,
          shapes: [
            shape("a", [corner(0, 0), corner(5, 0)], false, { locked: true }),
            shape("b", [corner(0, 0), corner(5, 0)], false),
          ],
        },
      ],
    };
    const shapes = parseSvg(serializeSvg(doc)).layers[0]!.shapes;
    expect(shapes[0]!.locked).toBe(true);
    expect(shapes[1]!.locked).toBeUndefined();
  });
});

describe("map name", () => {
  test("survives a round trip", () => {
    expect(parseSvg(serializeSvg({ ...emptyDocument(), name: 'Aldermere & "co"' })).name).toBe(
      'Aldermere & "co"',
    );
    expect(parseSvg(serializeSvg(emptyDocument())).name).toBeUndefined();
  });
});

describe("roles and layer colours", () => {
  test("survive a round trip", () => {
    const doc: MapDocument = {
      layers: [
        {
          id: "l",
          name: "L",
          visible: true,
          locked: false,
          color: "#abcdef",
          shapes: [shape("a", [corner(0, 0), corner(5, 0), corner(5, 5)], true, { role: "sea" })],
        },
      ],
    };
    const parsed = parseSvg(serializeSvg(doc));
    expect(parsed.layers[0]!.color).toBe("#abcdef");
    expect(parsed.layers[0]!.shapes[0]!.role).toBe("sea");
  });
});

describe("interior parts", () => {
  const layer = (name: string, extra: Partial<Shape> = {}) => ({
    id: name,
    name,
    visible: true,
    locked: false,
    shapes: [shape(name, [corner(0, 0), corner(5, 0), corner(5, 5)], true, extra)],
  });

  test("survive a round trip", () => {
    const parsed = parseSvg(serializeSvg({ layers: [layer("Inn", { part: "wall" })] }));
    expect(parsed.layers[0]!.shapes[0]!.part).toBe("wall");
  });

  test("older maps get parts from their interior layer names", () => {
    const old = serializeSvg({
      layers: [layer("Floors"), layer("Walls"), layer("Doors & fixtures"), layer("Trees")],
    });
    expect(parseSvg(old).layers.map((l) => l.shapes[0]!.part)).toEqual([
      "floor",
      "wall",
      "detail",
      undefined,
    ]);
    expect(
      parseSvg(old.replace('data-id="Trees"', 'data-id="Trees" data-part="bogus"')).layers[3]!
        .shapes[0]!.part,
    ).toBeUndefined();
  });
});

describe("holes", () => {
  test("round-trip through the path data", () => {
    const outer = [corner(0, 0), corner(100, 0), corner(100, 100), corner(0, 100)];
    const hole = [corner(30, 30), corner(70, 30), corner(70, 70), corner(30, 70)];
    const doc: MapDocument = {
      layers: [
        {
          id: "l",
          name: "L",
          visible: true,
          locked: false,
          shapes: [shape("a", outer, true, { holes: [hole] })],
        },
      ],
    };
    const svg = serializeSvg(doc);
    expect(svg).toContain('fill-rule="evenodd"');
    expect(parseSvg(svg).layers[0]!.shapes[0]!.holes).toEqual([hole]);
  });
});

describe("markers", () => {
  const layerWith = (markers: string) => `<g data-layer-id="a" data-name="L">${markers}</g>`;

  test("round-trips linked and plain markers with special characters", () => {
    const doc = sample();
    doc.layers[0]!.markers = [
      { id: "m1", x: 10.5, y: -3, color: "#aa00ff", entry: "Alder & Moor", label: `A "B" <c>` },
      { id: "m2", x: 0, y: 0 },
    ];
    expect(parseSvg(serializeSvg(doc))).toEqual(doc);
  });

  test("a layer without markers parses without a markers key", () => {
    expect(parseSvg(serializeSvg(emptyDocument())).layers[0]!.markers).toBeUndefined();
  });

  test("drops markers with non-finite coordinates", () => {
    const text = wrap(
      layerWith(
        `<circle data-id="bad" data-x="abc" data-y="1"/><circle data-id="ok" data-x="1" data-y="2"/>`,
      ),
    );
    expect(parseSvg(text).layers[0]!.markers).toEqual([{ id: "ok", x: 1, y: 2 }]);
  });

  test("markers and shapes share a layer", () => {
    const doc = sample();
    doc.layers[0]!.markers = [{ id: "m1", x: 1, y: 2 }];
    const parsed = parseSvg(serializeSvg(doc));
    expect(parsed.layers[0]!.shapes.length).toBe(2);
    expect(parsed.layers[0]!.markers?.length).toBe(1);
  });

  test("round-trips marker types and ignores unknown ones", () => {
    const doc = sample();
    doc.layers[0]!.markers = [{ id: "m1", x: 1, y: 2, type: "castle" }];
    expect(parseSvg(serializeSvg(doc))).toEqual(doc);
    const text = wrap(layerWith(`<circle data-id="m" data-x="1" data-y="2" data-type="idea"/>`));
    expect(parseSvg(text).layers[0]!.markers).toEqual([{ id: "m", x: 1, y: 2 }]);
  });
});

describe("topography metadata", () => {
  const terrain = {
    preset: "island" as const,
    seed: 1,
    size: 64,
    origin: { x: 0, y: 0 },
    topography: 4,
  };
  const doc: MapDocument = {
    layers: [
      {
        id: "l",
        name: "L",
        visible: true,
        locked: false,
        shapes: [
          shape("a", [corner(0, 0), corner(5, 0), corner(5, 5)], true, {
            group: "g",
            role: "contour",
            terrain,
          }),
        ],
      },
    ],
  };

  test("the contour role and level count survive a round trip", () => {
    const parsed = parseSvg(serializeSvg(doc)).layers[0]!.shapes[0]!;
    expect(parsed.role).toBe("contour");
    expect(parsed.terrain).toEqual(terrain);
  });

  test("an invalid level count is dropped but the rest of the terrain stays", () => {
    const broken = serializeSvg(doc).replace(
      "&quot;topography&quot;:4",
      "&quot;topography&quot;:&quot;x&quot;",
    );
    const parsed = parseSvg(broken).layers[0]!.shapes[0]!;
    expect(parsed.terrain).toMatchObject({ preset: "island", seed: 1 });
    expect(parsed.terrain!.topography).toBeUndefined();
  });
});
