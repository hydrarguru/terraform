import { DEFAULT_FURNITURE_TYPE, type FurnitureType } from "../../core/map/interior";
import { DEFAULT_MARKER_TYPE, type MarkerType } from "../../core/map/markerTypes";
import { markerIconPaths } from "./markerIcons";
import type { Tool } from "./Toolbar.svelte";

type Icon = {
  lines: string;
  fillable: string;
  filledExtra: string;
  solid?: boolean;
  hotspot: [number, number];
};

type CursorTool = Tool | "stretch";

export function panelCursor(
  mode: "custom" | "native",
  style: string | undefined,
): string | undefined {
  return mode === "custom" ? style : undefined;
}

export function settingsCursor(
  mode: "custom" | "native",
  fill: "outline" | "filled",
  color: string,
): string | undefined {
  if (mode === "native") return undefined;
  return panelCursor(mode, cursorStyle("select", color, fill === "filled"));
}

const ICONS: Record<Exclude<CursorTool, "marker" | "furniture" | "path">, Icon> = {
  paint: {
    lines: '<path d="M12 3v4m0 10v4M3 12h4m10 0h4"/>',
    fillable: '<circle cx="12" cy="12" r="2.5"/>',
    filledExtra: "",
    hotspot: [12, 12],
  },
  stretch: {
    lines: '<path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4M12 5v14"/>',
    fillable: "",
    filledExtra: '<path d="M7 8l-4 4 4 4zM17 8l4 4-4 4z"/>',
    hotspot: [12, 12],
  },
  select: {
    lines: "",
    fillable:
      '<path d="M13.97 15.76a3 3 0 0 1 1.8-1.8l5.71-2.08a1 1 0 0 0-.1-1.8l-17-7a1 1 0 0 0-1.3 1.3l7 17a1 1 0 0 0 1.86-.04z"/>',
    filledExtra: "",
    hotspot: [3, 3],
  },
  direct: {
    lines:
      '<path d="M5 3a2 2 0 0 0-2 2M19 3a2 2 0 0 1 2 2M5 21a2 2 0 0 1-2-2M9 3h1M9 21h2M14 3h1M3 9v1M21 9v2M3 14v1"/>',
    fillable:
      '<path d="M12.034 12.681a.498.498 0 0 1 .647-.647l9 3.5a.5.5 0 0 1-.033.943l-3.444 1.068a1 1 0 0 0-.66.66l-1.067 3.443a.5.5 0 0 1-.943.033z"/>',
    filledExtra: "",
    hotspot: [12, 12],
  },
  pen: {
    lines:
      '<path d="m18 13-.654-4.736a4 4 0 0 0-2.756-3.266l-9.163-2.9a2 2 0 0 0-2.017.493l-.82.819a2 2 0 0 0-.492 2.017l2.9 9.163a4 4 0 0 0 3.266 2.756L13 18"/><path d="m3 3 6.586 6.586"/><circle cx="11" cy="11" r="2"/>',
    fillable:
      '<path d="M18.648 12.352a1.205 1.205 0 0 1 1.704 0l1.296 1.296a1.205 1.205 0 0 1 0 1.704l-6.296 6.296a1.205 1.205 0 0 1-1.704 0l-1.296-1.296a1.205 1.205 0 0 1 0-1.704z"/>',
    filledExtra: "",
    solid: true,
    hotspot: [3, 3],
  },
  shape: {
    lines: '<path d="M12 5v14M5 12h14"/>',
    fillable: "",
    filledExtra: "",
    hotspot: [12, 12],
  },
  hand: {
    lines:
      '<path d="M18 11V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2M14 10V4a2 2 0 0 0-2-2 2 2 0 0 0-2 2v2M10 10.5V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/>',
    fillable: "",
    filledExtra: '<path d="M6 8H22V14a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34L7 15z"/>',
    solid: true,
    hotspot: [12, 12],
  },
  rotate: {
    lines: '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>',
    fillable: "",
    filledExtra: '<path d="M21 3v5h-5z"/>',
    hotspot: [12, 12],
  },
  scale: {
    lines:
      '<path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M14 15H9v-5M16 3h5v5M21 3 9 15"/>',
    fillable: "",
    filledExtra: '<path d="M14 15H9v-5z"/><path d="M16 3h5v5z"/>',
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
  fillable: "",
  filledExtra: "",
  hotspot: [12, 12],
});

const HALO = "#000";

const markerIcon = (type: MarkerType): Icon => ({
  lines: markerIconPaths(type)
    .map((d) => `<path d="${d}"/>`)
    .join(""),
  fillable: "",
  filledExtra: "",
  hotspot: [12, 12],
});

export function cursorStyle(
  tool: CursorTool,
  color: string,
  filled = false,
  markerType: MarkerType = DEFAULT_MARKER_TYPE,
  furnitureType: FurnitureType = DEFAULT_FURNITURE_TYPE,
): string {
  const { lines, fillable, filledExtra, solid, hotspot } =
    tool === "marker"
      ? markerIcon(markerType)
      : tool === "furniture"
        ? furnitureIcon(furnitureType)
        : ICONS[tool === "path" ? "shape" : tool];
  const extra = filled ? filledExtra : "";
  const layer = (stroke: string, width: number, fill: string) =>
    `<g stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"><g fill="${solid ? fill : "none"}">${lines}</g><g fill="${fill}">${fillable}${extra}</g></g>`;
  const detail =
    filled && solid
      ? `<g fill="none" stroke="${HALO}" stroke-width="1" stroke-linecap="round" stroke-linejoin="round">${lines}</g>`
      : "";
  const markup = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">${layer(HALO, 3.5, "none")}${layer(color, 2, filled ? color : "none")}${detail}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(markup)}") ${hotspot[0]} ${hotspot[1]}, auto`;
}
