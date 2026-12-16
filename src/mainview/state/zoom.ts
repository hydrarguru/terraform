export type ZoomStep = -1 | 0 | 1;

export const ZOOM_KEYS: Record<string, ZoomStep> = { "=": 1, "+": 1, "-": -1, "0": 0 };

export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 2;

const clamp = (value: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));

export const nextZoom = (current: number, step: ZoomStep): number =>
  step === 0 ? 1 : clamp(Math.round((current + step / 10) * 10) / 10);
