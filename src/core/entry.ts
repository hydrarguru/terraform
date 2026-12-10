import { parse, stringify } from "yaml";

export const ENTRY_TYPES = ["place", "character", "faction", "event", "idea"] as const;

export type EntryType = (typeof ENTRY_TYPES)[number];

export type Entry = {
  name: string;
  type: EntryType;
  tags: string[];
  body: string;
  extra: Record<string, unknown>;
};

const FENCE = "---\n";

function isEntryType(value: unknown): value is EntryType {
  return ENTRY_TYPES.includes(value as EntryType);
}

function splitFrontmatter(text: string): { data: Record<string, unknown>; body: string } | null {
  if (!text.startsWith(FENCE)) return null;
  const close = text.indexOf("\n---", FENCE.length - 1);
  if (close === -1) return null;
  const afterClose = close + "\n---".length;
  if (text[afterClose] !== "\n" && afterClose !== text.length) return null;
  try {
    const data = parse(text.slice(FENCE.length, close + 1));
    if (data !== null && (typeof data !== "object" || Array.isArray(data))) return null;
    return { data: data ?? {}, body: text.slice(afterClose + 1) };
  } catch {
    return null;
  }
}

export function parseEntry(name: string, text: string): Entry {
  const split = splitFrontmatter(text);
  if (!split) return { name, type: "idea", tags: [], body: text, extra: {} };
  const { type, tags, ...extra } = split.data;
  if (type !== undefined && !isEntryType(type)) extra.type = type;
  return {
    name,
    type: isEntryType(type) ? type : "idea",
    tags: Array.isArray(tags) ? tags.map(String) : [],
    body: split.body,
    extra,
  };
}

export function serializeEntry(entry: Entry): string {
  const { type: rawType, ...extra } = entry.extra;
  const isPlain = entry.type === "idea" && rawType === undefined;
  if (isPlain && entry.tags.length === 0 && Object.keys(extra).length === 0) return entry.body;
  const data: Record<string, unknown> = { type: rawType ?? entry.type };
  if (entry.tags.length > 0) data.tags = entry.tags;
  return `${FENCE}${stringify({ ...data, ...extra })}---\n${entry.body}`;
}

export function extractLinks(body: string): string[] {
  const withoutCode = body.replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "");
  return [...withoutCode.matchAll(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g)].map((m) => m[1]!.trim());
}
