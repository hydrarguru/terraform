export type LinkQuery = { start: number; query: string };

const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);

export function activeLinkQuery(body: string, caret: number): LinkQuery | null {
  const at = clamp(caret, body.length);
  const lineStart = body.lastIndexOf("\n", at - 1) + 1;
  const open = body.slice(lineStart, at).lastIndexOf("[[");
  if (open === -1) return null;
  const start = lineStart + open + 2;
  const query = body.slice(start, at);
  if (query.includes("]") || query.includes("|")) return null;
  const lineEnd = body.indexOf("\n", at);
  const rest = body.slice(at, lineEnd === -1 ? body.length : lineEnd);
  if (rest.includes("]")) return null;
  return { start, query };
}

export function suggestNames(names: string[], query: string, limit = 8): string[] {
  const needle = query.trim().toLowerCase();
  if (needle === "") return names.slice(0, limit);
  const rank = (name: string) => {
    const lower = name.toLowerCase();
    if (lower.startsWith(needle)) return 0;
    return lower.includes(needle) ? 1 : -1;
  };
  const matches = names.filter((name) => rank(name) !== -1);
  return matches
    .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
    .slice(0, limit);
}

export function applySuggestion(
  body: string,
  caret: number,
  start: number,
  name: string,
): { body: string; caret: number } {
  const closing = body.slice(caret, caret + 2) === "]]" ? "" : "]]";
  return {
    body: `${body.slice(0, start)}${name}${closing}${body.slice(caret)}`,
    caret: start + name.length + 2,
  };
}
