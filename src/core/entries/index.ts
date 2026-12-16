import {
  type Entry,
  type EntryType,
  LINK,
  extractLinks,
  isValidEntryName,
  mapOutsideCode,
} from "./entry";

export type ResolveResult =
  | { status: "found"; name: string }
  | { status: "missing" }
  | { status: "ambiguous"; names: string[] };

export type SearchFilter = { type?: EntryType; tag?: string };

export type WorldIndex = {
  backlinks(name: string): string[];
  unresolved(): { from: string; target: string }[];
  tags(): { tag: string; count: number }[];
  resolve(target: string): ResolveResult;
  search(query: string, filter?: SearchFilter): string[];
};

const byName = (a: string, b: string) => a.localeCompare(b);

export function makeResolver(names: string[]) {
  const exact = new Set(names);
  const byLower = new Map<string, string[]>();
  for (const name of names) {
    const key = name.toLowerCase();
    byLower.set(key, [...(byLower.get(key) ?? []), name]);
  }
  return (target: string): ResolveResult => {
    if (exact.has(target)) return { status: "found", name: target };
    const matches = byLower.get(target.toLowerCase()) ?? [];
    if (matches.length === 0) return { status: "missing" };
    if (matches.length === 1) return { status: "found", name: matches[0]! };
    return { status: "ambiguous", names: [...matches].sort(byName) };
  };
}

export function buildIndex(entries: Entry[]): WorldIndex {
  const resolve = makeResolver(entries.map((e) => e.name));
  const incoming = new Map<string, Set<string>>();
  const unresolved: { from: string; target: string }[] = [];

  for (const entry of entries) {
    for (const target of new Set(extractLinks(entry.body))) {
      const result = resolve(target);
      if (result.status === "missing") unresolved.push({ from: entry.name, target });
      if (result.status !== "found" || result.name === entry.name) continue;
      incoming.set(result.name, (incoming.get(result.name) ?? new Set()).add(entry.name));
    }
  }

  return {
    resolve,
    backlinks: (name) => [...(incoming.get(name) ?? [])].sort(byName),
    unresolved: () => unresolved,
    tags() {
      const counts = new Map<string, number>();
      for (const tag of entries.flatMap((e) => e.tags)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
      return [...counts]
        .map(([tag, count]) => ({ tag, count }))
        .sort((a, b) => b.count - a.count || byName(a.tag, b.tag));
    },
    search(query, filter = {}) {
      const needle = query.toLowerCase();
      return entries
        .filter((e) => !filter.type || e.type === filter.type)
        .filter((e) => !filter.tag || e.tags.includes(filter.tag))
        .filter((e) => (e.name + "\n" + e.body).toLowerCase().includes(needle))
        .map((e) => e.name)
        .sort(byName);
    },
  };
}

export function planRename(
  entries: Entry[],
  oldName: string,
  newName: string,
): Entry[] | { error: "exists" | "invalid" } {
  if (!isValidEntryName(newName)) return { error: "invalid" };
  if (entries.some((e) => e.name.toLowerCase() === newName.toLowerCase())) {
    return { error: "exists" };
  }
  const resolve = makeResolver(entries.map((e) => e.name));
  const rewrite = (body: string) =>
    mapOutsideCode(body, (text) =>
      text.replace(LINK, (whole, target: string, alias: string) => {
        const result = resolve(target.trim());
        return result.status === "found" && result.name === oldName
          ? `[[${newName}${alias}]]`
          : whole;
      }),
    );

  const changed: Entry[] = [];
  for (const entry of entries) {
    const body = rewrite(entry.body);
    if (entry.name === oldName) changed.unshift({ ...entry, name: newName, body });
    else if (body !== entry.body) changed.push({ ...entry, body });
  }
  return changed;
}
