type KeyValueStorage = Pick<Storage, "getItem" | "setItem">;

export const ACCENTS = [
  { name: "Green", hue: 145 },
  { name: "Teal", hue: 195 },
  { name: "Blue", hue: 250 },
  { name: "Violet", hue: 300 },
  { name: "Rose", hue: 10 },
  { name: "Amber", hue: 70 },
] as const;

const KEY = "terra.accent.hue";
const DEFAULT_HUE = ACCENTS[0].hue;

export const accentColor = (hue: number, dark: boolean): string =>
  dark ? `oklch(74% 0.09 ${hue})` : `oklch(48% 0.075 ${hue})`;

export const readAccentHue = (storage: KeyValueStorage): number => {
  const stored = Number(storage.getItem(KEY));
  return ACCENTS.some((accent) => accent.hue === stored) ? stored : DEFAULT_HUE;
};

export const saveAccentHue = (storage: KeyValueStorage, hue: number): void =>
  storage.setItem(KEY, String(hue));
