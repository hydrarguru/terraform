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

export type ListKind = "bullet" | "ordered";
export type IndentDirection = "in" | "out";

type ListLine = {
  indent: string;
  marker: string;
  gap: string;
  task: string;
  content: string;
};

const LIST_LINE = /^([ \t]*)([-*+]|\d+[.)])( +)(\[[ xX]\] +)?(.*)$/;
const ORDERED_MARKER = /^(\d+)([.)])$/;
const BULLET_MARKER = /^[-*+]$/;

function parseListLine(line: string): ListLine | null {
  const match = LIST_LINE.exec(line);
  if (!match) return null;
  return {
    indent: match[1]!,
    marker: match[2]!,
    gap: match[3]!,
    task: match[4] ?? "",
    content: match[5]!,
  };
}

function lineStarts(body: string): number[] {
  const starts = [0];
  for (let i = 0; i < body.length; i++) if (body[i] === "\n") starts.push(i + 1);
  return starts;
}

function lineIndexAt(starts: number[], position: number): number {
  let index = 0;
  for (let i = 0; i < starts.length; i++) if (starts[i]! <= position) index = i;
  return index;
}

function lineEndAt(body: string, starts: number[], index: number): number {
  return index + 1 < starts.length ? starts[index + 1]! - 1 : body.length;
}

function lineRangeFor(body: string, start: number, end: number) {
  const starts = lineStarts(body);
  const first = lineIndexAt(starts, start);
  const lastPosition = end > start && body[end - 1] === "\n" ? end - 1 : end;
  return { starts, first, last: lineIndexAt(starts, lastPosition) };
}

function previousNonEmptyIndex(lines: string[], index: number): number {
  for (let i = index - 1; i >= 0; i--) if (lines[i]!.trim() !== "") return i;
  return -1;
}

function indentTarget(lines: string[], index: number, current: ListLine): number | null {
  const previousIndex = previousNonEmptyIndex(lines, index);
  if (previousIndex === -1) return null;
  const previous = parseListLine(lines[previousIndex]!);
  if (!previous) return null;
  const currentIndent = current.indent.length;
  if (previous.indent.length > currentIndent) return previous.indent.length;
  if (previous.indent.length < currentIndent) {
    return currentIndent + current.marker.length + current.gap.length;
  }
  return previous.indent.length + previous.marker.length + previous.gap.length;
}

function outdentTarget(lines: string[], index: number, current: ListLine): number {
  if (current.indent.length === 0) return 0;
  for (let i = index - 1; i >= 0; i--) {
    const line = lines[i]!;
    if (line.trim() === "") continue;
    const parsed = parseListLine(line);
    if (!parsed) return 0;
    if (parsed.indent.length < current.indent.length) return parsed.indent.length;
  }
  return 0;
}

function markerNumber(marker: string): number | null {
  const ordered = ORDERED_MARKER.exec(marker);
  return ordered ? Number(ordered[1]) : null;
}

function markerWithNumber(marker: string, number: number): string {
  const ordered = ORDERED_MARKER.exec(marker);
  return ordered ? `${number}${ordered[2]}` : marker;
}

function nextMarker(marker: string): string {
  const number = markerNumber(marker);
  return number === null ? marker : markerWithNumber(marker, number + 1);
}

function numberAtIndent(lines: string[], index: number, indent: number): number {
  for (let i = index - 1; i >= 0; i--) {
    const line = lines[i]!;
    if (line.trim() === "") continue;
    const parsed = parseListLine(line);
    if (!parsed) return 1;
    if (parsed.indent.length > indent) continue;
    if (parsed.indent.length < indent) return 1;
    return (markerNumber(parsed.marker) ?? 0) + 1;
  }
  return 1;
}

function prefixLength(line: string): number {
  const parsed = parseListLine(line);
  if (parsed) {
    return parsed.indent.length + parsed.marker.length + parsed.gap.length + parsed.task.length;
  }
  return line.length - line.trimStart().length;
}

const TEXT_INDENT = "  ";
const leadingLength = (line: string) => line.length - line.trimStart().length;

function lineEdit(
  body: string,
  starts: number[],
  first: number,
  last: number,
  lines: string[],
  nextLines: string[],
  prefix: (line: string) => number,
  start: number,
  end: number,
): Edit {
  const from = starts[first]!;
  const to = lineEndAt(body, starts, last);
  const text = nextLines.slice(first, last + 1).join("\n");
  const mapPosition = (position: number): number => {
    if (position < from || position > to) return position;
    let newLineStart = from;
    for (let i = first; i <= last; i++) {
      const oldLineStart = starts[i]!;
      const oldLineEnd = lineEndAt(body, starts, i);
      if (position < oldLineStart || position > oldLineEnd) {
        newLineStart += nextLines[i]!.length + 1;
        continue;
      }
      const oldPrefixLength = prefix(lines[i]!);
      const newPrefixLength = prefix(nextLines[i]!);
      const offset = position - oldLineStart;
      const newOffset =
        offset < oldPrefixLength
          ? Math.min(offset, newPrefixLength)
          : offset + (newPrefixLength - oldPrefixLength);
      return newLineStart + newOffset;
    }
    return position;
  };
  return { from, to, text, select: [mapPosition(start), mapPosition(end)] };
}

const insideCodeFence = (textBefore: string) =>
  textBefore.split("\n").filter((line) => line.trimStart().startsWith("```")).length % 2 === 1;

export function continueList(body: string, start: number, end: number): Edit | null {
  if (start !== end) return null;
  const starts = lineStarts(body);
  const lineIndex = lineIndexAt(starts, start);
  const from = starts[lineIndex]!;
  const to = lineEndAt(body, starts, lineIndex);
  const line = body.slice(from, to);
  const parsed = parseListLine(line);
  if (!parsed) return null;
  if (start - from < prefixLength(line)) return null;
  if (insideCodeFence(body.slice(0, from))) return null;

  if (parsed.content.trim() === "") {
    if (parsed.indent.length === 0) {
      return { from, to, text: "", select: [from, from] };
    }
    const lines = body.split("\n");
    const newIndent = " ".repeat(outdentTarget(lines, lineIndex, parsed));
    const rest = line.slice(parsed.indent.length);
    const caret = from + newIndent.length + rest.length;
    return { from, to, text: newIndent + rest, select: [caret, caret] };
  }

  const prefix =
    parsed.indent + nextMarker(parsed.marker) + parsed.gap + (parsed.task ? "[ ] " : "");
  const text = `\n${prefix}`;
  const caret = start + text.length;
  return { from: start, to: end, text, select: [caret, caret] };
}

export function indentList(
  body: string,
  start: number,
  end: number,
  direction: IndentDirection,
): Edit | null {
  const { starts, first, last } = lineRangeFor(body, start, end);
  const lines = body.split("\n");
  const nextLines = lines.slice();
  let changed = false;

  for (let i = first; i <= last; i++) {
    const parsed = parseListLine(lines[i]!);
    if (!parsed) continue;
    const currentIndent = parsed.indent.length;
    const target =
      direction === "in"
        ? indentTarget(lines, i, parsed)
        : currentIndent > 0
          ? outdentTarget(lines, i, parsed)
          : null;
    if (target === null || target === currentIndent) continue;
    const marker = ORDERED_MARKER.test(parsed.marker)
      ? markerWithNumber(parsed.marker, numberAtIndent(nextLines, i, target))
      : parsed.marker;
    nextLines[i] = " ".repeat(target) + marker + parsed.gap + parsed.task + parsed.content;
    changed = true;
  }

  if (!changed) return null;
  return lineEdit(body, starts, first, last, lines, nextLines, prefixLength, start, end);
}

export function indentText(
  body: string,
  start: number,
  end: number,
  direction: IndentDirection,
): Edit | null {
  const { starts, first, last } = lineRangeFor(body, start, end);
  const lines = body.split("\n");
  const nextLines = lines.slice();
  let changed = false;

  for (let i = first; i <= last; i++) {
    const line = lines[i]!;
    if (parseListLine(line)) continue;
    if (direction === "in") {
      nextLines[i] = TEXT_INDENT + line;
      changed = true;
      continue;
    }
    const amount = Math.min(TEXT_INDENT.length, leadingLength(line));
    if (amount === 0) continue;
    nextLines[i] = line.slice(amount);
    changed = true;
  }

  if (!changed) return null;
  return lineEdit(body, starts, first, last, lines, nextLines, leadingLength, start, end);
}

export function toggleList(body: string, start: number, end: number, kind: ListKind): Edit {
  const { starts, first, last } = lineRangeFor(body, start, end);
  const lines = body.slice(starts[first]!, lineEndAt(body, starts, last)).split("\n");
  const nonEmpty = lines.filter((line) => line.trim() !== "");
  const matchesKind = (parsed: ListLine | null) =>
    parsed !== null &&
    (kind === "ordered" ? ORDERED_MARKER.test(parsed.marker) : BULLET_MARKER.test(parsed.marker));
  const allAlready =
    nonEmpty.length > 0 && nonEmpty.every((line) => matchesKind(parseListLine(line)));

  let number = 0;
  const nextLines = lines.map((line) => {
    const parsed = parseListLine(line);
    if (line.trim() === "" && nonEmpty.length > 0) return line;
    if (allAlready) return parsed ? parsed.task + parsed.content : line;
    const marker = kind === "ordered" ? `${++number}.` : "-";
    if (parsed) return `${parsed.indent}${marker} ${parsed.task}${parsed.content}`;
    return `${marker} ${line}`;
  });

  const from = starts[first]!;
  const text = nextLines.join("\n");
  const to = from + text.length;
  return { from, to: lineEndAt(body, starts, last), text, select: [start === end ? to : from, to] };
}
