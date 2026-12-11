export type Edit = { from: number; to: number; text: string; select: [number, number] };

export function wrap(
  body: string,
  start: number,
  end: number,
  marker: string,
  placeholder: string,
): Edit {
  const selected = body.slice(start, end) || placeholder;
  const from = start + marker.length;
  return {
    from: start,
    to: end,
    text: marker + selected + marker,
    select: [from, from + selected.length],
  };
}

export function link(body: string, start: number, end: number): Edit {
  const label = body.slice(start, end) || "text";
  const urlStart = start + label.length + 3;
  return { from: start, to: end, text: `[${label}](url)`, select: [urlStart, urlStart + 3] };
}

const HEADING = /^#{1,6} /;

export function linePrefix(
  body: string,
  start: number,
  end: number,
  prefix: string,
  isHeading = false,
): Edit {
  const from = body.lastIndexOf("\n", start - 1) + 1;
  const lineEnd = body.indexOf("\n", end);
  const to = lineEnd === -1 ? body.length : lineEnd;
  const lines = body.slice(from, to).split("\n");
  const allPrefixed = lines.every((line) => line.startsWith(prefix));
  const text = lines
    .map((line) => {
      if (allPrefixed) return line.slice(prefix.length);
      return prefix + (isHeading ? line.replace(HEADING, "") : line);
    })
    .join("\n");
  const lineEndAfter = from + text.length;
  return { from, to, text, select: [start === end ? lineEndAfter : from, lineEndAfter] };
}

export function applyEdit(body: string, edit: Edit) {
  return {
    body: body.slice(0, edit.from) + edit.text + body.slice(edit.to),
    selection: edit.select,
  };
}
