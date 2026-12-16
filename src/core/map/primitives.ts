import { type Anchor, corner } from "./vector";

export const PRIMITIVE_KINDS = ["circle", "triangle", "square"] as const;

export type PrimitiveKind = (typeof PRIMITIVE_KINDS)[number];

type Point = { x: number; y: number };

const CIRCLE_HANDLE = 0.5523;

export function nextPrimitiveKind(kind: PrimitiveKind, step: 1 | -1): PrimitiveKind {
  const count = PRIMITIVE_KINDS.length;
  return PRIMITIVE_KINDS[(PRIMITIVE_KINDS.indexOf(kind) + step + count) % count]!;
}

function smooth(x: number, y: number, outX: number, outY: number): Anchor {
  return { x, y, outX, outY, inX: -outX, inY: -outY };
}

export function primitiveAnchors(kind: PrimitiveKind, a: Point, b: Point): Anchor[] {
  const left = Math.min(a.x, b.x);
  const right = Math.max(a.x, b.x);
  const top = Math.min(a.y, b.y);
  const bottom = Math.max(a.y, b.y);
  const midX = (left + right) / 2;
  const midY = (top + bottom) / 2;
  if (kind === "square") {
    return [corner(left, top), corner(right, top), corner(right, bottom), corner(left, bottom)];
  }
  if (kind === "triangle") return [corner(midX, top), corner(right, bottom), corner(left, bottom)];
  const handleX = ((right - left) / 2) * CIRCLE_HANDLE;
  const handleY = ((bottom - top) / 2) * CIRCLE_HANDLE;
  return [
    smooth(midX, top, handleX, 0),
    smooth(right, midY, 0, handleY),
    smooth(midX, bottom, -handleX, 0),
    smooth(left, midY, 0, -handleY),
  ];
}
