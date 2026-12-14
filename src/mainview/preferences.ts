import { MAX_ZOOM, MIN_ZOOM } from "./zoom";

type KeyValueStorage = Pick<Storage, "getItem" | "setItem">;

export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

export const ENTRY_MODES = ["preview", "write"] as const;
export type EntryMode = (typeof ENTRY_MODES)[number];

export const CURSOR_MODES = ["custom", "native"] as const;
export type CursorMode = (typeof CURSOR_MODES)[number];

const CURSOR_KEY = "terra.cursor";
const THEME_KEY = "terra.theme";
const ENTRY_MODE_KEY = "terra.entry.mode";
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

export const readEntryMode = (storage: KeyValueStorage): EntryMode =>
  readChoice(storage, ENTRY_MODE_KEY, ENTRY_MODES);

export const saveEntryMode = (storage: KeyValueStorage, mode: EntryMode): void =>
  storage.setItem(ENTRY_MODE_KEY, mode);

export const readZoom = (storage: KeyValueStorage): number => {
  const stored = Number(storage.getItem(ZOOM_KEY) || NaN);
  return stored >= MIN_ZOOM && stored <= MAX_ZOOM ? stored : 1;
};

export const saveZoom = (storage: KeyValueStorage, level: number): void =>
  storage.setItem(ZOOM_KEY, String(level));
