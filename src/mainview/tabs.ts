export const openTab = (tabs: string[], name: string): string[] =>
  tabs.includes(name) ? tabs : [...tabs, name];

export function closeTab(
  tabs: string[],
  name: string,
  selected: string | null,
): { tabs: string[]; selected: string | null } {
  const index = tabs.indexOf(name);
  const remaining = tabs.filter((tab) => tab !== name);
  if (name !== selected) return { tabs: remaining, selected };
  return { tabs: remaining, selected: remaining[Math.min(index, remaining.length - 1)] ?? null };
}

export const renameTab = (tabs: string[], from: string, to: string): string[] =>
  tabs.map((tab) => (tab === from ? to : tab));

export function cycleTab(tabs: string[], selected: string | null, step: 1 | -1): string | null {
  if (tabs.length === 0) return null;
  const index = selected === null ? -1 : tabs.indexOf(selected);
  return tabs[(index + step + tabs.length) % tabs.length];
}

type KeyValueStorage = Pick<Storage, "getItem" | "setItem">;
type OpenTabs = { tabs: string[]; selected: string | null; mapOpen: boolean };

const keyFor = (world: string) => `terra.tabs:${world}`;

const parse = (raw: string | null): { tabs?: unknown; selected?: unknown; mapOpen?: unknown } => {
  try {
    return JSON.parse(raw ?? "{}") ?? {};
  } catch {
    return {};
  }
};

export function readOpenTabs(
  storage: KeyValueStorage,
  world: string,
  existing: string[],
): OpenTabs {
  const saved = parse(storage.getItem(keyFor(world)));
  const tabs = Array.isArray(saved.tabs) ? saved.tabs.filter((tab) => existing.includes(tab)) : [];
  const selected = tabs.find((tab) => tab === saved.selected) ?? tabs[0] ?? null;
  return { tabs, selected, mapOpen: saved.mapOpen === true };
}

export const saveOpenTabs = (storage: KeyValueStorage, world: string, open: OpenTabs): void =>
  storage.setItem(keyFor(world), JSON.stringify(open));
