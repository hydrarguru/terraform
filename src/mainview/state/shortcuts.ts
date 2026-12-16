export const IS_WINDOWS =
  typeof navigator !== "undefined" && navigator.userAgent.includes("Windows");
export const IS_MAC = typeof navigator !== "undefined" && navigator.userAgent.includes("Macintosh");

const MAC_SYMBOLS: Record<string, string> = { Mod: "⌘", Ctrl: "⌃", Shift: "⇧", Alt: "⌥" };
const OTHER_NAMES: Record<string, string> = { Mod: "Ctrl" };

export const formatShortcut = (keys: string[], mac: boolean): string =>
  mac
    ? keys.map((key) => MAC_SYMBOLS[key] ?? key).join("")
    : keys.map((key) => OTHER_NAMES[key] ?? key).join("+");

export const shortcut = (keys: string[]): string => formatShortcut(keys, IS_MAC);
