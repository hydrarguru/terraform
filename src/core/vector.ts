export type Anchor = {
  x: number;
  y: number;
  inX: number;
  inY: number;
  outX: number;
  outY: number;
};

export type Shape = {
  id: string;
  anchors: Anchor[];
  closed: boolean;
  fill: string | null;
  stroke: string | null;
  strokeWidth: number;
};

export type Layer = {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  shapes: Shape[];
};

export type MapDocument = { layers: Layer[] };

export const corner = (x: number, y: number): Anchor => ({
  x,
  y,
  inX: 0,
  inY: 0,
  outX: 0,
  outY: 0,
});

export const newId = (): string => crypto.randomUUID();

export const emptyDocument = (): MapDocument => ({
  layers: [{ id: newId(), name: "Layer 1", visible: true, locked: false, shapes: [] }],
});
