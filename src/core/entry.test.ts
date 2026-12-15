import { describe, expect, test } from "bun:test";
import { extractLinks, parseEntry, serializeEntry } from "./entry";

const full = `---
type: place
tags: [coast, trade]
climate: wet
---
Harbour town. See [[Captain Venn]].
`;

describe("parseEntry", () => {
  test("reads type, tags and body from a full entry", () => {
    const entry = parseEntry("Aldermere", full);
    expect(entry.name).toBe("Aldermere");
    expect(entry.type).toBe("place");
    expect(entry.tags).toEqual(["coast", "trade"]);
    expect(entry.body).toBe("Harbour town. See [[Captain Venn]].\n");
  });

  test("text without frontmatter becomes an idea with the whole text as body", () => {
    const entry = parseEntry("X", "just text");
    expect(entry.type).toBe("idea");
    expect(entry.tags).toEqual([]);
    expect(entry.body).toBe("just text");
  });

  test("empty file becomes an empty idea", () => {
    const entry = parseEntry("X", "");
    expect(entry.type).toBe("idea");
    expect(entry.body).toBe("");
  });

  test("unterminated frontmatter keeps the whole text as body", () => {
    const text = "---\ntype: place\nno closing fence";
    expect(parseEntry("X", text).body).toBe(text);
  });

  test("malformed frontmatter keeps the whole text as body", () => {
    const text = "---\ntype: [unclosed\n---\nbody";
    expect(parseEntry("X", text).body).toBe(text);
  });

  test("repeated tags are read once", () => {
    expect(parseEntry("X", "---\ntags: [coast, trade, coast]\n---\nb").tags).toEqual([
      "coast",
      "trade",
    ]);
  });

  test("a scalar tags value is kept as tags", () => {
    expect(parseEntry("X", "---\ntags: coast\n---\nb").tags).toEqual(["coast"]);
    expect(parseEntry("X", "---\ntags: coast, trade\n---\nb").tags).toEqual(["coast", "trade"]);
  });

  test("unknown type falls back to idea and keeps the original value", () => {
    const entry = parseEntry("X", "---\ntype: dragon\n---\nbody");
    expect(entry.type).toBe("idea");
    expect(entry.extra.type).toBe("dragon");
  });
});

describe("serializeEntry", () => {
  test("round trip preserves unknown keys and body", () => {
    const entry = parseEntry("Aldermere", full);
    const again = parseEntry("Aldermere", serializeEntry(entry));
    expect(again).toEqual(entry);
    expect(again.extra.climate).toBe("wet");
  });

  test("unknown type value survives a round trip", () => {
    const entry = parseEntry("X", "---\ntype: dragon\n---\nbody");
    expect(serializeEntry(entry)).toContain("type: dragon");
  });

  test("malformed text is written back unchanged", () => {
    const text = "---\ntype: [unclosed\n---\nbody";
    expect(serializeEntry(parseEntry("X", text))).toBe(text);
  });
});

describe("extractLinks", () => {
  test("ignores code spans and uses the target of aliased links", () => {
    expect(extractLinks("[[A]] `[[B]]` [[C|x]]")).toEqual(["A", "C"]);
  });

  test("ignores fenced blocks", () => {
    expect(extractLinks("[[A]]\n```\n[[B]]\n```\n[[C]]")).toEqual(["A", "C"]);
  });
});
