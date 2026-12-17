import { type Anchor, corner } from "./vector";

export type PenState = { anchors: Anchor[] } | null;

const MIN_ANCHORS_TO_CLOSE = 3;

export function penPress(
  state: PenState,
  point: { x: number; y: number },
  closeRadius: number | null,
): { state: PenState; closed?: Anchor[] } {
  const anchors = state?.anchors ?? [];
  const first = anchors[0];
  if (
    closeRadius !== null &&
    first &&
    anchors.length >= MIN_ANCHORS_TO_CLOSE &&
    Math.hypot(point.x - first.x, point.y - first.y) <= closeRadius
  ) {
    return { state: null, closed: anchors };
  }
  return { state: { anchors: [...anchors, corner(point.x, point.y)] } };
}

export function penDrag(state: PenState, point: { x: number; y: number }): PenState {
  if (!state || state.anchors.length === 0) return state;
  const anchors = state.anchors.slice();
  const last = anchors[anchors.length - 1]!;
  const outX = point.x - last.x;
  const outY = point.y - last.y;
  anchors[anchors.length - 1] = { ...last, outX, outY, inX: -outX, inY: -outY };
  return { anchors };
}

export const penUndo = (state: PenState): PenState =>
  state && state.anchors.length > 1 ? { anchors: state.anchors.slice(0, -1) } : null;

export function penFinish(state: PenState): Anchor[] | null {
  if (!state) return null;
  const anchors = state.anchors.slice();
  const last = anchors[anchors.length - 1];
  const before = anchors[anchors.length - 2];
  if (last && before && last.x === before.x && last.y === before.y) anchors.pop();
  return anchors.length >= 2 ? anchors : null;
}
