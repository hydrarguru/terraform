import { DEFAULT_FURNITURE_TYPE, type FurnitureType } from "../../core/map/interior";
import { DEFAULT_MARKER_TYPE, type MarkerType } from "../../core/map/markerTypes";
import { markerIconPaths } from "./markerIcons";
import type { Tool } from "./Toolbar.svelte";

type Icon = {
  paper?: string;
  solid?: string;
  lines?: string;
  cuts?: string;
  hotspot: [number, number];
};

type CursorTool = Tool | "stretch" | "text";

const ARROW = '<path d="M4 2v16l3.7-3.6 2.4 5.8 2.8-1.2-2.4-5.6h5.2z"/>';

function handIcon(grip: number): Icon {
  const blend = (open: number, closed: number) => open + (closed - open) * grip;
  const index = blend(6, 10.5);
  const middle = blend(4, 9.5);
  const ring = blend(6, 10);
  const little = blend(8, 11);
  const crease = blend(11, 12);
  const thumbBase = `${blend(2.41, 4.6)} ${blend(16.06, 17.2)}`;
  const thumbTip = `${blend(5.24, 6)} ${blend(13.24, 13.6)}`;
  const knuckle = "a2 2 0 0 1 4 0";
  return {
    paper: `<path d="M6 14V${index}${knuckle}V${middle}${knuckle}V${ring}${knuckle}V${little}${knuckle}V14a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34L${thumbBase}A2 2 0 0 1 ${thumbTip}z"/>`,
    lines: `<path d="M10 ${crease}V${index}M14 ${crease}V${ring}M18 ${crease}V${little}"/>`,
    hotspot: [12, 12],
  };
}

const ICONS: Record<Exclude<CursorTool, "marker" | "furniture" | "path">, Icon> = {
  paint: {
    lines: '<path d="M12 3v5m0 8v5M3 12h5m8 0h5"/>',
    solid: '<circle cx="12" cy="12" r="1"/>',
    hotspot: [12, 12],
  },
  stretch: {
    lines: '<path d="M7 12h10M12 6v12"/>',
    solid: '<path d="M2 12l5-4v8zM22 12l-5-4v8z"/>',
    hotspot: [12, 12],
  },
  text: {
    lines: '<path d="M8 3c2 0 4 .5 4 2 0-1.5 2-2 4-2M12 5v14M8 21c2 0 4-.5 4-2 0 1.5 2 2 4 2"/>',
    hotspot: [12, 12],
  },
  select: { solid: ARROW, hotspot: [4, 2] },
  direct: { paper: ARROW, hotspot: [4, 2] },
  pen: {
    solid:
      '<path d="m18 13-.654-4.736a4 4 0 0 0-2.756-3.266L3 2 2 3l2.998 11.59a4 4 0 0 0 3.266 2.756L13 18z"/><path d="m19.5 13.5 2 2-6 6-2-2z"/>',
    cuts: '<path d="m3.5 3.5 6 6"/><circle cx="11" cy="11" r="1.5"/>',
    hotspot: [2, 2],
  },
  shape: {
    lines: '<path d="M12 4v16M4 12h16"/>',
    hotspot: [12, 12],
  },
  hand: handIcon(0),
  rotate: {
    lines: '<path d="M19 12A7 7 0 1 1 12 5"/>',
    solid: '<path d="M12 1v8l5-4z"/>',
    hotspot: [12, 12],
  },
  scale: {
    lines: '<path d="M7 17 17 7"/>',
    solid: '<path d="M20 4v7l-7-7zM4 20v-7l7 7z"/>',
    hotspot: [12, 12],
  },
};

const FURNITURE_LINES: Record<FurnitureType, string> = {
  table: '<rect x="2" y="5" width="20" height="14" rx="2"/>',
  chair:
    '<path d="M19 9V6a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v3"/><path d="M3 16a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v1.5a.5.5 0 0 1-.5.5h-9a.5.5 0 0 1-.5-.5V11a2 2 0 0 0-4 0z"/><path d="M5 18v2M19 18v2"/>',
  bed: '<path d="M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8"/><path d="M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4"/><path d="M12 4v6M2 18h20"/>',
  chest:
    '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><polyline points="3.29 7 12 12 20.71 7"/><path d="m7.5 4.27 9 5.15"/>',
  shelf: '<path d="m16 6 4 14M12 6v14M8 8v12M4 4v16"/>',
  barrel: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5"/>',
};

const furnitureIcon = (type: FurnitureType): Icon => ({
  lines: FURNITURE_LINES[type],
  hotspot: [12, 12],
});

const INK = "#000";
const PAPER = "#fff";
const SHADOW_MARGIN = 4;

const markerIcon = (type: MarkerType): Icon => ({
  lines: markerIconPaths(type)
    .map((d) => `<path d="${d}"/>`)
    .join(""),
  hotspot: [12, 12],
});

function render(
  { paper = "", solid = "", lines = "", cuts = "", hotspot: [x, y] }: Icon,
  color: string,
  filled: boolean,
): string {
  const [ink, rim] = filled ? [color, PAPER] : [INK, color];
  const layer = (stroke: string, width: number, content: string, attributes = "") =>
    `<g fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${attributes}>${content}</g>`;
  const silhouette = paper + solid + lines;
  const markup = [
    layer(INK, 4, silhouette, ' opacity=".35" filter="url(#blur)" transform="translate(0 1)"'),
    layer(rim, 4, silhouette),
    layer(ink, 1.5, `<g fill="${PAPER}">${paper}</g><g fill="${ink}">${solid}</g>${lines}`),
    layer(rim, 1, cuts),
  ].join("");
  const size = 24 + SHADOW_MARGIN * 2;
  const bounds = `width="${size}" height="${size}"`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" ${bounds} viewBox="${-SHADOW_MARGIN} ${-SHADOW_MARGIN} ${size} ${size}"><filter id="blur" filterUnits="userSpaceOnUse" x="${-SHADOW_MARGIN}" y="${-SHADOW_MARGIN}" ${bounds}><feGaussianBlur stdDeviation="1"/></filter>${markup}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${x + SHADOW_MARGIN} ${y + SHADOW_MARGIN}, auto`;
}

export function cursorStyle(
  tool: CursorTool,
  color: string,
  filled = false,
  markerType: MarkerType = DEFAULT_MARKER_TYPE,
  furnitureType: FurnitureType = DEFAULT_FURNITURE_TYPE,
): string {
  const icon =
    tool === "marker"
      ? markerIcon(markerType)
      : tool === "furniture"
        ? furnitureIcon(furnitureType)
        : ICONS[tool === "path" ? "shape" : tool];
  return render(icon, color, filled);
}

export const handCursor = (grip: number, color: string, filled: boolean): string =>
  render(handIcon(grip), color, filled);

export const cursorProperties = (color: string, filled: boolean): Record<string, string> => ({
  "--cursor-select": cursorStyle("select", color, filled),
  "--cursor-text": cursorStyle("text", color, filled),
  "--cursor-resize": cursorStyle("stretch", color, filled),
  "--cursor-crosshair": cursorStyle("shape", color, filled),
});
