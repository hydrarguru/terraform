import type { Clip } from "../../core/map/clipboard";

let held: Clip | null = null;

export const getClip = (): Clip | null => held;
export const setClip = (clip: Clip): void => {
  held = clip;
};
