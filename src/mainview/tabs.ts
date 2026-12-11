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
