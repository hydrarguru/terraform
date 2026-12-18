export function adjustBrush(
  diameter: number,
  opacity: number,
  event: Pick<WheelEvent, "deltaX" | "deltaY" | "deltaMode" | "shiftKey">,
  height: number,
) {
  const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1;
  if (event.shiftKey) {
    const delta = (event.deltaY || event.deltaX) * units;
    return { diameter, opacity: Math.min(100, Math.max(1, opacity - delta / 10)) };
  }
  return {
    diameter: Math.min(512, Math.max(2, diameter * Math.exp(-event.deltaY * units * 0.003))),
    opacity,
  };
}
