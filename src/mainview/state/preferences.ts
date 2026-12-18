import { MAX_ZOOM, MIN_ZOOM } from "./zoom";

type KeyValueStorage = Pick<Storage, "getItem" | "setItem">;

export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

export const ENTRY_MODES = ["preview", "write", "split"] as const;
export type EntryMode = (typeof ENTRY_MODES)[number];

export const CURSOR_MODES = ["custom", "native"] as const;
export type CursorMode = (typeof CURSOR_MODES)[number];

export const CURSOR_FILLS = ["outline", "filled"] as const;
export type CursorFill = (typeof CURSOR_FILLS)[number];

export const GRID_SIZES = ["off", "16", "32", "64", "128", "256"] as const;
export type GridSize = (typeof GRID_SIZES)[number];

export const EDITOR_FONTS = [
  "epilogue",
  "inter",
  "literata",
  "newsreader",
  "jetbrains-mono",
] as const;
export type EditorFont = (typeof EDITOR_FONTS)[number];

export const EDITOR_FONT_STACKS: Record<EditorFont, string> = {
  epilogue: '"Epilogue Variable", ui-sans-serif, system-ui, sans-serif',
  inter: '"Inter Variable", ui-sans-serif, system-ui, sans-serif',
  literata: '"Literata Variable", Georgia, serif',
  newsreader: '"Newsreader Variable", Georgia, serif',
  "jetbrains-mono": '"JetBrains Mono Variable", ui-monospace, monospace',
};

const CURSOR_FILL_KEY = "terra.cursor.fill";
const GRID_KEY = "terra.grid";
const SHOW_GRID_KEY = "terra.grid.visible";
const BUTTON_ICONS_KEY = "terra.buttonIcons";
const CURSOR_KEY = "terra.cursor";
const THEME_KEY = "terra.theme";
const ENTRY_MODE_KEY = "terra.entry.mode";
const UI_FONT_KEY = "terra.font.ui";
const WRITING_FONT_KEY = "terra.font.writing";
const READING_FONT_KEY = "terra.font.reading";
const ZOOM_KEY = "terra.zoom";

const readChoice = <T extends string>(
  storage: KeyValueStorage,
  key: string,
  choices: readonly T[],
): T => {
  const stored = storage.getItem(key);
  return choices.find((choice) => choice === stored) ?? choices[0];
};

export const readTheme = (storage: KeyValueStorage): Theme =>
  readChoice(storage, THEME_KEY, THEMES);

export const saveTheme = (storage: KeyValueStorage, theme: Theme): void =>
  storage.setItem(THEME_KEY, theme);

export const resolveTheme = (theme: Theme, systemPrefersDark: boolean): "light" | "dark" =>
  theme === "system" ? (systemPrefersDark ? "dark" : "light") : theme;

export const readCursorMode = (storage: KeyValueStorage): CursorMode =>
  readChoice(storage, CURSOR_KEY, CURSOR_MODES);

export const saveCursorMode = (storage: KeyValueStorage, mode: CursorMode): void =>
  storage.setItem(CURSOR_KEY, mode);

export const readCursorFill = (storage: KeyValueStorage): CursorFill =>
  readChoice(storage, CURSOR_FILL_KEY, CURSOR_FILLS);

export const saveCursorFill = (storage: KeyValueStorage, fill: CursorFill): void =>
  storage.setItem(CURSOR_FILL_KEY, fill);

export const readGridSize = (storage: KeyValueStorage): GridSize =>
  readChoice(storage, GRID_KEY, GRID_SIZES);

export const saveGridSize = (storage: KeyValueStorage, size: GridSize): void =>
  storage.setItem(GRID_KEY, size);

export const readShowGrid = (storage: KeyValueStorage): boolean =>
  storage.getItem(SHOW_GRID_KEY) !== "hidden";

export const saveShowGrid = (storage: KeyValueStorage, shown: boolean): void =>
  storage.setItem(SHOW_GRID_KEY, shown ? "shown" : "hidden");

export const readShowButtonIcons = (storage: KeyValueStorage): boolean =>
  storage.getItem(BUTTON_ICONS_KEY) !== "hidden";

export const saveShowButtonIcons = (storage: KeyValueStorage, shown: boolean): void =>
  storage.setItem(BUTTON_ICONS_KEY, shown ? "shown" : "hidden");

export const readEntryMode = (storage: KeyValueStorage): EntryMode =>
  readChoice(storage, ENTRY_MODE_KEY, ENTRY_MODES);

export const saveEntryMode = (storage: KeyValueStorage, mode: EntryMode): void =>
  storage.setItem(ENTRY_MODE_KEY, mode);

export const readUiFont = (storage: KeyValueStorage): EditorFont =>
  readChoice(storage, UI_FONT_KEY, EDITOR_FONTS);

export const saveUiFont = (storage: KeyValueStorage, font: EditorFont): void =>
  storage.setItem(UI_FONT_KEY, font);

export const readWritingFont = (storage: KeyValueStorage): EditorFont =>
  readChoice(storage, WRITING_FONT_KEY, EDITOR_FONTS);

export const saveWritingFont = (storage: KeyValueStorage, font: EditorFont): void =>
  storage.setItem(WRITING_FONT_KEY, font);

export const readReadingFont = (storage: KeyValueStorage): EditorFont =>
  readChoice(storage, READING_FONT_KEY, EDITOR_FONTS);

export const saveReadingFont = (storage: KeyValueStorage, font: EditorFont): void =>
  storage.setItem(READING_FONT_KEY, font);

export const readZoom = (storage: KeyValueStorage): number => {
  const stored = Number(storage.getItem(ZOOM_KEY) || NaN);
  return stored >= MIN_ZOOM && stored <= MAX_ZOOM ? stored : 1;
};

export const saveZoom = (storage: KeyValueStorage, level: number): void =>
  storage.setItem(ZOOM_KEY, String(level));
